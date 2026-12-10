<script setup lang="ts">
import { computed } from 'vue';
import type { ScoreDistribution } from '../utils/ArtifactScore';

export interface ScoreRow {
  id: string;
  name: string;
  setName: string | null;
  score: ScoreDistribution;
}

const props = defineProps<{
  groups: { title: string; rows: ScoreRow[] }[];
  selectedId: string | null;
  loading: boolean;
  ready: boolean;
  hasPresets: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();

// Every bar shares one scale so rows stay comparable at a glance.
const scaleMax = computed(() => {
  const max = Math.max(0, ...props.groups.flatMap(group => group.rows.map(row => row.score.p90)));
  return Math.ceil(max / 10) * 10 || 10;
});
const hasRows = computed(() => props.groups.some(group => group.rows.length > 0));

function percent(value: number) {
  return `${Math.min(100, Math.max(0, value / scaleMax.value * 100))}%`;
}
</script>

<template>
  <section>
    <h2 class="mb-4 text-sm font-semibold text-highlighted">角色评分</h2>

    <div v-if="!hasPresets" class="flex flex-col items-center gap-3 py-16 text-center">
      <UIcon name="i-lucide-users" class="size-8 text-dimmed" />
      <p class="text-sm text-muted">还没有角色预设</p>
      <UButton to="#presets" variant="soft" size="sm">前往角色预设</UButton>
    </div>

    <div v-else-if="loading" class="space-y-3" role="status" aria-label="正在计算评分">
      <div v-for="index in 5" :key="index" class="h-9 animate-pulse rounded-md bg-elevated"></div>
    </div>

    <div v-else-if="!ready" class="flex flex-col items-center gap-2 py-16 text-center">
      <UIcon name="i-lucide-list-checks" class="size-8 text-dimmed" />
      <p class="text-sm text-muted">等待识别结果</p>
    </div>

    <p v-else-if="!hasRows" class="py-16 text-center text-sm text-muted">没有匹配的预设</p>

    <template v-else>
      <section v-for="group in groups" :key="group.title" v-show="group.rows.length" class="not-last:mb-5">
          <h3 class="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted">
            {{ group.title }}
            <span class="rounded-full bg-elevated px-1.5 py-0.5 text-[11px] font-medium tabular-nums">
              {{ group.rows.length }}
            </span>
          </h3>
          <table class="w-full border-collapse text-sm" :aria-label="group.title">
            <thead class="border-b border-default text-xs text-muted">
              <tr>
                <th scope="col" class="pb-2 text-left font-medium">角色预设</th>
                <th scope="col" class="w-2/5 pb-2 pr-3 font-medium">
                  <span class="sr-only">分数分布</span>
                </th>
                <th scope="col" class="pb-2 pr-3 text-right font-medium" title="第 20 百分位">P20</th>
                <th scope="col" aria-sort="descending" class="pb-2 pr-3 text-right font-semibold text-primary"
                  title="中位分">P50</th>
                <th scope="col" class="pb-2 text-right font-medium" title="第 90 百分位">P90</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="row in group.rows" :key="row.id" class="cursor-pointer transition-colors"
                :class="selectedId === row.id ? 'bg-primary/5' : 'hover:bg-elevated/60'"
                @click="emit('select', row.id)">
                <th scope="row" class="max-w-48 py-2.5 pr-3 text-left font-medium">
                  <button type="button" :aria-pressed="selectedId === row.id"
                    class="flex w-full cursor-pointer items-center gap-2 text-left">
                    <span class="truncate" :class="selectedId === row.id ? 'text-primary' : 'text-highlighted'">
                      {{ row.name }}
                    </span>
                  </button>
                </th>
                <td class="py-2.5 pr-3" aria-hidden="true">
                  <div class="relative h-2 rounded-full bg-elevated">
                    <div class="absolute inset-y-0 rounded-full"
                      :class="selectedId === row.id ? 'bg-primary/40' : 'bg-primary/25'"
                      :style="{ left: percent(row.score.p20), width: percent(row.score.p90 - row.score.p20) }"></div>
                    <div
                      class="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-default"
                      :style="{ left: percent(row.score.p50) }"></div>
                  </div>
                </td>
                <td class="py-2.5 pr-3 text-right tabular-nums text-muted">{{ row.score.p20.toFixed(1) }}</td>
                <td class="py-2.5 pr-3 text-right font-semibold tabular-nums text-highlighted">
                  {{ row.score.p50.toFixed(1) }}
                </td>
                <td class="py-2.5 text-right tabular-nums text-muted">{{ row.score.p90.toFixed(1) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </template>
  </section>
</template>
