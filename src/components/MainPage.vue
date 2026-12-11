<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, ref, shallowReactive, shallowRef, watch } from 'vue';
import ArtifactDropzone from './ArtifactDropzone.vue';
import ArtifactResultEditor from './ArtifactResultEditor.vue';
import ScoreChart from './ScoreChart.vue';
import ScorePanel, { type ScoreRow } from './ScorePanel.vue';
import { OcrService } from '../services/OcrService';
import { Substats, type Artifact } from '../utils/Artifact';
import type { ArtifactFieldSelection } from '../utils/ArtifactFields';
import { calculateScoreDistribution } from '../utils/ArtifactScore';
import { matchingPresetRule, type CharacterPreset } from '../utils/CharacterPresets';

type Screenshot = {
  file: File; url: string; fields?: ArtifactFieldSelection;
  artifact?: Artifact; error?: string; result?: Artifact | null; editing?: boolean;
};
const { presets } = defineProps<{ presets: readonly CharacterPreset[] }>();
const image = shallowRef<Screenshot>();
const analyzing = computed(() => image.value?.result === undefined);
const chartChoice = ref<string | null>(); // undefined: automatic; null: closed
const scoreGroups = computed(() => {
  const matching: ScoreRow[] = [], other: ScoreRow[] = [];
  const { fields, result } = image.value ?? {};
  if (result) for (const preset of presets) {
    const rule = matchingPresetRule(preset, fields?.slot, fields?.mainStat);
    if (!rule) continue;
    const { id, name, setName } = preset;
    const score = calculateScoreDistribution(result, rule.weights, fields?.mainStat);
    (setName === fields?.setName ? matching : other).push({ id, name, score });
  }
  const rank = (a: ScoreRow, b: ScoreRow) => b.score.p50 - a.score.p50;
  return [{ title: '套装适配', rows: matching.sort(rank) }, { title: '散件适配', rows: other.sort(rank) }];
});
const chartRow = computed(() => {
  const choice = chartChoice.value;
  if (choice === null) return;
  const [{ rows: matching }, { rows: other }] = scoreGroups.value;
  const selected = choice && (matching.find(row => row.id === choice) ?? other.find(row => row.id === choice));
  return selected || matching[0] || other[0];
});
watch(chartRow, row => { if (chartChoice.value && row?.id !== chartChoice.value) chartChoice.value = undefined; });

const ocr = new OcrService();
const toast = useToast();
let ready: Promise<void> | undefined;
function loadModel() {
  if (ready) return ready;
  const description = ref('');
  const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(2);
  return ready = toast.promise(ocr.init((loaded, total) => {
    description.value = total && loaded !== total
      ? `${mib(loaded)} / ${mib(total)} MiB · ${Math.floor(100 * loaded / total)}%`
      : `${mib(loaded)} MiB${total ? ' · 正在初始化' : ''}`;
  }).catch(error => { ready = undefined; throw error; }), {
    loading: { title: '正在加载 OCR 模型', description: () => h('span', description.value), close: false, progress: false },
    success: { title: 'OCR 模型已就绪', color: 'success' },
    error: error => ({ title: 'OCR 模型加载失败', description: String(error), color: 'error' }),
  });
}
onMounted(() => { void loadModel(); });
onUnmounted(() => { if (image.value) URL.revokeObjectURL(image.value.url); });

async function selectImage(file: File) {
  const previous = image.value;
  if (previous) URL.revokeObjectURL(previous.url);
  image.value = shallowReactive<Screenshot>({ file, url: URL.createObjectURL(file) });
  chartChoice.value = undefined;
  if (previous && previous.result === undefined) return; // The running loop will pick up the latest screenshot.
  for (;;) {
    const current: Screenshot = image.value;
    try {
      await loadModel();
      if (current !== image.value) continue;
      Object.assign(current, await ocr.recognize(current.file));
    } catch (error) { current.error = error instanceof Error ? error.message : String(error); }
    if (current !== image.value) continue;
    current.result = current.artifact ?? null;
    current.editing = !current.result;
    return;
  }
}
</script>

<template>
  <main class="mx-auto w-full flex-1" :class="image
    ? 'grid max-w-7xl grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start content-start gap-10 px-6 py-8 lg:px-8'
    : 'flex max-w-2xl items-center px-6 py-16'">
    <section class="w-full">
      <ArtifactDropzone :image-url="image?.url ?? null" @update="selectImage" />
      <template v-if="image">
        <p v-if="analyzing" role="status" class="mt-4 flex items-center gap-2 text-sm text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin text-primary" /> 正在处理截图…
        </p>
        <UAlert v-else-if="image.error && !image.result" color="error" variant="soft" icon="i-lucide-triangle-alert"
          title="识别失败" :description="`${image.error}，请在下方手动填写。`" class="mt-4" />
        <div v-if="image.result && !image.editing" class="mt-4 flex items-start gap-3">
          <ul class="flex flex-wrap gap-1.5" aria-label="识别结果">
            <li><UBadge color="neutral" variant="soft" size="lg" :label="`+${image.result.level}`" /></li>
            <li v-for="stat in image.result.substats" :key="stat.key">
              <UBadge variant="soft" size="lg">{{ Substats[stat.key].shortName }} {{ stat.value }}{{ Substats[stat.key].percent ? '%' : '' }}</UBadge>
            </li>
          </ul>
          <UButton class="ms-auto shrink-0" size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil" label="修改"
            @click="image.editing = true" />
        </div>
        <ArtifactResultEditor v-if="!analyzing" v-show="image.editing" :key="image.url" v-model="image.fields"
          :recognized="image.artifact ?? null" @change="image.result = $event" @close="image.editing = false" />
      </template>
    </section>
    <div v-if="image" class="space-y-8">
      <ScorePanel :groups="scoreGroups" :selected-id="chartRow?.id ?? null" :loading="analyzing" :ready="!!image.result"
        :has-presets="presets.length > 0" @select="chartChoice = chartRow?.id === $event ? null : $event" />
      <ScoreChart v-if="chartRow" :key="chartRow.id" :name="chartRow.name" :score="chartRow.score" @close="chartChoice = null" />
    </div>
  </main>
</template>
