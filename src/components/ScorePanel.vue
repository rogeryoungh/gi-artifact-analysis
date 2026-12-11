<script setup lang="ts">
import { computed } from 'vue';
import type { ScoreDistribution } from '../utils/ArtifactScore';

export interface ScoreRow { id: string; name: string; score: ScoreDistribution }
const props = defineProps<{
  groups: { title: string; rows: ScoreRow[] }[];
  selectedId: string | null;
  loading: boolean;
  ready: boolean;
  hasPresets: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const columns = { p20: '第 20 百分位', p50: '中位分', p90: '第 90 百分位' } as const;
const scaleMax = computed(() => {
  let max = 0;
  for (const { rows } of props.groups) for (const { score } of rows) max = Math.max(max, score.p90);
  return Math.max(10, Math.ceil(max / 10) * 10);
});
const percent = (value: number) => `${value / scaleMax.value * 100}%`;
</script>

<template>
  <section>
    <h2 class="mb-4 text-sm font-semibold text-highlighted">角色评分</h2>
    <div v-if="!hasPresets || (!loading && !ready)" class="flex flex-col items-center py-16 text-center"
      :class="hasPresets ? 'gap-2' : 'gap-3'">
      <UIcon :name="hasPresets ? 'i-lucide-list-checks' : 'i-lucide-users'" class="size-8 text-dimmed" />
      <p class="text-sm text-muted">{{ hasPresets ? '等待识别结果' : '还没有角色预设' }}</p>
      <UButton v-if="!hasPresets" to="#presets" variant="soft" size="sm">前往角色预设</UButton>
    </div>
    <div v-else-if="loading" class="space-y-3" role="status" aria-label="正在计算评分">
      <div v-for="index in 5" :key="index" class="h-9 animate-pulse rounded-md bg-elevated"></div>
    </div>
    <p v-else-if="!groups.some(group => group.rows.length)" class="py-16 text-center text-sm text-muted">没有匹配的预设</p>
    <template v-else>
      <section v-for="{ title, rows } in groups" :key="title" v-show="rows.length" class="not-last:mb-5">
        <h3 class="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted">
          {{ title }}
          <span class="rounded-full bg-elevated px-1.5 py-0.5 text-[11px] font-medium tabular-nums">{{ rows.length }}</span>
        </h3>
        <table class="w-full border-collapse text-sm" :aria-label="title">
          <thead class="border-b border-default text-xs text-muted">
            <tr>
              <th scope="col" class="pb-2 text-left font-medium">角色预设</th>
              <th scope="col" class="w-2/5 pb-2 pr-3 font-medium"><span class="sr-only">分数分布</span></th>
              <th v-for="(description, key) in columns" :key="key" scope="col" :title="description"
                :aria-sort="key === 'p50' ? 'descending' : undefined" class="pb-2 pr-3 text-right last:pr-0"
                :class="key === 'p50' ? 'font-semibold text-primary' : 'font-medium'">{{ key.toUpperCase() }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr v-for="{ id, name, score } in rows" :key="id" class="cursor-pointer transition-colors"
              :class="selectedId === id ? 'bg-primary/5' : 'hover:bg-elevated/60'" @click="emit('select', id)">
              <th scope="row" class="max-w-48 py-2.5 pr-3 text-left font-medium">
                <button type="button" :aria-pressed="selectedId === id" class="block w-full cursor-pointer truncate text-left"
                  :class="selectedId === id ? 'text-primary' : 'text-highlighted'">{{ name }}</button>
              </th>
              <td class="py-2.5 pr-3" aria-hidden="true">
                <div class="relative h-2 rounded-full bg-elevated">
                  <div class="absolute inset-y-0 rounded-full" :class="selectedId === id ? 'bg-primary/40' : 'bg-primary/25'"
                    :style="{ left: percent(score.p20), width: percent(score.p90 - score.p20) }"></div>
                  <div class="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-default"
                    :style="{ left: percent(score.p50) }"></div>
                </div>
              </td>
              <td v-for="(_, key) in columns" :key="key" class="py-2.5 pr-3 text-right tabular-nums last:pr-0"
                :class="key === 'p50' ? 'font-semibold text-highlighted' : 'text-muted'">{{ score[key].toFixed(1) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </section>
</template>
