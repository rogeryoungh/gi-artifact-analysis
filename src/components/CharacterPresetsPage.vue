<script setup lang="ts">
import { computed, ref, shallowRef, toRaw } from 'vue';
import { Substats } from '../utils/Artifact';
import { ArtifactSlots, MainStatNames, mainStatOptions } from '../utils/ArtifactFields';
import { ArtifactSetNames } from '../utils/ArtifactSets';
import { storePresetChange } from '../utils/CharacterPresetStorage';
import { samePresetConfig, validatePreset, type CharacterPreset, type PresetConfig, type PresetOverrides, type PresetRule } from '../utils/CharacterPresets';

const { presets } = defineProps<{ presets: readonly CharacterPreset[] }>();
const overrides = defineModel<PresetOverrides>({ required: true });
const toast = useToast();
const unsetSet = '不设套装';
const setOptions = [unsetSet as typeof unsetSet, ...ArtifactSetNames];
const clearWeights = '全部清零';
const slotLabels = {
  general: '通用（不限部位）', flowerFeather: '花羽',
  sands: ArtifactSlots.sands.label, goblet: ArtifactSlots.goblet.label, circlet: ArtifactSlots.circlet.label,
};
const slotOptions = (Object.keys(slotLabels) as PresetRule['slot'][]).map(value => ({ label: slotLabels[value], value }));
const empty: PresetConfig & { id: null } = {
  id: null, name: '', setName: null, rules: [{ slot: 'general', mainStats: [], weights: Substats.map(() => 0) }],
};
const ruleDraft = (source?: PresetRule) => ({
  slot: source?.slot, mainStats: source?.mainStats.slice() ?? [], weights: (source ?? empty.rules[0]).weights.slice(),
});
const presetDraft = (preset: CharacterPreset | typeof empty = empty) => ({ ...preset, rules: preset.rules.map(ruleDraft) });
const draft = ref(presetDraft(presets[0]));
const saved = computed(() => presets.find(({ id }) => id === draft.value.id));
const dirty = computed(() => !samePresetConfig(draft.value, saved.value ?? empty));
const active = ref(draft.value.rules.length === 1 ? 0 : -1);
const rule = computed(() => draft.value.rules[active.value]);
const error = ref<string>();
const confirmation = shallowRef<(() => void) | 'delete'>();
const deleting = computed(() => confirmation.value === 'delete');
const statsFor = (slot?: PresetRule['slot']) => mainStatOptions(slot === 'general' || slot === 'flowerFeather' ? undefined : slot);
const statOptions = computed(() => statsFor(rule.value?.slot));

function edit(preset?: CharacterPreset) {
  draft.value = presetDraft(preset);
  active.value = draft.value.rules.length === 1 ? 0 : -1;
  error.value = undefined;
}
function confirm() {
  const action = confirmation.value;
  if (action === 'delete' && persist(null) === false) return;
  confirmation.value = undefined;
  if (typeof action === 'function') action();
}
function guard(action: () => void) {
  if (dirty.value) confirmation.value = action;
  else action();
}
defineExpose({ guard });
function changeRules(add: boolean) {
  if (add) active.value = draft.value.rules.push(ruleDraft()) - 1;
  else { draft.value.rules.splice(active.value, 1); active.value = 0; }
  error.value = undefined;
}
function selectSlot(slot: PresetRule['slot']) {
  const current = rule.value!;
  current.slot = slot;
  const stats = statsFor(slot);
  current.mainStats = current.mainStats.filter(stat => stats.some(({ value }) => value === stat));
  error.value = undefined;
}
function ruleSummary({ slot, mainStats }: ReturnType<typeof ruleDraft>) {
  const label = slot ? slotLabels[slot] : '待选部位';
  return statsFor(slot).length ? `${label} · ${mainStats.map(stat => MainStatNames[stat]).join(' / ') || '待选主词条'}` : label;
}
function weightSummary(weights: number[]) {
  let summary = '';
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] !== 0) summary += `${summary ? ' · ' : ''}${Substats[i].shortName} ${weights[i]}`;
  }
  return summary || '无非零权重';
}
function persist(config: PresetConfig | null) {
  const id = draft.value.id ?? `user:${crypto.randomUUID()}`;
  try { overrides.value = storePresetChange(overrides.value, id, config); }
  catch (cause) {
    toast.add({ color: 'error', title: '无法保存角色预设', description: String(cause) });
    return false;
  }
  edit(config ? { id, ...config } : presets.find(preset => preset.id !== id));
  if (config) toast.add({ color: 'success', title: '角色预设已保存' });
}
function save() {
  const config = validatePreset(toRaw(draft.value));
  if (typeof config === 'string') error.value = config;
  else persist(config);
}
</script>

<template>
  <main class="mx-auto w-full max-w-7xl px-6 py-8 lg:px-8">
    <h1 class="mb-6 text-2xl font-semibold tracking-tight text-highlighted">角色预设</h1>
    <div class="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-10">
      <aside class="sticky top-20 grid max-h-[calc(100dvh-10rem)] grid-cols-[1fr_auto] grid-rows-[auto_minmax(0,1fr)] items-center gap-2">
        <h2 class="text-sm font-semibold text-highlighted">预设列表</h2>
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-plus" @click="guard(() => edit())">新建</UButton>
        <ul v-if="presets.length" class="col-span-2 space-y-0.5 self-stretch overflow-y-auto overscroll-y-contain">
          <li v-for="preset in presets" :key="preset.id">
            <button type="button" :aria-pressed="draft.id === preset.id" @click="guard(() => edit(preset))"
              class="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-3 py-2 text-left transition-colors aria-[pressed=false]:hover:bg-elevated aria-pressed:bg-primary/10">
              <span class="truncate text-sm font-medium" :class="draft.id === preset.id ? 'text-primary' : 'text-highlighted'">{{ preset.name }}</span>
              <span class="truncate text-xs" :class="draft.id === preset.id ? 'text-primary/80' : 'text-dimmed'">
                {{ preset.setName ?? '不限套装' }} · {{ preset.rules.length }} 个权重组
              </span>
            </button>
          </li>
        </ul>
        <p v-else class="col-span-2 px-3 py-6 text-center text-sm text-muted">还没有角色预设</p>
      </aside>
      <section>
        <header class="mb-5 flex items-center gap-2">
          <h2 class="text-sm font-semibold text-highlighted">{{ draft.id === null ? '新建角色预设' : '编辑角色预设' }}</h2>
          <UBadge v-if="dirty" color="warning" variant="subtle" size="sm">未保存</UBadge>
          <UButton v-if="dirty && saved" class="ms-auto" size="xs" color="neutral" variant="ghost" icon="i-lucide-undo-2" @click="edit(saved)">还原</UButton>
        </header>
        <form class="space-y-6" @submit.prevent="save">
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="预设名称" required><UInput v-model="draft.name" required placeholder="例如：刻晴 · 激化" class="w-full" /></UFormField>
            <UFormField label="偏好套装">
              <USelectMenu :model-value="draft.setName ?? unsetSet" :items="setOptions" class="w-full" :search-input="{ placeholder: '搜索套装名' }"
                @update:model-value="draft.setName = $event === unsetSet ? null : $event" />
            </UFormField>
          </div>
          <section aria-labelledby="preset-rule-list" class="grid grid-cols-[1fr_auto] items-center gap-2">
            <h3 id="preset-rule-list" class="text-sm font-medium text-highlighted">权重组</h3>
            <UButton size="xs" variant="soft" icon="i-lucide-plus" @click="changeRules(true)">添加权重组</UButton>
            <ul class="col-span-2 space-y-2">
              <li v-for="(item, i) in draft.rules" :key="i">
                <button type="button" :aria-pressed="active === i" @click="active = active === i ? -1 : i"
                  class="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-3 py-2 text-left transition-colors aria-[pressed=false]:hover:bg-elevated aria-pressed:bg-primary/5">
                  <span class="text-sm font-medium" :class="active === i ? 'text-primary' : 'text-highlighted'">{{ i + 1 }}. {{ ruleSummary(item) }}</span>
                  <span class="text-xs text-muted">{{ weightSummary(item.weights) }}</span>
                </button>
              </li>
            </ul>
          </section>
          <section v-if="rule" aria-labelledby="preset-rule-filters" class="grid grid-cols-[1fr_auto] items-center gap-x-2">
            <h3 id="preset-rule-filters" class="text-sm font-medium text-highlighted">匹配筛选</h3>
            <UButton v-if="draft.rules.length > 1" size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" @click="changeRules(false)">删除权重组</UButton>
            <div class="col-span-2 mt-3 grid grid-cols-2 gap-3">
              <UFormField label="部位"><USelect :items="slotOptions" :model-value="rule.slot" class="w-full" placeholder="请选择部位" @update:model-value="selectSlot" /></UFormField>
              <UFormField v-if="statOptions.length" label="主词条">
                <USelect v-model="rule.mainStats" :items="statOptions" multiple class="w-full" placeholder="请选择主词条" @update:model-value="error = undefined" />
              </UFormField>
            </div>
            <div class="col-span-2 mt-4 grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3 border-t border-default pt-4">
              <h3 class="text-sm font-medium text-highlighted">副词条权重</h3>
              <UTooltip :text="clearWeights"><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eraser" :aria-label="clearWeights" @click="rule?.weights.fill(0)" /></UTooltip>
              <div class="col-span-2 grid grid-cols-2 gap-x-8 gap-y-3">
                <div v-for="({ shortName }, i) in Substats" :key="shortName" class="grid grid-cols-[3rem_minmax(0,1fr)_6.5rem] items-center gap-3">
                  <span class="text-sm" :class="rule.weights[i] ? 'text-highlighted' : 'text-muted'">{{ shortName }}</span>
                  <USlider v-model="rule.weights[i]" :min="0" :max="100" :step="1" :aria-label="`${shortName} 权重`" />
                  <UInputNumber :model-value="rule.weights[i]" :min="0" :max="100" :step="5" size="sm" :aria-label="`${shortName} 权重数值`"
                    @update:model-value="rule && (rule.weights[i] = $event ?? 0)" />
                </div>
              </div>
            </div>
          </section>
          <p v-if="error" role="alert" class="flex items-center gap-1.5 text-sm text-error"><UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />{{ error }}</p>
          <div class="flex items-center gap-3">
            <UButton type="submit" icon="i-lucide-save" :disabled="!draft.name.trim()">保存</UButton>
            <UButton v-if="draft.id !== null" class="ms-auto" color="error" variant="ghost" icon="i-lucide-trash-2"
              @click="confirmation = 'delete'">删除</UButton>
          </div>
        </form>
      </section>
    </div>
    <UModal :open="!!confirmation" :title="deleting ? '删除角色预设' : '放弃未保存的修改？'"
      :description="deleting ? '删除后，该预设会从评分列表中移除。' : '当前预设的修改尚未保存，继续操作会丢失这些修改。'"
      @update:open="!$event && (confirmation = undefined)">
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="confirmation = undefined">取消</UButton>
        <UButton color="error" @click="confirm">{{ deleting ? '确认删除' : '放弃修改' }}</UButton>
      </template>
    </UModal>
  </main>
</template>
