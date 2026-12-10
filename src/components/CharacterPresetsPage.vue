<script setup lang="ts">
import { computed, ref } from 'vue';
import { Substats } from '../utils/Artifact';
import {
  ArtifactSlotOptions, ArtifactSlots, MainStatNames, mainStatOptions, type MainStatKey,
} from '../utils/ArtifactFields';
import { ArtifactSetNames, type ArtifactSetName } from '../utils/ArtifactSets';
import { storePresetChange } from '../utils/CharacterPresetStorage';
import {
  buildPresetRules, samePresetConfig,
  type CharacterPreset, type PresetConfig, type PresetOverrides, type PresetRule,
} from '../utils/CharacterPresets';

const { presets } = defineProps<{ presets: readonly CharacterPreset[] }>();
const overrides = defineModel<PresetOverrides>({ required: true });
const toast = useToast();
const confirmingDelete = ref(false);
const confirmingDiscard = ref(false);
let pendingAction: (() => void) | undefined;
interface RuleDraft {
  id: number;
  slot?: PresetRule['slot'];
  mainStats: MainStatKey[];
  weights: number[];
}

let nextDraftId = 0;
const unsetSet = '不设套装';
const setOptions: (ArtifactSetName | typeof unsetSet)[] = [unsetSet, ...ArtifactSetNames];
const slotOptions = [
  { label: '通用（不限部位）', value: 'general' as const },
  { label: '花羽', value: 'flowerFeather' as const },
  ...ArtifactSlotOptions.filter(({ value }) => value !== 'flower' && value !== 'feather'),
];
const draft = ref<{ id: string | null; name: string; setName: ArtifactSetName | typeof unsetSet; rules: RuleDraft[] }>({
  id: null, name: '', setName: unsetSet, rules: [makeRule('general')],
});
const saved = ref<PresetConfig | null>(null);
const activeRuleId = ref<number | null>(draft.value.rules[0].id);
const activeRule = computed(() => draft.value.rules.find(rule => rule.id === activeRuleId.value));
const activeSlotOptions = computed(() => {
  const slot = activeRule.value?.slot;
  // Keep an existing single flower/feather rule editable without offering it for new rules.
  return slot === 'flower' || slot === 'feather'
    ? [...slotOptions, { label: `${ArtifactSlots[slot].label}（旧预设）`, value: slot }]
    : slotOptions;
});
const activeMainStatOptions = computed(() => ruleMainStatOptions(activeRule.value?.slot));
const saveError = ref<string>();

const draftConfig = computed<PresetConfig>(() => {
  const [first, ...rest] = draft.value.rules;
  const rule = ({ slot, mainStats, weights }: RuleDraft): PresetRule => ({ slot: slot!, mainStats, weights });
  return {
    name: draft.value.name.trim(),
    setName: draft.value.setName === unsetSet ? null : draft.value.setName,
    rules: [rule(first), ...rest.map(rule)],
  };
});
const dirty = computed(() => {
  if (saved.value) return !samePresetConfig(draftConfig.value, saved.value);
  const { name, setName, rules } = draft.value;
  return name.trim() !== '' || setName !== unsetSet || rules.length > 1 ||
    rules.some(rule => rule.slot !== 'general' || rule.weights.some(weight => weight !== 0));
});

function makeRule(slot?: PresetRule['slot'], source?: PresetRule): RuleDraft {
  return {
    id: nextDraftId++,
    slot,
    mainStats: source?.mainStats.slice() ?? [],
    weights: source?.weights.slice() ?? new Array<number>(Substats.length).fill(0),
  };
}

function createPreset() {
  const rule = makeRule('general');
  draft.value = { id: null, name: '', setName: unsetSet, rules: [rule] };
  saved.value = null;
  activeRuleId.value = rule.id;
  saveError.value = undefined;
}

function editPreset({ id, name, setName, rules }: CharacterPreset) {
  draft.value = { id, name, setName: setName ?? unsetSet, rules: rules.map(rule => makeRule(rule.slot, rule)) };
  saved.value = { name, setName, rules };
  activeRuleId.value = rules.length === 1 ? draft.value.rules[0].id : null;
  saveError.value = undefined;
}

const firstPreset = presets[0];
if (firstPreset) editPreset(firstPreset);

// Switching presets would silently drop unsaved edits.
function guard(action: () => void) {
  if (!dirty.value) {
    action();
    return;
  }
  pendingAction = action;
  confirmingDiscard.value = true;
}

defineExpose({ guard });

function confirmDiscard() {
  confirmingDiscard.value = false;
  const action = pendingAction;
  pendingAction = undefined;
  action?.();
}

function revertDraft() {
  if (draft.value.id !== null && saved.value) editPreset({ id: draft.value.id, ...saved.value });
}

function addRule() {
  const rule = makeRule();
  draft.value.rules.push(rule);
  activeRuleId.value = rule.id;
  saveError.value = undefined;
}

function removeRule(rule: RuleDraft) {
  draft.value.rules = draft.value.rules.filter(item => item.id !== rule.id);
  activeRuleId.value = draft.value.rules[0].id;
  saveError.value = undefined;
}

function ruleMainStatOptions(slot?: PresetRule['slot']) {
  return mainStatOptions(slot === 'general' || slot === 'flowerFeather' ? undefined : slot);
}

function selectRuleSlot(rule: RuleDraft, slot: PresetRule['slot']) {
  const stats = ruleMainStatOptions(slot);
  rule.slot = slot;
  rule.mainStats = stats.length === 1
    ? [stats[0].value]
    : rule.mainStats.filter(stat => stats.some(({ value }) => value === stat));
  saveError.value = undefined;
}

function clearWeights() {
  activeRule.value?.weights.fill(0);
}

function ruleSummary({ slot, mainStats }: RuleDraft) {
  if (!slot) return '待选部位';
  if (slot === 'general') return '通用（不限部位）';
  if (slot === 'flowerFeather') return '花羽';
  const { label, mainStats: allowed } = ArtifactSlots[slot];
  if (allowed.length === 1) return label;
  return `${label} · ${mainStats.map(stat => MainStatNames[stat]).join(' / ') || '待选主词条'}`;
}

function weightSummary(weights: number[]) {
  const labels: string[] = [];
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] !== 0) labels.push(`${Substats[i].shortName} ${weights[i]}`);
  }
  return labels.join(' · ') || '无非零权重';
}

function updatePreset(id: string, config: PresetConfig | null) {
  try {
    overrides.value = storePresetChange(overrides.value, id, config);
  } catch (error) {
    toast.add({ color: 'error', title: '无法保存角色预设', description: String(error) });
    return false;
  }
  return true;
}

function savePreset() {
  const name = draft.value.name.trim();
  if (!name) return;
  const ruleResult = buildPresetRules(draft.value.rules);
  if ('error' in ruleResult) {
    saveError.value = ruleResult.error;
    return;
  }
  const id = draft.value.id ?? `user:${crypto.randomUUID()}`;
  const setName = draft.value.setName === unsetSet ? null : draft.value.setName;
  const config: PresetConfig = { name, setName, rules: ruleResult.rules };

  if (updatePreset(id, config)) {
    editPreset({ id, ...config });
    toast.add({ color: 'success', title: '角色预设已保存' });
  }
}

function deletePreset() {
  const id = draft.value.id;
  if (id !== null && updatePreset(id, null)) {
    confirmingDelete.value = false;
    const first = presets.find(preset => preset.id !== id);
    if (first) editPreset(first);
    else createPreset();
  }
}
</script>

<template>
  <main class="mx-auto w-full max-w-7xl px-6 py-8 lg:px-8">
    <header class="mb-6">
      <h1 class="text-2xl font-semibold tracking-tight text-highlighted">角色预设</h1>
    </header>

    <div class="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-10">
      <aside class="sticky top-20">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-highlighted">预设列表</h2>
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-plus" @click="guard(createPreset)">
            新建
          </UButton>
        </div>
        <ul v-if="presets.length" class="space-y-0.5">
          <li v-for="preset in presets" :key="preset.id">
            <button type="button" :aria-pressed="draft.id === preset.id"
              class="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-3 py-2 text-left transition-colors"
              :class="draft.id === preset.id ? 'bg-primary/10' : 'hover:bg-elevated'"
              @click="guard(() => editPreset(preset))">
              <span class="truncate text-sm font-medium" :class="draft.id === preset.id ? 'text-primary' : 'text-highlighted'">
                {{ preset.name }}
              </span>
              <span class="truncate text-xs" :class="draft.id === preset.id ? 'text-primary/80' : 'text-dimmed'">
                {{ preset.setName ?? '不限套装' }} · {{ preset.rules.length }} 个权重组
              </span>
            </button>
          </li>
        </ul>
        <p v-else class="px-3 py-6 text-center text-sm text-muted">还没有角色预设</p>
      </aside>

      <section>
        <header class="mb-5 flex items-center gap-2">
          <h2 class="text-sm font-semibold text-highlighted">{{ draft.id === null ? '新建角色预设' : '编辑角色预设' }}</h2>
          <UBadge v-if="dirty" color="warning" variant="subtle" size="sm">未保存</UBadge>
          <UButton v-if="dirty && saved" class="ms-auto" size="xs" color="neutral" variant="ghost" icon="i-lucide-undo-2"
            @click="revertDraft">
            还原
          </UButton>
        </header>

        <form class="space-y-6" @submit.prevent="savePreset">
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="预设名称" required>
              <UInput v-model="draft.name" required placeholder="例如：刻晴 · 激化" class="w-full" />
            </UFormField>
            <UFormField label="偏好套装">
              <USelectMenu v-model="draft.setName" :items="setOptions" :search-input="{ placeholder: '搜索套装名' }"
                class="w-full" />
            </UFormField>
          </div>

          <section aria-labelledby="preset-rule-list">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 id="preset-rule-list" class="text-sm font-medium text-highlighted">权重组</h3>
              <UButton size="xs" variant="soft" icon="i-lucide-plus" @click="addRule">添加权重组</UButton>
            </div>
            <ul class="space-y-2">
              <li v-for="(rule, index) in draft.rules" :key="rule.id">
                <button type="button" :aria-pressed="activeRuleId === rule.id"
                  class="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-3 py-2 text-left transition-colors"
                  :class="activeRuleId === rule.id ? 'bg-primary/5' : 'hover:bg-elevated'"
                  @click="activeRuleId = activeRuleId === rule.id ? null : rule.id">
                  <span class="text-sm font-medium" :class="activeRuleId === rule.id ? 'text-primary' : 'text-highlighted'">
                    {{ index + 1 }}. {{ ruleSummary(rule) }}
                  </span>
                  <span class="text-xs text-muted">{{ weightSummary(rule.weights) }}</span>
                </button>
              </li>
            </ul>
          </section>

          <section v-if="activeRule" aria-labelledby="preset-rule-filters">
            <div class="flex items-center justify-between gap-2">
              <h3 id="preset-rule-filters" class="text-sm font-medium text-highlighted">匹配筛选</h3>
              <UButton v-if="draft.rules.length > 1" size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                @click="removeRule(activeRule)">
                删除权重组
              </UButton>
            </div>
            <div class="mt-3 grid grid-cols-2 gap-3">
              <UFormField label="部位">
                <USelect :items="activeSlotOptions" :model-value="activeRule.slot" class="w-full" placeholder="请选择部位"
                  @update:model-value="slot => activeRule && selectRuleSlot(activeRule, slot)" />
              </UFormField>
              <UFormField v-if="activeMainStatOptions.length > 1" label="主词条">
                <USelect v-model="activeRule.mainStats" :items="activeMainStatOptions" multiple class="w-full"
                  placeholder="请选择主词条" @update:model-value="saveError = undefined" />
              </UFormField>
            </div>

            <div class="mt-4 border-t border-default pt-4">
              <div class="mb-3 flex items-center justify-between gap-2">
                <h3 class="text-sm font-medium text-highlighted">副词条权重</h3>
                <UTooltip text="全部清零">
                  <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eraser" aria-label="全部清零"
                    @click="clearWeights" />
                </UTooltip>
              </div>
              <div class="grid grid-cols-2 gap-x-8 gap-y-3">
                <div v-for="({ shortName }, index) in Substats" :key="shortName"
                  class="grid grid-cols-[3rem_minmax(0,1fr)_6.5rem] items-center gap-3">
                  <span class="text-sm" :class="activeRule.weights[index] ? 'text-highlighted' : 'text-muted'">
                    {{ shortName }}
                  </span>
                  <USlider v-model="activeRule.weights[index]" :min="0" :max="100" :step="1"
                    :aria-label="`${shortName} 权重`" />
                  <UInputNumber v-model="activeRule.weights[index]" :min="0" :max="100" :step="5" size="sm"
                    :aria-label="`${shortName} 权重数值`" />
                </div>
              </div>
            </div>
          </section>

          <p v-if="saveError" role="alert" class="flex items-center gap-1.5 text-sm text-error">
            <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />
            {{ saveError }}
          </p>

          <div class="flex items-center gap-3">
            <UButton type="submit" icon="i-lucide-save" :disabled="!draft.name.trim()">保存</UButton>
            <UModal v-if="draft.id !== null" v-model:open="confirmingDelete" title="删除角色预设"
              description="删除后，该预设会从评分列表中移除。">
              <UButton class="ms-auto" color="error" variant="ghost" icon="i-lucide-trash-2">删除</UButton>
              <template #footer>
                <UButton color="neutral" variant="ghost" @click="confirmingDelete = false">取消</UButton>
                <UButton color="error" @click="deletePreset">确认删除</UButton>
              </template>
            </UModal>
          </div>
        </form>
      </section>
    </div>

    <UModal v-model:open="confirmingDiscard" title="放弃未保存的修改？"
      description="当前预设的修改尚未保存，继续操作会丢失这些修改。">
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="confirmingDiscard = false">取消</UButton>
        <UButton color="error" @click="confirmDiscard">放弃修改</UButton>
      </template>
    </UModal>
  </main>
</template>
