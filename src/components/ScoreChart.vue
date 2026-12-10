<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartOptions, type Plugin, type ScriptableContext,
} from 'chart.js';
import { POINT_SCALE, scoreDistributionToCurve, type ScoreDistribution } from '../utils/ArtifactScore';

interface Point {
  x: number;
  y: number;
}

const props = defineProps<{ name: string; score: ScoreDistribution }>();
const emit = defineEmits<{ close: [] }>();

Chart.register(Filler, LinearScale, LineController, LineElement, PointElement, Tooltip);

const stats = computed(() => [
  { label: '当前', value: props.score.basePoints * POINT_SCALE },
  { label: 'P20', value: props.score.p20 },
  { label: 'P50', value: props.score.p50 },
  { label: 'P90', value: props.score.p90 },
]);

// A maxed-out artifact has a single outcome; pad it so the curve stays visible.
const curve = computed(() => {
  const { labels, density, cumulative } = scoreDistributionToCurve(props.score);
  const min = Number(labels[0]);
  if (density.length > 1) return { min, density, cumulative };
  return {
    min: min - 1,
    density: [0, density[0], 0],
    cumulative: [1, cumulative[0], 0],
  };
});
const xScale = computed(() => {
  const max = curve.value.min + curve.value.density.length - 1;
  const step = [1, 2, 5, 10, 20, 50, 100].find(candidate => (max - curve.value.min) / candidate <= 12) ?? 100;
  return { min: Math.floor(curve.value.min / step) * step, max: Math.ceil(max / step) * step, step };
});
const densityDecimals = computed(() => {
  const max = Math.max(...curve.value.density);
  return max >= 0.1 ? 0 : max >= 0.01 ? 1 : 2;
});

interface Theme {
  density: string;
  cumulative: string;
  text: string;
  grid: string;
  tooltipBg: string;
  tooltipText: string;
}

let theme: Theme;
let markers: { value: number; label: string }[] = [];
let chart: Chart<'line', Point[]> | undefined;
let observer: MutationObserver | undefined;
const canvas = ref<HTMLCanvasElement | null>(null);

function readTheme(): Theme {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    density: token('--chart-density'),
    cumulative: token('--chart-cumulative'),
    text: token('--ui-text-muted'),
    grid: token('--ui-border'),
    tooltipBg: token('--ui-bg-inverted'),
    tooltipText: token('--ui-text-inverted'),
  };
}

function fade(color: string, alpha: number) {
  return color.replace(/\)$/, ` / ${alpha})`);
}

function areaFill({ chart: { ctx, chartArea } }: ScriptableContext<'line'>) {
  if (!chartArea) return 'transparent';
  const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  gradient.addColorStop(0, fade(theme.density, 0.3));
  gradient.addColorStop(1, fade(theme.density, 0));
  return gradient;
}

const markerLines: Plugin<'line'> = {
  id: 'marker-lines',
  afterDatasetsDraw({ ctx, chartArea, scales }) {
    if (!chartArea || !scales.x) return;
    ctx.save();
    ctx.font = '11px -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 1;
    ctx.strokeStyle = theme.text;
    ctx.fillStyle = theme.text;
    ctx.setLineDash([3, 3]);
    let lastRight = -Infinity;
    for (const { value, label } of markers) {
      const x = scales.x.getPixelForValue(value);
      if (x < chartArea.left || x > chartArea.right) continue;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      const half = ctx.measureText(label).width / 2;
      if (x - half > lastRight + 6) {
        ctx.globalAlpha = 1;
        ctx.fillText(label, x, chartArea.top - 4);
        lastRight = x + half;
      }
    }
    ctx.restore();
  },
};

function buildData(): ChartData<'line', Point[]> {
  const { min, density, cumulative } = curve.value;
  const points = (values: number[]) => values.map((y, index) => ({ x: min + index, y }));
  return {
    datasets: [
      {
        label: '概率密度',
        data: points(density),
        yAxisID: 'y1',
        borderColor: theme.density,
        backgroundColor: areaFill,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.35,
        fill: 'origin',
      },
      {
        label: '累计概率',
        data: points(cumulative),
        yAxisID: 'y',
        borderColor: theme.cumulative,
        backgroundColor: theme.cumulative,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.35,
        fill: false,
      },
    ],
  };
}

function buildOptions(): ChartOptions<'line'> {
  const { min, max, step } = xScale.value;
  const decimals = densityDecimals.value;
  markers = [
    { value: props.score.p20, label: 'P20' },
    { value: props.score.p50, label: 'P50' },
    { value: props.score.p90, label: 'P90' },
  ];
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    layout: { padding: { top: 18 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: theme.tooltipBg,
        titleColor: theme.tooltipText,
        bodyColor: theme.tooltipText,
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          title: items => `词条分 ${items[0]?.parsed.x ?? ''}`,
          label: ({ datasetIndex, parsed }) => datasetIndex === 0
            ? ` 概率密度 ${((parsed.y ?? 0) * 100).toFixed(1)}%`
            : ` 达到该分数的概率 ${((parsed.y ?? 0) * 100).toFixed(1)}%`,
        },
      },
    },
    scales: {
      x: {
        type: 'linear',
        min,
        max,
        border: { color: theme.grid },
        grid: { color: theme.grid, drawTicks: false },
        ticks: { color: theme.text, stepSize: step },
        title: { display: true, text: '词条分', color: theme.text },
      },
      y: {
        position: 'left',
        min: 0,
        max: 1,
        border: { display: false },
        grid: { color: theme.grid },
        ticks: { color: theme.text, stepSize: 0.25, callback: value => `${Number(value) * 100}%` },
      },
      y1: {
        position: 'right',
        min: 0,
        border: { display: false },
        grid: { drawOnChartArea: false },
        ticks: { color: theme.text, callback: value => `${(Number(value) * 100).toFixed(decimals)}%` },
      },
    },
  };
}

function refresh() {
  if (!chart) return;
  chart.data = buildData();
  chart.options = buildOptions();
  chart.update();
}

function applyTheme() {
  theme = readTheme();
  refresh();
}

onMounted(() => {
  theme = readTheme();
  chart = new Chart(canvas.value!, { type: 'line', data: buildData(), options: buildOptions(), plugins: [markerLines] });
  observer = new MutationObserver(applyTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
});

onUnmounted(() => {
  observer?.disconnect();
  chart?.destroy();
  chart = undefined;
});

watch(() => props.score, refresh);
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
      <div v-for="stat in stats" :key="stat.label">
        <dt class="text-xs text-muted">{{ stat.label }}</dt>
        <dd class="text-lg font-semibold tabular-nums text-highlighted">{{ stat.value.toFixed(1) }}</dd>
      </div>
    </dl>

    <div class="mt-5 flex items-center gap-4 text-xs text-muted">
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-4 rounded-full bg-(--chart-density)"></span>概率密度
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-0.5 w-4 bg-(--chart-cumulative)"></span>累计概率
      </span>
    </div>

    <div class="relative mt-2 h-72">
      <canvas ref="canvas" role="img" aria-label="圣遗物分数的概率密度和累计概率"></canvas>
    </div>
  </section>
</template>
