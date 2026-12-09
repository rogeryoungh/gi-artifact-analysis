<script setup lang="ts">
import { ref } from 'vue';
import { Substats } from '../utils/Artifact';
import { storeCharacterPresets, type CharacterPreset } from '../utils/CharacterPresets';

const presets = defineModel<CharacterPreset[]>({ required: true });
const toast = useToast();
const confirmingDelete = ref(false);
const draft = ref({ id: null as number | null, name: '', weights: emptyWeights() });

function emptyWeights() {
  return new Array<number>(Substats.length).fill(0);
}

function createPreset() {
  draft.value = { id: null, name: '', weights: emptyWeights() };
}

function editPreset({ id, name, weights }: CharacterPreset) {
  draft.value = { id, name, weights: weights.slice() };
}

const firstPreset = presets.value[0];
if (firstPreset) editPreset(firstPreset);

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
  const existingId = draft.value.id;
  const id = existingId ?? presets.value.reduce((max, preset) => Math.max(max, preset.id), 0) + 1;
  const preset = { id, name, weights: draft.value.weights.slice() };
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
          <UFormField label="预设名称" required>
            <UInput v-model="draft.name" required placeholder="例如：刻晴 · 激化" class="w-full max-w-sm" />
          </UFormField>

          <section aria-labelledby="substat-weights">
            <h3 id="substat-weights" class="mb-4 font-medium">副词条权重</h3>
            <div class="grid grid-cols-2 gap-x-8 gap-y-4">
              <div v-for="({ shortName }, index) in Substats" :key="shortName" class="flex items-center gap-3">
                <span class="w-12 shrink-0 text-sm">{{ shortName }}</span>
                <USlider v-model="draft.weights[index]" :aria-label="shortName" class="min-w-0 flex-1" />
                <span class="w-8 text-right text-sm tabular-nums">{{ draft.weights[index] }}</span>
              </div>
            </div>
          </section>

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
