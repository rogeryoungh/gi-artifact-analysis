<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { SUBSTAT_ACTIVATION_LEVEL, Substats, validateArtifact, type Artifact, type SubstatKey } from '../utils/Artifact';
import { ArtifactSlotOptions, mainStatForSlot, mainStatOptions, type ArtifactFieldSelection } from '../utils/ArtifactFields';
import { ArtifactSetNames, type ArtifactSetName } from '../utils/ArtifactSets';

const { recognized } = defineProps<{ recognized: Artifact | null }>();
const emit = defineEmits<{ change: [artifact: Artifact | null]; close: [] }>();
const selection = defineModel<ArtifactFieldSelection>();
const mainStats = computed(() => mainStatOptions(selection.value?.slot));
const sets = ['未选择' as const, ...ArtifactSetNames];
const substats = Substats.map(({ shortName }, key) => ({ label: shortName, value: key as SubstatKey }));
const steps = [0, 4, 8, 12, 16, 20];
function selectSet(value?: ArtifactSetName | '未选择') {
  const setName = value === '未选择' ? undefined : value;
  selection.value = setName || selection.value?.slot ? { ...selection.value, setName } : undefined;
}

type Row = { id: number; key?: SubstatKey; value?: string; pending?: true };
let nextId = 0;
const fromOCR = () => ({
  level: recognized ? String(recognized.level) : undefined,
  substats: recognized?.substats.map<Row>(stat => ({ ...stat, id: nextId++, value: String(stat.value) })) ?? [],
});
const draft = ref(fromOCR());
const validation = shallowRef<ReturnType<typeof validateArtifact>>();
const level = computed(() => Number(draft.value.level));
const beforeActivation = computed(() => !(level.value >= SUBSTAT_ACTIVATION_LEVEL));
function readNumber(value?: string) {
  const text = value?.trim();
  return !text ? undefined : /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
}
function togglePending(row: Row) {
  for (const entry of draft.value.substats) entry.pending = entry === row && !entry.pending ? true : undefined;
}
watch(draft, (value, previous) => {
  const result = validation.value = value === previous ? validateArtifact({
    level: readNumber(value.level),
    substats: value.substats.map(({ key, value, pending }) => ({
      key, value: readNumber(value), pending: beforeActivation.value ? pending : undefined,
    })),
  }) : undefined;
  emit('change', !result ? recognized : 'artifact' in result ? result.artifact : null);
}, { deep: true });
</script>

<template>
  <section aria-labelledby="artifact-result-editor" class="mt-6">
    <div class="mb-3 flex items-center gap-1">
      <h3 id="artifact-result-editor" class="me-auto pe-1 text-sm font-medium text-highlighted">识别结果</h3>
      <UButton v-if="validation && recognized" size="xs" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw"
        aria-label="还原识别结果" title="还原识别结果" @click="draft = fromOCR()" />
      <UButton v-if="selection" size="xs" color="neutral" variant="ghost" icon="i-lucide-eraser"
        aria-label="清空选填" title="清空选填" @click="selection = undefined" />
      <UButton v-if="validation ? 'artifact' in validation : recognized" size="xs" color="neutral" variant="ghost"
        icon="i-lucide-check" label="完成" @click="emit('close')" />
    </div>
    <div class="grid grid-cols-2 gap-x-4 gap-y-2">
      <UFormField label="套装" class="col-span-2 mb-2">
        <USelectMenu :items="sets" :model-value="selection?.setName" placeholder="请选择套装" class="w-full"
          :search-input="{ placeholder: '搜索套装名' }" @update:model-value="selectSet" />
      </UFormField>
      <UFormField label="部位">
        <USelect :items="ArtifactSlotOptions" :model-value="selection?.slot" placeholder="请选择部位" class="w-full"
          @update:model-value="slot => selection = { ...selection, slot, mainStat: mainStatForSlot(slot, selection?.mainStat) }" />
      </UFormField>
      <UFormField label="主词条">
        <USelect :items="mainStats" :model-value="selection?.mainStat" :disabled="mainStats.length < 2" class="w-full"
          :placeholder="selection?.slot ? '请选择主词条' : '请先选择部位'" @update:model-value="mainStat => selection = { ...selection, mainStat }" />
      </UFormField>
      <div class="col-span-2 mt-2 flex items-center gap-3">
        <span class="text-sm text-muted">强化等级</span>
        <UInput v-model="draft.level" inputmode="numeric" aria-label="强化等级" class="w-20" />
        <UFieldGroup size="xs" class="rounded-md ring-1 ring-default" role="group" aria-label="快捷选择强化等级">
          <UButton v-for="step in steps" :key="step" :label="`+${step}`" :aria-pressed="level === step" class="tabular-nums"
            :color="level === step ? 'primary' : 'neutral'" :variant="level === step ? 'soft' : 'ghost'" @click="draft.level = String(step)" />
        </UFieldGroup>
      </div>
      <div v-for="(row, index) in draft.substats" :key="row.id" class="col-span-2 grid grid-cols-[minmax(0,1fr)_8rem_auto] items-center gap-2">
        <USelect v-model="row.key" :items="substats" :aria-label="`副词条 ${index + 1} 类型`" placeholder="选择副词条" class="w-full" />
        <UInput v-model="row.value" inputmode="decimal" :aria-label="`副词条 ${index + 1} 数值`" placeholder="数值" class="w-full">
          <template v-if="row.key !== undefined && Substats[row.key].percent" #trailing><span class="text-sm text-muted">%</span></template>
        </UInput>
        <div class="flex items-center">
          <UButton v-if="beforeActivation && draft.substats.length === 4" size="xs" icon="i-lucide-hourglass"
            :color="row.pending ? 'warning' : 'neutral'" :variant="row.pending ? 'soft' : 'ghost'" :aria-pressed="!!row.pending"
            :title="row.pending ? '取消待激活' : '标记为待激活（+4 后才会出现）'" :aria-label="`副词条 ${index + 1} 待激活`" @click="togglePending(row)" />
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x"
            :aria-label="`移除副词条 ${index + 1}`" @click="draft.substats.splice(index, 1)" />
        </div>
      </div>
      <UButton v-if="draft.substats.length < 4" size="xs" variant="soft" icon="i-lucide-plus" label="添加副词条"
        class="col-span-2 justify-self-start" @click="draft.substats.push({ id: nextId++ })" />
      <p v-if="validation && 'error' in validation" role="alert" class="col-span-2 flex items-center gap-1.5 text-sm text-error">
        <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" /> {{ validation.error }}
      </p>
    </div>
  </section>
</template>
