<script setup lang="ts">
import { computed, ref } from 'vue';
import { Substats } from '../utils/Artifact';
import {
  ArtifactSlotOptions, ArtifactSlots, MainStatNames, mainStatOptions, type MainStatKey,
} from '../utils/ArtifactFields';
import { ArtifactSetNames, type ArtifactSetName } from '../utils/ArtifactSets';
import { buildPresetRules, storeCharacterPresets, type CharacterPreset, type PresetRule } from '../utils/CharacterPresets';

const presets = defineModel<CharacterPreset[]>({ required: true });
const toast = useToast();
const confirmingDelete = ref(false);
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
const draft = ref<{ id: number | null; name: string; setName: ArtifactSetName | typeof unsetSet; rules: RuleDraft[] }>({
  id: null, name: '', setName: unsetSet, rules: [makeRule('general')],
});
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
  activeRuleId.value = rule.id;
  saveError.value = undefined;
}

function editPreset({ id, name, setName, rules }: CharacterPreset) {
  draft.value = { id, name, setName: setName ?? unsetSet, rules: rules.map(rule => makeRule(rule.slot, rule)) };
  activeRuleId.value = rules.length === 1 ? draft.value.rules[0].id : null;
  saveError.value = undefined;
}

const firstPreset = presets.value[0];
if (firstPreset) editPreset(firstPreset);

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

function updatePresets(next: CharacterPreset[]) {
  try {
    storeCharacterPresets(next);
  } catch (error) {
    toast.add({ color: 'error', title: '无法保存角色预设', description: String(error) });
    return false;
  }
  presets.value = next;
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
  const existingId = draft.value.id;
  const id = existingId ?? presets.value.reduce((max, preset) => Math.max(max, preset.id), 0) + 1;
  const setName = draft.value.setName === unsetSet ? null : draft.value.setName;
  const preset: CharacterPreset = { id, name, setName, rules: ruleResult.rules };
  const next = existingId === null
    ? [...presets.value, preset]
    : presets.value.map(item => item.id === existingId ? preset : item);

  if (updatePresets(next)) {
    editPreset(preset);
    toast.add({ color: 'success', title: '角色预设已保存' });
  }
}

function deletePreset() {
  const next = presets.value.filter(item => item.id !== draft.value.id);
  if (updatePresets(next)) {
    confirmingDelete.value = false;
    const first = next[0];
    if (first) editPreset(first);
    else createPreset();
  }
}
</script>

<template>
  <main class="container mx-auto my-10 px-4 lg:px-20">
    <h1 class="mb-6 text-2xl font-semibold">角色预设</h1>

    <div class="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4">
      <UCard>
        <template #header>
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-semibold">预设列表</h2>
            <UButton variant="soft" @click="createPreset">新建预设</UButton>
          </div>
        </template>
        <ul v-if="presets.length" class="space-y-1">
          <li v-for="preset in presets" :key="preset.id">
            <UButton :variant="draft.id === preset.id ? 'soft' : 'ghost'"
              :color="draft.id === preset.id ? 'primary' : 'neutral'"
              :aria-pressed="draft.id === preset.id" class="w-full break-all text-left" @click="editPreset(preset)">
              {{ preset.name }}
            </UButton>
          </li>
        </ul>
        <p v-else class="text-sm text-muted">还没有角色预设。</p>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="font-semibold">{{ draft.id === null ? '新建角色预设' : '编辑角色预设' }}</h2>
        </template>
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
            <div class="mb-3 flex items-center justify-between gap-2">
              <h3 id="preset-rule-list" class="font-medium">权重组</h3>
              <UButton size="sm" variant="soft" @click="addRule">添加权重组</UButton>
            </div>
            <ul class="space-y-2">
              <li v-for="(rule, index) in draft.rules" :key="rule.id">
                <UButton color="neutral" :variant="activeRuleId === rule.id ? 'soft' : 'outline'"
                  :aria-pressed="activeRuleId === rule.id"
                  class="w-full flex-wrap gap-x-4 gap-y-1 text-left"
                  @click="activeRuleId = activeRuleId === rule.id ? null : rule.id">
                  <span class="font-medium">{{ index + 1 }}. {{ ruleSummary(rule) }}</span>
                  <span class="border-s border-default ps-3 text-xs text-muted">{{ weightSummary(rule.weights) }}</span>
                </UButton>
              </li>
            </ul>
          </section>

          <section v-if="activeRule" aria-labelledby="preset-rule-filters" class="space-y-4 rounded-lg border border-default p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 id="preset-rule-filters" class="font-medium">匹配筛选</h3>
              <UButton v-if="draft.rules.length > 1" size="xs" color="error" variant="ghost"
                @click="removeRule(activeRule)">删除权重组</UButton>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <UFormField label="部位">
                <USelect :items="activeSlotOptions" :model-value="activeRule.slot" class="w-full" placeholder="请选择部位"
                  @update:model-value="slot => activeRule && selectRuleSlot(activeRule, slot)" />
              </UFormField>
              <UFormField v-if="activeMainStatOptions.length > 1" label="主词条">
                <USelect v-model="activeRule.mainStats" :items="activeMainStatOptions" multiple
                  class="w-full" placeholder="请选择主词条" @update:model-value="saveError = undefined" />
              </UFormField>
            </div>
            <div class="border-t border-default pt-4">
              <h3 class="mb-4 font-medium">副词条权重</h3>
              <div class="grid grid-cols-2 gap-x-8 gap-y-4">
                <div v-for="({ shortName }, index) in Substats" :key="shortName" class="flex items-center gap-3">
                  <span class="w-12 shrink-0 text-sm">{{ shortName }}</span>
                  <USlider v-model="activeRule.weights[index]" :aria-label="shortName" class="min-w-0 flex-1" />
                  <span class="w-8 text-right text-sm tabular-nums">{{ activeRule.weights[index] }}</span>
                </div>
              </div>
            </div>
          </section>

          <p v-if="saveError" role="alert" class="text-sm text-error">{{ saveError }}</p>
          <div class="flex items-center gap-3">
            <UButton type="submit" :disabled="!draft.name.trim()">保存预设</UButton>
            <UModal v-if="draft.id !== null" v-model:open="confirmingDelete" title="删除角色预设"
              description="删除后，该预设会从评分列表中移除。">
              <UButton color="error" variant="ghost">删除预设</UButton>
              <template #footer>
                <UButton color="neutral" variant="ghost" @click="confirmingDelete = false">取消</UButton>
                <UButton color="error" @click="deletePreset">确认删除</UButton>
              </template>
            </UModal>
          </div>
        </form>
      </UCard>
    </div>
  </main>
</template>
