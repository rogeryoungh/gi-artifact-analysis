<script setup lang="ts">
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartOptions, type Plugin } from 'chart.js';
import { POINT_SCALE, scoreDistributionToCurve, type ScoreDistribution } from '../utils/ArtifactScore';
import { useColorMode } from '#imports';

const props = defineProps<{ name: string; score: ScoreDistribution }>();
const emit = defineEmits<{ close: [] }>();
Chart.register(Filler, LinearScale, LineController, LineElement, PointElement, Tooltip);

const stats = computed(() => [
  ['当前', props.score.basePoints * POINT_SCALE], ['P20', props.score.p20],
  ['P50', props.score.p50], ['P90', props.score.p90],
] as const);
const legend = [
  { label: '概率密度', style: 'h-2 rounded-full bg-(--chart-density)', tooltip: '概率密度' },
  { label: '累计概率', style: 'h-0.5 bg-(--chart-cumulative)', tooltip: '达到该分数的概率' },
];
const curve = computed(() => scoreDistributionToCurve(props.score));
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const colorMode = useColorMode();
let chart: Chart<'line', number[]> | undefined;
const markers: Plugin<'line'> = {
  id: 'marker-lines',
  afterDatasetsDraw({ ctx, chartArea, scales }) {
    ctx.save();
    ctx.font = '11px -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 1;
    ctx.strokeStyle = ctx.fillStyle = 'currentColor';
    ctx.setLineDash([3, 3]);
    let lastRight = -Infinity;
    for (let i = 1; i < stats.value.length; i++) {
      const [label, value] = stats.value[i];
      const x = scales.x.getPixelForValue(value);
      if (x < chartArea.left || x > chartArea.right) continue;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      const half = ctx.measureText(label).width / 2;
      if (x - half <= lastRight + 6) continue;
      ctx.globalAlpha = 1;
      ctx.fillText(label, x, chartArea.top - 4);
      lastRight = x + half;
    }
    ctx.restore();
  },
};

watch([canvas, curve, () => colorMode.value], ([element, { labels, density, cumulative }]) => {
  if (!element) return;
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const densityColor = token('--chart-density'), cumulativeColor = token('--chart-cumulative');
  const text = token('--ui-text-muted'), grid = { color: token('--ui-border') };
  const tooltipText = token('--ui-text-inverted'), border = { display: false };
  const span = labels.length - 1; // At most 39 points from five +4 upgrades at weight 100.
  const step = span > 24 ? 5 : span > 12 ? 2 : 1;
  const min = Math.floor(labels[0] / step) * step, max = Math.ceil(labels[span] / step) * step;
  const peak = Math.max(...density), decimals = peak >= 0.1 ? 0 : peak >= 0.01 ? 1 : 2;
  const data: ChartData<'line', number[]> = { labels, datasets: [
    { data: density, yAxisID: 'y1', borderColor: densityColor, fill: 'origin',
      backgroundColor: ({ chart: { ctx, chartArea } }) => {
        if (!chartArea) return 'transparent';
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        gradient.addColorStop(0, densityColor.replace(/\)$/, ' / 0.3)'));
        gradient.addColorStop(1, densityColor.replace(/\)$/, ' / 0)'));
        return gradient;
      } },
    { data: cumulative, yAxisID: 'y', borderColor: cumulativeColor, backgroundColor: cumulativeColor },
  ] };
  const options: ChartOptions<'line'> = {
    maintainAspectRatio: false, animation: false, layout: { padding: { top: 18 } },
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    datasets: { line: { borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.35 } },
    plugins: { tooltip: {
      backgroundColor: token('--ui-bg-inverted'), titleColor: tooltipText, bodyColor: tooltipText,
      padding: 10, cornerRadius: 8,
      callbacks: {
        title: ([item]) => `词条分 ${item.parsed.x}`,
        label: ({ datasetIndex, parsed }) => ` ${legend[datasetIndex].tooltip} ${(parsed.y! * 100).toFixed(1)}%`,
      },
    } },
    scales: {
      x: { type: 'linear', min, max, border: grid, grid: { ...grid, drawTicks: false },
        ticks: { color: text, stepSize: step }, title: { display: true, text: '词条分', color: text } },
      y: { position: 'left', min: 0, max: 1, border, grid,
        ticks: { color: text, stepSize: 0.25, callback: value => `${Number(value) * 100}%` } },
      y1: { position: 'right', min: 0, border, grid: { drawOnChartArea: false },
        ticks: { color: text, callback: value => `${(Number(value) * 100).toFixed(decimals)}%` } },
    },
  };
  if (chart) {
    chart.data = data;
    chart.options = options;
    chart.update();
  } else chart = new Chart(element, { type: 'line', data, options, plugins: [markers] });
}, { flush: 'post' });
onBeforeUnmount(() => chart?.destroy());
</script>

<template>
  <section class="border-t border-default pt-6">
    <header class="mb-5 flex items-center gap-2">
      <h2 class="text-sm font-semibold text-highlighted">{{ name }} · 强化分布</h2>
      <UTooltip class="ms-auto" text="收起图表">
        <UButton color="neutral" variant="ghost" size="xs" icon="i-lucide-x" aria-label="收起图表" @click="emit('close')" />
      </UTooltip>
    </header>
    <dl class="grid grid-cols-4 gap-6">
      <div v-for="[label, value] in stats" :key="label">
        <dt class="text-xs text-muted">{{ label }}</dt>
        <dd class="text-lg font-semibold tabular-nums text-highlighted">{{ value.toFixed(1) }}</dd>
      </div>
    </dl>
    <div class="mt-5 flex items-center gap-4 text-xs text-muted">
      <span v-for="{ label, style } in legend" :key="label" class="flex items-center gap-1.5">
        <span class="w-4" :class="style"></span>{{ label }}
      </span>
    </div>
    <div class="relative mt-2 h-72">
      <canvas ref="canvas" class="text-muted" role="img" aria-label="圣遗物分数的概率密度和累计概率"></canvas>
    </div>
  </section>
</template>
