<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { SUBSTAT_ACTIVATION_LEVEL, Substats, validateArtifact, type Artifact, type SubstatKey } from '../utils/Artifact';
import { ArtifactSlotOptions, mainStatForSlot, mainStatOptions, type ArtifactFieldSelection, type ArtifactSlot, type MainStatKey } from '../utils/ArtifactFields';
import { ArtifactSetNames, type ArtifactSetName } from '../utils/ArtifactSets';

const props = defineProps<{ recognized: Artifact | null; recognizing: boolean; closable?: boolean }>();
const emit = defineEmits<{ change: [artifact: Artifact | null]; close: [] }>();

const selection = defineModel<ArtifactFieldSelection>();
const level = ref<string>();
const substats = ref<{ id: number; key?: SubstatKey; value?: string; pending?: true }[]>([]);
const error = ref<string>();
const edited = ref(false);
let nextSubstatId = 0;
const substatOptions = Substats.map(({ shortName }, key) => ({ label: shortName, value: key as SubstatKey }));
const unsetSet = '未选择';
const setOptions: (ArtifactSetName | typeof unsetSet)[] = [unsetSet, ...ArtifactSetNames];
const levelSteps = [0, 4, 8, 12, 16, 20];
const mainStats = computed(() => mainStatOptions(selection.value?.slot));
const beforeActivation = computed(() => !(Number(level.value) >= SUBSTAT_ACTIVATION_LEVEL));
// Only a full set of substats before +4 can hold one unactivated substat.
const canPend = computed(() => beforeActivation.value && substats.value.length === 4);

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

function setLevel(value: string) {
  level.value = value;
  publishDraft();
}

function addSubstat() {
  substats.value.push({ id: nextSubstatId++ });
  publishDraft();
}

function removeSubstat(index: number) {
  substats.value.splice(index, 1);
  publishDraft();
}

function togglePending(row: { pending?: true }) {
  const pending = !row.pending;
  for (const item of substats.value) item.pending = pending && item === row ? true : undefined;
  publishDraft();
}
</script>

<template>
  <section aria-labelledby="artifact-result-editor" class="mt-6">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h3 id="artifact-result-editor" class="text-sm font-medium text-highlighted">识别结果</h3>
      <div class="flex items-center gap-1">
        <UTooltip v-if="edited && recognized" text="还原识别结果">
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" aria-label="还原识别结果"
            @click="restoreRecognized" />
        </UTooltip>
        <UTooltip v-if="selection" text="清空选填">
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eraser" aria-label="清空选填"
            @click="selection = undefined" />
        </UTooltip>
        <UButton v-if="closable" size="xs" color="neutral" variant="ghost" icon="i-lucide-check" @click="emit('close')">
          完成
        </UButton>
      </div>
    </div>

    <fieldset :disabled="recognizing" class="grid grid-cols-2 gap-4">
      <UFormField label="套装" class="col-span-2">
        <USelectMenu :items="setOptions" :model-value="selection?.setName" placeholder="请选择套装"
          :search-input="{ placeholder: '搜索套装名' }" class="w-full" @update:model-value="selectSet" />
      </UFormField>
      <UFormField label="部位">
        <USelect :items="ArtifactSlotOptions" :model-value="selection?.slot" placeholder="请选择部位" class="w-full"
          @update:model-value="selectSlot" />
      </UFormField>
      <UFormField label="主词条">
        <USelect :items="mainStats" :model-value="selection?.mainStat" :disabled="mainStats.length < 2"
          :placeholder="selection?.slot ? '请选择主词条' : '请先选择部位'" class="w-full"
          @update:model-value="selectMainStat" />
      </UFormField>
    </fieldset>

    <fieldset :disabled="recognizing" class="mt-4 space-y-2">
      <div class="flex items-center gap-3">
        <span class="text-sm text-muted">强化等级</span>
        <UInput inputmode="numeric" :model-value="level" aria-label="强化等级" class="w-20"
          @update:model-value="setLevel" />
        <div class="flex items-center rounded-md ring-1 ring-default" role="group" aria-label="快捷选择强化等级">
          <button v-for="step in levelSteps" :key="step" type="button" :aria-pressed="Number(level) === step"
            class="cursor-pointer px-2 py-1 text-xs tabular-nums transition-colors first:rounded-s-md last:rounded-e-md"
            :class="Number(level) === step ? 'bg-primary/10 font-semibold text-primary' : 'text-muted hover:text-highlighted'"
            @click="setLevel(String(step))">
            +{{ step }}
          </button>
        </div>
      </div>

      <div v-for="(row, index) in substats" :key="row.id"
        class="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-center gap-2">
        <USelect :items="substatOptions" :model-value="row.key" :aria-label="`副词条 ${index + 1} 类型`"
          placeholder="选择副词条" class="w-full" @update:model-value="key => { row.key = key; publishDraft(); }" />
        <UInput inputmode="decimal" :model-value="row.value" :aria-label="`副词条 ${index + 1} 数值`" placeholder="数值"
          class="w-full" @update:model-value="value => { row.value = value; publishDraft(); }">
          <template v-if="row.key !== undefined && Substats[row.key].percent" #trailing>
            <span class="text-sm text-muted">%</span>
          </template>
        </UInput>
        <div class="flex items-center">
          <UTooltip v-if="canPend" :text="row.pending ? '取消待激活' : '标记为待激活（+4 后才会出现）'">
            <UButton size="xs" :color="row.pending ? 'warning' : 'neutral'" :variant="row.pending ? 'soft' : 'ghost'"
              icon="i-lucide-hourglass" :aria-label="`副词条 ${index + 1} 待激活`" :aria-pressed="!!row.pending"
              @click="togglePending(row)" />
          </UTooltip>
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="`移除副词条 ${index + 1}`"
            @click="removeSubstat(index)" />
        </div>
      </div>

      <UButton v-if="substats.length < 4" size="xs" variant="soft" icon="i-lucide-plus" @click="addSubstat">
        添加副词条
      </UButton>
      <p v-if="error" role="alert" class="flex items-center gap-1.5 text-sm text-error">
        <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />
        {{ error }}
      </p>
    </fieldset>
  </section>
</template>
