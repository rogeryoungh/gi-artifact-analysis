<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { SUBSTAT_ACTIVATION_LEVEL, Substats, validateArtifact, type Artifact, type SubstatKey } from '../utils/Artifact';
import { ArtifactSlotOptions, mainStatForSlot, mainStatOptions, type ArtifactFieldSelection, type ArtifactSlot, type MainStatKey } from '../utils/ArtifactFields';
import { ArtifactSetNames, type ArtifactSetName } from '../utils/ArtifactSets';

const props = defineProps<{ recognized: Artifact | null; recognizing: boolean }>();
const emit = defineEmits<{ change: [artifact: Artifact | null] }>();

const selection = defineModel<ArtifactFieldSelection>();
const level = ref<string>();
const substats = ref<{ id: number; key?: SubstatKey; value?: string; pending?: true }[]>([]);
const error = ref<string>();
const edited = ref(false);
let nextSubstatId = 0;
const substatOptions = Substats.map(({ shortName }, key) => ({ label: shortName, value: key as SubstatKey }));
const unsetSet = '未选择';
const setOptions: (ArtifactSetName | typeof unsetSet)[] = [unsetSet, ...ArtifactSetNames];
const mainStats = computed(() => mainStatOptions(selection.value?.slot));
const beforeActivation = computed(() => !(Number(level.value) >= SUBSTAT_ACTIVATION_LEVEL));

function selectSlot(slot: ArtifactSlot) {
  selection.value = { ...selection.value, slot, mainStat: mainStatForSlot(slot, selection.value?.mainStat) };
}

function selectMainStat(mainStat: MainStatKey) {
  if (selection.value?.slot) selection.value = { ...selection.value, mainStat };
}

function selectSet(value?: ArtifactSetName | typeof unsetSet) {
  const setName = value === unsetSet ? undefined : value;
  selection.value = setName || selection.value?.slot ? { ...selection.value, setName } : undefined;
}

function resetDraft(artifact: Artifact | null) {
  level.value = artifact ? String(artifact.level) : undefined;
  substats.value = artifact?.substats.map(({ key, value, pending }) => ({ key, value: String(value), pending, id: nextSubstatId++ })) ?? [];
  error.value = undefined;
  edited.value = false;
}

watch(() => props.recognized, resetDraft, { immediate: true });

function restoreRecognized() {
  resetDraft(props.recognized);
  emit('change', props.recognized);
}

function publishDraft() {
  edited.value = true;
  const result = validateArtifact({
    level: readNumber(level.value),
    substats: substats.value.map(({ key, value, pending }) => ({
      key, value: readNumber(value), pending: beforeActivation.value ? pending : undefined,
    })),
  });
  if ('error' in result) {
    error.value = result.error;
    emit('change', null);
  } else {
    error.value = undefined;
    emit('change', result.artifact);
  }
}

function readNumber(value?: string): number | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
}

function addSubstat() {
  substats.value.push({ id: nextSubstatId++ });
  publishDraft();
}

function removeSubstat(index: number) {
  substats.value.splice(index, 1);
  publishDraft();
}
</script>

<template>
  <section aria-labelledby="artifact-result-editor">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 id="artifact-result-editor" class="text-sm font-medium">调整解析结果</h3>
      <div class="flex items-center gap-1">
        <UButton v-if="edited && recognized" size="xs" color="neutral" variant="ghost" @click="restoreRecognized">
          还原识别结果
        </UButton>
        <UButton v-if="selection" size="xs" color="neutral" variant="ghost" @click="selection = undefined">
          清空选填字段
        </UButton>
      </div>
    </div>
    <fieldset :disabled="recognizing" class="grid grid-cols-2 gap-4">
      <UFormField label="套装名" class="col-span-2">
        <USelectMenu :items="setOptions" :model-value="selection?.setName" placeholder="请选择套装"
          :search-input="{ placeholder: '搜索套装名' }" class="w-full" @update:model-value="selectSet" />
      </UFormField>
      <UFormField label="部位">
        <USelect :items="ArtifactSlotOptions" :model-value="selection?.slot" placeholder="请选择部位" class="w-full"
          @update:model-value="selectSlot" />
      </UFormField>
      <UFormField label="主词条">
        <USelect :items="mainStats" :model-value="selection?.mainStat" :disabled="mainStats.length < 2"
          :placeholder="selection?.slot ? '请选择主词条' : '请先选择部位'" class="w-full" @update:model-value="selectMainStat" />
      </UFormField>
    </fieldset>
    <fieldset :disabled="recognizing" class="mt-4 space-y-3">
      <UFormField label="强化等级">
        <UInput inputmode="numeric" :model-value="level" class="w-28"
          @update:model-value="value => { level = value; publishDraft(); }" />
      </UFormField>
      <div v-for="(row, index) in substats" :key="row.id"
        class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3">
        <USelect :items="substatOptions" :model-value="row.key" :aria-label="`副词条 ${index + 1} 类型`"
          placeholder="选择副词条" class="w-full"
          @update:model-value="key => { row.key = key; publishDraft(); }" />
        <UInput inputmode="decimal" :model-value="row.value" :aria-label="`副词条 ${index + 1} 数值`"
          placeholder="数值" class="w-full" @update:model-value="value => { row.value = value; publishDraft(); }">
          <template v-if="(row.pending && beforeActivation) || (row.key !== undefined && Substats[row.key].percent)" #trailing>
            <span v-if="row.key !== undefined && Substats[row.key].percent" class="text-sm text-muted">%</span>
            <span v-if="row.pending && beforeActivation" class="text-xs text-muted">待激活</span>
          </template>
        </UInput>
        <UButton size="xs" color="neutral" variant="ghost" :aria-label="`移除副词条 ${index + 1}`"
          @click="removeSubstat(index)">移除</UButton>
      </div>
      <UButton v-if="substats.length < 4" size="xs" variant="soft" @click="addSubstat">添加副词条</UButton>
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    </fieldset>
  </section>
</template>
