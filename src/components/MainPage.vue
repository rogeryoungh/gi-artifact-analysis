<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import ArtifactDropzone from './ArtifactDropzone.vue';
import ArtifactResultEditor from './ArtifactResultEditor.vue';
import ScoreChart from './ScoreChart.vue';
import ScorePanel, { type ScoreRow } from './ScorePanel.vue';
import { OcrService } from '../services/OcrService';
import { Substats, type Artifact } from '../utils/Artifact';
import type { ArtifactFieldSelection } from '../utils/ArtifactFields';
import { parseArtifact } from '../utils/ArtifactParse';
import { calculateScoreDistribution } from '../utils/ArtifactScore';
import type { CharacterPreset } from '../utils/CharacterPresets';
import { matchingPresetRule } from '../utils/CharacterPresets';

const { presets } = defineProps<{ presets: readonly CharacterPreset[] }>();
const ocrService = new OcrService();
const toast = useToast();
let modelReady: Promise<void> | undefined;

let pendingImage: File | undefined;
const analyzing = ref(false);
const imageUrl = ref<string | null>(null);
const recognizeError = ref<string>();
const result = shallowRef<Artifact | null>(null);
const recognizedArtifact = shallowRef<Artifact | null>(null);
const imageRevision = ref(0);
const fieldSelection = shallowRef<ArtifactFieldSelection>();
const editorOpen = ref(false);
const selectedSlot = computed(() => fieldSelection.value?.slot);
const selectedMainStat = computed(() => fieldSelection.value?.mainStat);
const selectedSet = computed(() => fieldSelection.value?.setName);
const chartPresetId = ref<string | null>(null);

const scoredRows = computed<ScoreRow[]>(() => {
  const artifact = result.value;
  if (!artifact) return [];
  const slot = selectedSlot.value;
  const mainStat = selectedMainStat.value;
  const rows: ScoreRow[] = [];
  for (const preset of presets) {
    const rule = matchingPresetRule(preset, slot, mainStat);
    if (!rule) continue;
    const { id, name, setName } = preset;
    rows.push({ id, name, setName, score: calculateScoreDistribution(artifact, rule.weights, mainStat) });
  }
  return rows;
});
const scoreGroups = computed(() => {
  const setName = selectedSet.value;
  const matching: ScoreRow[] = [];
  const other: ScoreRow[] = [];
  for (const row of scoredRows.value) {
    (row.setName === setName ? matching : other).push(row);
  }
  const byP50 = (a: ScoreRow, b: ScoreRow) => b.score.p50 - a.score.p50;
  return [
    { title: '套装适配', rows: matching.sort(byP50) },
    { title: '散件适配', rows: other.sort(byP50) },
  ];
});
const chartRow = computed(() => scoredRows.value.find(row => row.id === chartPresetId.value));

// The chart follows the best-fitting preset until the user picks a row themselves.
const chartPicked = ref(false);
watch(scoreGroups, groups => {
  if (chartPicked.value && (chartPresetId.value === null ||
    groups.some(({ rows }) => rows.some(row => row.id === chartPresetId.value)))) return;
  chartPicked.value = false;
  chartPresetId.value = groups.find(({ rows }) => rows.length)?.rows[0]?.id ?? null;
}, { immediate: true });

function toggleChart(id: string) {
  chartPicked.value = true;
  chartPresetId.value = chartPresetId.value === id ? null : id;
}

function closeChart() {
  chartPicked.value = true;
  chartPresetId.value = null;
}

function setImage(file: File) {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
  imageUrl.value = URL.createObjectURL(file);
  selectImage(file);
}

function loadModel() {
  if (!modelReady) {
    const description = ref('');
    const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(2);
    const ready = ocrService.init((loaded, total) => {
      const downloaded = `${mib(loaded)} MiB`;
      description.value = !total ? downloaded
        : loaded === total ? `${downloaded} · 正在初始化`
        : `${mib(loaded)} / ${mib(total)} MiB · ${Math.floor(100 * loaded / total)}%`;
    }).catch(error => {
      modelReady = undefined;
      throw error;
    });
    modelReady = toast.promise(ready, {
      loading: { title: '正在加载 OCR 模型', description: () => h('span', description.value), close: false, progress: false },
      success: { title: 'OCR 模型已就绪', color: 'success' },
      error: error => ({ title: 'OCR 模型加载失败', description: String(error), color: 'error' }),
    });
  }
  return modelReady;
}

onMounted(() => { loadModel(); });

onUnmounted(() => {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
});

async function selectImage(file: File) {
  imageRevision.value++;
  recognizedArtifact.value = null;
  fieldSelection.value = undefined;
  pendingImage = file;
  result.value = null;
  recognizeError.value = undefined;
  editorOpen.value = false;
  chartPresetId.value = null;
  chartPicked.value = false;
  if (analyzing.value) return;

  analyzing.value = true;
  while (pendingImage) {
    const image = pendingImage;
    pendingImage = undefined;
    try {
      await loadModel();
      if (pendingImage) continue;
      const recognized = await ocrService.detectAndRecognize(image);
      if (pendingImage) continue;

      console.log('OCR 结果', recognized);
      const parsed = parseArtifact(recognized);
      fieldSelection.value = parsed.fields;
      if ('error' in parsed) {
        recognizeError.value = parsed.error;
        editorOpen.value = true;
        continue;
      }
      console.log('配对结果', parsed.artifact);
      recognizedArtifact.value = parsed.artifact;
      result.value = parsed.artifact;
    } catch (error) {
      if (!pendingImage) {
        recognizeError.value = (error as Error).message;
        editorOpen.value = true;
      }
    }
  }
  analyzing.value = false;
}
</script>

<template>
  <main class="flex flex-1 flex-col">
    <section v-if="!imageRevision" class="mx-auto flex w-full max-w-2xl flex-1 items-center px-6 py-16">
      <ArtifactDropzone class="w-full" :active="true" :image-url="imageUrl" @update="setImage">
        <div class="flex flex-col items-center gap-2 px-6 text-center">
          <span class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UIcon name="i-lucide-image-plus" class="size-6" />
          </span>
          <span class="mt-1 text-base font-medium text-highlighted">粘贴截图，或点击选择图片</span>
          <span class="flex items-center gap-1 text-sm text-muted">
            <UKbd value="Ctrl" /><UKbd value="V" />，或直接拖入
          </span>
        </div>
      </ArtifactDropzone>
    </section>

    <div v-else class="mx-auto w-full max-w-7xl px-6 py-8 lg:px-8">
      <div class="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-10">
        <section>
          <ArtifactDropzone :active="true" :image-url="imageUrl" @update="setImage" />

            <p v-if="analyzing" role="status" class="mt-4 flex items-center gap-2 text-sm text-muted">
              <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin text-primary" />
              正在处理截图…
            </p>
            <UAlert v-else-if="recognizeError && !result" color="error" variant="soft" icon="i-lucide-triangle-alert"
              title="识别失败" :description="`${recognizeError}，请在下方手动填写。`" class="mt-4" />

            <div v-if="result && !editorOpen" class="mt-4 flex items-start gap-3">
              <ul class="flex flex-wrap gap-1.5" aria-label="识别结果">
                <li>
                  <UBadge color="neutral" variant="soft" size="lg">+{{ result.level }}</UBadge>
                </li>
                <li v-for="substat in result.substats" :key="substat.key">
                  <UBadge color="primary" variant="soft" size="lg">
                    {{ Substats[substat.key].shortName }} {{ substat.value }}{{ Substats[substat.key].percent ? '%' : '' }}
                  </UBadge>
                </li>
              </ul>
              <UButton class="ms-auto shrink-0" size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil"
                @click="editorOpen = true">
                修改
              </UButton>
            </div>

            <ArtifactResultEditor v-show="editorOpen" :key="imageRevision" :recognized="recognizedArtifact"
              :recognizing="analyzing" :closable="!!result" v-model="fieldSelection" @change="result = $event"
              @close="editorOpen = false" />
        </section>

        <div class="space-y-8">
          <ScorePanel :groups="scoreGroups" :selected-id="chartPresetId" :loading="analyzing" :ready="!!result"
            :has-presets="presets.length > 0" @select="toggleChart" />
          <ScoreChart v-if="chartRow" :key="chartRow.id" :name="chartRow.name" :score="chartRow.score"
            @close="closeChart" />
        </div>
      </div>
    </div>
  </main>
</template>
