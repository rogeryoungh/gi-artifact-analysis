<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import ArtifactResultEditor from "./ArtifactResultEditor.vue";
import CharacterPresetsPage from "./CharacterPresetsPage.vue";
import ImageUploaderButton from "./ImageUploaderButton.vue";
import { OcrService } from "../services/OcrService";
import {
  CategoryScale, Chart, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartOptions,
} from "chart.js";
import type { Artifact } from "../utils/Artifact";
import type { ArtifactFieldSelection } from "../utils/ArtifactFields";
import { parseArtifact } from "../utils/ArtifactParse";
import { calculateScoreDistribution, scoreDistributionToCurve } from "../utils/ArtifactScore";
import { loadPresetOverrides, resolveCharacterPresets } from "../utils/CharacterPresetStorage";
import { matchingPresetRule } from "../utils/CharacterPresets";

Chart.register(CategoryScale, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);

const toast = useToast();

const ocrService = new OcrService();

const presetOverrides = shallowRef(loadPresetOverrides());
const presets = computed(() => resolveCharacterPresets(presetOverrides.value));
const showPresets = ref(location.hash === "#presets");
const updatePage = () => { showPresets.value = location.hash === "#presets"; };
onMounted(() => window.addEventListener("hashchange", updatePage));
onUnmounted(() => window.removeEventListener("hashchange", updatePage));

let modelReady: Promise<void> | undefined;
let pendingImage: File | undefined;
const analyzing = ref(false);
const result = shallowRef<Artifact | null>(null);
const recognizedArtifact = shallowRef<Artifact | null>(null);
const imageRevision = ref(0);
const fieldSelection = shallowRef<ArtifactFieldSelection>();
const selectedSlot = computed(() => fieldSelection.value?.slot);
const selectedMainStat = computed(() => fieldSelection.value?.mainStat);
const selectedSet = computed(() => fieldSelection.value?.setName);
const chartPresetId = ref<string | null>(null);
const scoredRows = computed(() => {
  const artifact = result.value;
  if (!artifact) return [];
  const slot = selectedSlot.value;
  const mainStat = selectedMainStat.value;
  const rows = [];
  for (const preset of presets.value) {
    const rule = matchingPresetRule(preset, slot, mainStat);
    if (!rule) continue;
    const { id, name, setName } = preset;
    rows.push({ id, name, setName, score: calculateScoreDistribution(artifact, rule.weights, mainStat) });
  }
  return rows;
});
const scoreGroups = computed(() => {
  const setName = selectedSet.value;
  type ScoreRow = (typeof scoredRows.value)[number];
  const matching: ScoreRow[] = [];
  const other: ScoreRow[] = [];
  for (const row of scoredRows.value) {
    const group = row.setName === setName ? matching : other;
    group.push(row);
  }
  const byP50 = (a: ScoreRow, b: ScoreRow) => b.score.p50 - a.score.p50;
  return [
    { title: "套装适配", rows: matching.sort(byP50) },
    { title: "散件适配", rows: other.sort(byP50) },
  ];
});
const chartRow = computed(() => scoredRows.value.find(row => row.id === chartPresetId.value));

const chartPanel = ref<HTMLDivElement | null>(null);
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
  maintainAspectRatio: false,
  animation: false,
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

let chart: Chart<"line"> | undefined;
watch(chartCanvas, (canvas, _, onCleanup) => {
  if (!canvas) return;
  chart = new Chart<"line">(canvas, { type: "line", data: chartData, options: chartOptions });
  onCleanup(() => {
    chart?.destroy();
    chart = undefined;
  });
});

watch(chartRow, row => {
  if (!row) {
    chartPresetId.value = null;
    return;
  }
  const { labels, density, cumulative } = scoreDistributionToCurve(row.score);
  chartData.labels = labels;
  chartData.datasets[0].data = density;
  chartData.datasets[1].data = cumulative;
  chart?.update();
});

async function showChart(id: string) {
  chartPresetId.value = id;
  await nextTick();
  chartPanel.value?.scrollIntoView({ block: "nearest" });
}

async function selectImage(file: File) {
  imageRevision.value++;
  recognizedArtifact.value = null;
  fieldSelection.value = undefined;
  pendingImage = file;
  result.value = null;
  chartPresetId.value = null;
  if (analyzing.value) return;

  analyzing.value = true;
  while (pendingImage) {
    const image = pendingImage;
    pendingImage = undefined;
    try {
      await (modelReady ??= ocrService.init());
      if (pendingImage) continue;
      const recognized = await ocrService.detectAndRecognize(image);
      if (pendingImage) continue;

      console.log("OCR 结果", recognized);
      const parsed = parseArtifact(recognized);
      fieldSelection.value = parsed.fields;
      if ("error" in parsed) {
        toast.add({ color: "error", title: "识别失败", description: parsed.error });
        continue;
      }
      const { artifact } = parsed;
      console.log("配对结果", artifact);
      recognizedArtifact.value = artifact;
      result.value = artifact;
    } catch (error) {
      if (!pendingImage) {
        toast.add({ color: "error", title: "识别失败", description: (error as Error).message });
      }
    }
  }
  analyzing.value = false;
}
</script>

<template>
  <header class="shadow-md">
    <div class="container mx-auto py-2 px-4 lg:px-20 flex items-center justify-between">
      <div class="text-xl font-bold">圣遗物分析仪</div>
      <nav aria-label="主导航" class="ml-6 mr-auto flex gap-2">
        <UButton to="#analysis" :variant="showPresets ? 'ghost' : 'soft'" :aria-current="!showPresets ? 'page' : undefined">
          截图分析
        </UButton>
        <UButton to="#presets" :variant="showPresets ? 'soft' : 'ghost'" :aria-current="showPresets ? 'page' : undefined">
          角色预设
        </UButton>
      </nav>
      <UButton variant="ghost" to="https://github.com/rogeryoungh/gi-artifact-analysis" target="_blank">
        GitHub
      </UButton>
    </div>
  </header>
  <CharacterPresetsPage v-if="showPresets" v-model="presetOverrides" :presets="presets" />
  <main v-show="!showPresets" class="container mx-auto px-4 lg:px-20 my-10">
    <div class="flex flex-col lg:flex-row gap-4">
      <div class="min-w-0 flex-3">
        <UCard>
          <template #header>
            <h2 class="font-semibold">输入</h2>
          </template>
          <ImageUploaderButton class="h-80" :active="!showPresets" @update="selectImage" />
          <p v-if="analyzing" class="mt-4 text-sm text-muted" role="status">正在识别…</p>
          <ArtifactResultEditor v-if="imageRevision" :key="imageRevision" :recognized="recognizedArtifact"
            :recognizing="analyzing" v-model="fieldSelection" class="mt-4" @change="result = $event" />
        </UCard>
      </div>
      <UCard class="min-w-0 flex-3">
        <template #header>
          <h2 class="font-semibold">角色评分（+20 预估）</h2>
        </template>
        <div class="space-y-5">
          <section v-for="group in scoreGroups" :key="group.title">
            <h3 class="mb-3 text-sm font-semibold">{{ group.title }}</h3>
            <table v-if="group.rows.length" class="w-full border-collapse text-sm" :aria-label="group.title">
              <thead class="border-b border-default text-muted">
                <tr>
                  <th scope="col" class="pb-2 text-left font-medium">角色预设</th>
                  <th scope="col" class="pb-2 pl-3 text-right font-medium" title="第 20 百分位">P20</th>
                  <th scope="col" aria-sort="descending" class="pb-2 pl-3 text-right font-semibold text-primary" title="中位分">P50 ↓</th>
                  <th scope="col" class="pb-2 pl-3 text-right font-medium" title="第 90 百分位">P90</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="{ id, name, score } in group.rows" :key="id">
                  <th scope="row" class="break-all py-3 text-left font-medium">
                    <UButton size="xs" :variant="chartPresetId === id ? 'soft' : 'ghost'"
                      :aria-pressed="chartPresetId === id" class="-ml-2 max-w-full text-left" @click="showChart(id)">
                      <span class="whitespace-normal break-all">{{ name }}</span>
                    </UButton>
                  </th>
                  <td class="py-3 pl-3 text-right tabular-nums">{{ score.p20.toFixed(2) }}</td>
                  <td class="py-3 pl-3 text-right font-semibold tabular-nums">{{ score.p50.toFixed(2) }}</td>
                  <td class="py-3 pl-3 text-right tabular-nums">{{ score.p90.toFixed(2) }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="text-sm text-muted">无</p>
          </section>
        </div>
        <div v-if="!presets.length" class="mt-5">
          <p class="mb-3 text-sm text-muted">还没有角色预设。</p>
          <UButton to="#presets" variant="soft">前往角色预设</UButton>
        </div>
      </UCard>

    </div>

    <UCard v-if="chartRow" class="mt-4 min-h-30">
      <template #header>
        <div class="flex items-center justify-between gap-4">
          <h2 class="font-semibold">{{ chartRow.name }} · 强化分布</h2>
          <UButton color="neutral" variant="ghost" size="xs" @click="chartPresetId = null">收起图表</UButton>
        </div>
      </template>
      <p class="py-2">让我们看看是哪个旅行者，又出了极品圣遗物呢 ✨</p>
      <div ref="chartPanel" class="relative h-[28rem]">
        <canvas ref="chartCanvas" role="img" aria-label="圣遗物分数的概率密度和累计概率"></canvas>
      </div>
    </UCard>

  </main>
  <footer class="mt-8">
    <div class="container mx-auto px-4 py-4 text-center text-sm text-muted">
      © 2025 rogeryoungh
    </div>
  </footer>
</template>
