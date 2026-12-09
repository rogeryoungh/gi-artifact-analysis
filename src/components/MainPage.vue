<script setup lang="ts">
import { ref, onMounted, watch } from "vue";
import ImageUploaderButton from "./ImageUploaderButton.vue";
import { OcrService } from "../services/OcrService";
import {
  CategoryScale, Chart, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartOptions,
} from "chart.js";
import JsonUploadButton from "./JsonUploadButton.vue";
import { AttrEnum, AttrName, AttrNameShort, calcPDF, calculateScore, equipmentToString, equipmentToVector, PositionName, type Equipment } from "../utils/Artifact";
import { convertMonaToEquipment, getSetNameChsDisplay } from "../utils/MonaUtils";
import { pairAttribute as matchAttribute, parseEquipment } from "../utils/ArtifactParse";

Chart.register(CategoryScale, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);

const toast = useToast();

const uploadImage = ref<File | null>(null);
const uploadJson = ref<File | null>(null);
const ocrService = new OcrService();

const weight = ref([0, 0, 0, 0, 0, 0, 100, 100, 0, 0]);

const infoRef = ref({
  current: 25,
  target: 45,
  currentProbability: 0,
  targetProbability: 0,
  artifactInfo: "",
});

const filterEquipmentRef = ref({
  setName: "全部",
  mainAttr: "全部",
  position: "全部",
  minLevel: 0,
  maxLevel: 19,
});

const inputMethodOptions = [
  { label: "截图", value: "image", slot: "image" },
  { label: "mona.json（实验）", value: "json", slot: "json" },
];
const selectInputMethod = ref("image");
const selectJsonId = ref(1);

const positionOptions = ["全部", ...PositionName];
const mainAttrOptions = ["全部", ...AttrName];
const setNameOptions = [
  { label: "全部", value: "全部" },
  ...getSetNameChsDisplay().map(({ name, img }) => ({
    label: name,
    value: name,
    avatar: { src: img, alt: "" },
  })),
];

const characterPresets = [
  { label: "攻击力模型", value: 1 },
  { label: "刻晴", value: 2 },
  { label: "那维莱特", value: 3 },
];

const show = ref({
  chart: false,
  chartSkeleton: false,
});

const chartCanvas = ref<HTMLCanvasElement | null>(null);
const chartData: ChartData<"line"> = {
  labels: [],
  datasets: [
    {
      label: "概率密度",
      data: [],
      yAxisID: 'y',
      borderColor: "#4CAF50",
      backgroundColor: "#4CAF50",
      fill: false,
      tension: 0.4
    },
    {
      label: "累计概率",
      data: [],
      yAxisID: 'y1',
      borderColor: "#FF9800",
      backgroundColor: "#FF9800",
      fill: false,
      tension: 0.4
    },
  ],
};

const chartOptions: ChartOptions<"line"> = {
  responsive: true,
  plugins: {
    legend: {
      display: true,
      position: "top",
    },
  },
  scales: {
    x: {
      title: {
        display: true,
        text: "词条分",
      },
    },
    y: {
      position: 'right',
      title: {
        display: true,
        text: "概率密度",
      },
      grid: {
        drawOnChartArea: false,
      },
    },
    y1: {
      position: 'left',
      title: {
        display: true,
        text: "累计概率",
      },
    },
  },
};

watch(chartCanvas, (canvas, _, onCleanup) => {
  if (!canvas) return;
  const chart = new Chart(canvas, { type: "line", data: chartData, options: chartOptions });
  onCleanup(() => chart.destroy());
});

const onSelectCharacterPreset = (preset: number) => {
  weight.value.fill(0);
  switch (preset) {
    case 1:
      weight.value[AttrEnum.ATK_PERCENT] = 100;
      weight.value[AttrEnum.CRIT_RATE] = 100;
      weight.value[AttrEnum.CRIT_DMG] = 100;
      break;
    case 2:
      weight.value[AttrEnum.ATK_PERCENT] = 75;
      weight.value[AttrEnum.CRIT_RATE] = 100;
      weight.value[AttrEnum.CRIT_DMG] = 100;
      weight.value[AttrEnum.ELEMENTAL_MASTERY] = 75;
      break;
    case 3:
      weight.value[AttrEnum.HP_PERCENT] = 100;
      weight.value[AttrEnum.CRIT_RATE] = 100;
      weight.value[AttrEnum.CRIT_DMG] = 100;
      weight.value[AttrEnum.ENERGY_RECHARGE] = 15;
      break;
  }
}

const entries = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  .map((e) => {
    return {
      key: e,
      label: AttrNameShort[e],
    }
  });

const monaJson = ref<Equipment[]>([]);

const filterMonaJson = (json: Equipment[]) => {
  const minLevel = filterEquipmentRef.value.minLevel;
  const maxLevel = filterEquipmentRef.value.maxLevel;
  const { setName, mainAttr: mainAttrName, position: positionName } = filterEquipmentRef.value;
  const position = PositionName.indexOf(positionName);
  const mainAttr = AttrName.indexOf(mainAttrName);
  return json.filter((e) => {
    if (setName !== "" && setName !== "全部" && e.setName !== null && e.setName !== setName) {
      return false;
    }
    if (mainAttr !== -1 && e.mainAttr !== null && e.mainAttr.key !== mainAttr) {
      return false;
    }
    if (position !== -1 && e.position !== null && e.position !== position) {
      return false;
    }
    if (e.level !== null && e.level < minLevel) {
      return false;
    }
    if (e.level !== null && e.level > maxLevel) {
      return false;
    }
    return true;
  });
}

const onJsonUpload = async (file: File) => {
  try {
    const content = await file.text();
    const json = JSON.parse(content);
    const parseArray = (json: any) => {
      return json.map((e: any) => {
        return convertMonaToEquipment(e);
      });
    };
    const arr = [].concat(
      parseArray(json["flower"] ?? []),
      parseArray(json["feather"] ?? []),
      parseArray(json["sand"] ?? []),
      parseArray(json["cup"] ?? []),
      parseArray(json["head"] ?? []),
    );
    monaJson.value = filterMonaJson(arr);
    selectJsonId.value = 1;
    toast.add({
      color: "success",
      title: "提示",
      description: "JSON 文件解析成功，包含 " + arr.length + " 个圣遗物，过滤得到 " + monaJson.value.length + " 个",
      duration: 3000,
    });

    await startAnalysis();
  } catch (error) {
    toast.add({
      color: "error",
      title: "错误",
      description: "JSON 文件解析失败，" + error,
      duration: 3000,
    });
  }
}

const onJsonSelected = (file: File) => {
  uploadJson.value = file;
  void onJsonUpload(file);
}

const processEquipment = async () => {
  if (selectInputMethod.value === "json") {
    if (monaJson.value.length === 0) {
      throw new Error("JSON 长度为 0，请检查过滤条件或者文件");
    }
    const current = monaJson.value[selectJsonId.value - 1];
    console.log("当前装备", current);
    return current;
  } else {
    if (!uploadImage.value) {
      throw new Error("请先上传图片或截图");
    }
    const res = await ocrService.detectAndRecognize(uploadImage.value);
    console.log("OCR 结果", res);
    const pairedResult = matchAttribute(res);
    const parsedResult = parseEquipment(pairedResult);
    console.log("配对结果", parsedResult);
    return parsedResult;
  }
}

const startAnalysis = async () => {
  show.value.chart = false;
  show.value.chartSkeleton = true;

  const weights = Array.from(weight.value).map((e) => e / 100);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight < 0.1) {
    toast.add({
      color: "warning",
      title: "错误",
      description: "您的权重似乎设置的非常小，建议再检查一下",
      duration: 3000,
    });
  }
  console.log("开始分析", weights);

  try {
    const parsedResult = await processEquipment();

    const resultArr = equipmentToVector(parsedResult);
    infoRef.value.artifactInfo = equipmentToString(parsedResult);

    const scores = calculateScore(parsedResult.level ?? 0, 20, resultArr, weights).map(x => x * 7.8);
    const currentScore = infoRef.value.current;
    const targetScore = infoRef.value.target;

    infoRef.value.currentProbability = scores.filter(x => x >= currentScore).length / scores.length;
    infoRef.value.targetProbability = scores.filter(x => x >= targetScore).length / scores.length;

    const { labels, PDF, CCDF } = calcPDF(scores, 1);
    chartData.labels = labels;
    chartData.datasets[0].data = PDF;
    chartData.datasets[1].data = CCDF;

    show.value.chart = true;
    show.value.chartSkeleton = false;

    toast.add({
      color: "success",
      title: "提示",
      description: "分析完成，图表已更新",
      duration: 3000,
    });
  } catch (error) {
    toast.add({
      color: "error",
      title: "错误",
      description: "识别失败，" + error,
      duration: 3000,
    });
    show.value.chart = false;
    show.value.chartSkeleton = false;
  }
}

onMounted(() => {
  setTimeout(async () => {
    toast.add({
      color: "info",
      title: "提示",
      description: "正在下载 OCR 引擎和模型，预计 20 MB，首次下载可能需要一些时间，请耐心等待",
      duration: 3000,
    });
    await ocrService.init();
    toast.add({
      color: "success",
      title: "提示",
      description: "OCR 引擎初始化完成，请直接粘贴或上传，包含副词条和等级信息圣遗物图片",
      duration: 6000,
    });
  }, 300);
});

const prevOnClick = () => {
  if (selectJsonId.value > 1) {
    selectJsonId.value--;
    startAnalysis();
  }
}

const nextOnClick = () => {
  if (selectJsonId.value < monaJson.value.length) {
    selectJsonId.value++;
    startAnalysis();
  }
}
</script>

<template>
  <header class="shadow-md">
    <div class="container mx-auto py-2 px-4 lg:px-20 flex items-center justify-between">
      <div class="text-xl font-bold">圣遗物分析仪</div>
      <UButton variant="ghost" to="https://github.com/rogeryoungh/gi-artifact-analysis" target="_blank">
        GitHub
      </UButton>
    </div>
  </header>
  <main class="container mx-auto px-4 lg:px-20 my-10">
    <div class="flex flex-col lg:flex-row gap-4">
      <div class="min-w-0 flex-3">
        <UCard>
          <template #header>
            <h2 class="font-semibold">输入</h2>
          </template>
          <UTabs v-model="selectInputMethod" :items="inputMethodOptions" :ui="{ list: 'self-center' }">
            <template #image>
              <ImageUploaderButton class="h-80" @update="(file) => uploadImage = file" />
            </template>
            <template #json>
              <div class="flex flex-wrap items-center justify-center gap-3">
                <JsonUploadButton @update="onJsonSelected" />
                <div>总计 {{ selectJsonId }} / {{ monaJson.length }}</div>
                <UButton variant="ghost" :disabled="selectJsonId <= 1" @click="prevOnClick">上一个</UButton>
                <UButton variant="ghost" :disabled="selectJsonId >= monaJson.length" @click="nextOnClick">下一个</UButton>
              </div>
            </template>
          </UTabs>
        </UCard>
        <UCard v-if="selectInputMethod === 'json'" class="mt-4">
          <template #header>
            <h2 class="font-semibold">过滤</h2>
          </template>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="套装">
              <USelect v-model="filterEquipmentRef.setName" :items="setNameOptions" class="w-full" />
            </UFormField>
            <UFormField label="主词条">
              <USelect v-model="filterEquipmentRef.mainAttr" :items="mainAttrOptions" class="w-full" />
            </UFormField>
          </div>
          <div class="mt-4 grid grid-cols-2 items-end gap-4 sm:grid-cols-4">
            <UFormField label="部位">
              <USelect v-model="filterEquipmentRef.position" :items="positionOptions" class="w-full" />
            </UFormField>
            <UFormField label="最低等级">
              <UInputNumber v-model="filterEquipmentRef.minLevel" :increment="false" :decrement="false" class="w-full" />
            </UFormField>
            <UFormField label="最高等级">
              <UInputNumber v-model="filterEquipmentRef.maxLevel" :increment="false" :decrement="false" class="w-full" />
            </UFormField>
            <UButton class="justify-center" :disabled="!uploadJson" @click="uploadJson && onJsonUpload(uploadJson)">
              过滤
            </UButton>
          </div>
        </UCard>
      </div>
      <UCard class="min-w-0 flex-3">
        <template #header>
          <h2 class="font-semibold">参数</h2>
        </template>
        <div class="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <div v-for="item in entries" :key="item.key" class="flex items-center gap-4">
            <span class="w-12">{{ item.label }}</span>
            <USlider v-model="weight[item.key]" :aria-label="item.label" class="min-w-0 flex-1" />
            <span class="tabular-nums">{{ (weight[item.key] / 100).toFixed(2) }}</span>
          </div>
        </div>
        <div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <UFormField label="预设角色" class="col-span-2 sm:col-span-1">
            <USelect :items="characterPresets" placeholder="请选择" class="w-full" @update:model-value="onSelectCharacterPreset" />
          </UFormField>
          <UFormField label="当前分数">
            <UInputNumber v-model="infoRef.current" :increment="false" :decrement="false" class="w-full" />
          </UFormField>
          <UFormField label="毕业分数">
            <UInputNumber v-model="infoRef.target" :increment="false" :decrement="false" class="w-full" />
          </UFormField>
        </div>
        <UButton class="mt-6 w-full justify-center" @click="startAnalysis">开始分析</UButton>
      </UCard>

    </div>

    <UCard class="mt-4 min-h-30">
      <template #header>
        <h2 class="font-semibold">结果</h2>
      </template>
      <p class="py-2">让我们看看是哪个旅行者，又出了极品圣遗物呢 ✨</p>
      <div v-if="show.chart">
        <p class="py-2">识别结果：{{ infoRef.artifactInfo }}。</p>
        <p class="py-2">超过当前分数的概率：{{ (infoRef.currentProbability * 100).toFixed(2) }}%，达到毕业分数的概率：{{
          (infoRef.targetProbability * 100).toFixed(2) }}%。</p>
      </div>
      <div v-if="show.chart">
        <canvas ref="chartCanvas" role="img" aria-label="圣遗物分数的概率密度和累计概率"></canvas>
      </div>
      <USkeleton v-if="show.chartSkeleton" class="h-80" />
    </UCard>

  </main>
  <footer class="mt-8">
    <div class="container mx-auto px-4 py-4 text-center text-sm text-muted">
      © 2025 rogeryoungh
    </div>
  </footer>
</template>
