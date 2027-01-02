<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { formatCompactMoney, formatMoney } from '@/utils/financeFormat'
import type { PnlPeriodsChartPoint } from './pnlPeriodsModel'

interface Props {
  points: PnlPeriodsChartPoint[]
  currency: string
}

type MetricKey = 'revenue' | 'netProfit'

interface ChartLine {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  dashed: boolean
}

interface ChartMarker {
  key: string
  x: number
  y: number
  point: PnlPeriodsChartPoint
  value: number
}

interface ChartPanel {
  key: MetricKey
  label: string
  colorClass: string
  stroke: string
  minLabel: string
  maxLabel: string
  latestText: string
  lines: ChartLine[]
  markers: ChartMarker[]
  zeroY: number
  hasData: boolean
}

interface AxisTick {
  index: number
  label: string
  leftPercent: number
  transform: string
}

const props = defineProps<Props>()

const WIDTH = 800
const HEIGHT = 180
const PADDING_LEFT = 8
const PADDING_RIGHT = 8
const PADDING_TOP = 12
const PADDING_BOTTOM = 8
const PLOT_WIDTH = WIDTH - PADDING_LEFT - PADDING_RIGHT
const PLOT_HEIGHT = HEIGHT - PADDING_TOP - PADDING_BOTTOM

const METRICS: { key: MetricKey; label: string; colorClass: string; stroke: string }[] = [
  { key: 'revenue', label: 'Выручка', colorClass: 'bg-success', stroke: 'hsl(var(--success))' },
  { key: 'netProfit', label: 'Чистая прибыль', colorClass: 'bg-primary', stroke: 'hsl(var(--primary))' },
]

function xOf(index: number): number {
  if (props.points.length <= 1) {
    return PADDING_LEFT + PLOT_WIDTH / 2
  }
  return PADDING_LEFT + (index / (props.points.length - 1)) * PLOT_WIDTH
}

function yOf(value: number, min: number, max: number): number {
  const range: number = max - min === 0 ? 1 : max - min
  return PADDING_TOP + ((max - value) / range) * PLOT_HEIGHT
}

function buildPanel(metric: { key: MetricKey; label: string; colorClass: string; stroke: string }): ChartPanel {
  const values: number[] = []
  for (const point of props.points) {
    const value = point[metric.key]
    if (value !== null) {
      values.push(value)
    }
  }

  if (values.length === 0) {
    return {
      key: metric.key,
      label: metric.label,
      colorClass: metric.colorClass,
      stroke: metric.stroke,
      minLabel: '',
      maxLabel: '',
      latestText: '—',
      lines: [],
      markers: [],
      zeroY: 0,
      hasData: false,
    }
  }

  const min: number = Math.min(0, ...values)
  const max: number = Math.max(0, ...values)
  const lines: ChartLine[] = []
  const markers: ChartMarker[] = []

  props.points.forEach((point, index) => {
    const value = point[metric.key]
    if (value === null) {
      return
    }

    markers.push({
      key: `${metric.key}-${point.fullLabel}`,
      x: xOf(index),
      y: yOf(value, min, max),
      point,
      value,
    })
  })

  for (let index = 1; index < props.points.length; index++) {
    const previous = props.points[index - 1]
    const current = props.points[index]
    const previousValue = previous[metric.key]
    const currentValue = current[metric.key]

    if (previousValue === null || currentValue === null) {
      continue
    }

    lines.push({
      key: `${metric.key}-${previous.fullLabel}-${current.fullLabel}`,
      x1: xOf(index - 1),
      y1: yOf(previousValue, min, max),
      x2: xOf(index),
      y2: yOf(currentValue, min, max),
      dashed: previous.isPartial || current.isPartial,
    })
  }

  const latestValue: number | null = values[values.length - 1] ?? null

  return {
    key: metric.key,
    label: metric.label,
    colorClass: metric.colorClass,
    stroke: metric.stroke,
    minLabel: formatCompactMoney(min),
    maxLabel: formatCompactMoney(max),
    latestText: latestValue === null ? '—' : formatMoney(latestValue, props.currency),
    lines,
    markers,
    zeroY: yOf(0, min, max),
    hasData: true,
  }
}

const panels: ComputedRef<ChartPanel[]> = computed<ChartPanel[]>(() =>
  METRICS.map((metric) => buildPanel(metric)),
)

const hasAnyData: ComputedRef<boolean> = computed<boolean>(() =>
  panels.value.some((panel: ChartPanel) => panel.hasData),
)

const xTicks: ComputedRef<AxisTick[]> = computed<AxisTick[]>(() => {
  const count: number = props.points.length
  if (count === 0) {
    return []
  }

  if (count === 1) {
    return [{ index: 0, label: props.points[0].label, leftPercent: 50, transform: 'translateX(-50%)' }]
  }

  const step: number = Math.max(1, Math.ceil(count / 12))
  const indices: number[] = []

  for (let index = 0; index < count; index += step) {
    indices.push(index)
  }

  if (indices[indices.length - 1] !== count - 1) {
    indices.push(count - 1)
  }

  // Крайние подписи выравниваются по краю шкалы, а не по центру: иначе они выходят за пределы блока.
  return indices.map((index) => ({
    index,
    label: props.points[index].label,
    leftPercent: ((xOf(index) / WIDTH) * 100),
    transform: index === 0
      ? 'translateX(0)'
      : index === count - 1
        ? 'translateX(-100%)'
        : 'translateX(-50%)',
  }))
})

function titleOf(marker: ChartMarker, label: string): string {
  const suffix: string = marker.point.isPartial ? ' · неполный период' : ''
  return `${marker.point.fullLabel} · ${label}: ${formatMoney(marker.value, props.currency)}${suffix}`
}
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-3"
    data-slot="pnl-periods-chart"
  >
    <template v-if="hasAnyData">
      <div
        v-for="panel in panels"
        :key="panel.key"
        class="rounded-lg border border-border/60 p-3"
        data-slot="pnl-periods-chart-panel"
      >
        <div class="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span
              class="inline-block h-0.5 w-4"
              :class="panel.colorClass"
            />
            {{ panel.label }}
          </span>
          <span class="text-xs font-medium tabular-nums text-foreground">
            {{ panel.latestText }}
          </span>
        </div>

        <div
          v-if="panel.hasData"
          class="flex items-stretch gap-2"
        >
          <div class="flex w-14 shrink-0 flex-col justify-between py-1 text-right text-[10px] tabular-nums text-muted-foreground">
            <span>{{ panel.maxLabel }}</span>
            <span>{{ panel.minLabel }}</span>
          </div>
          <div class="relative min-w-0 flex-1">
            <svg
              :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
              class="h-44 w-full"
              role="img"
              :aria-label="`Динамика: ${panel.label}`"
              preserveAspectRatio="none"
            >
              <line
                :x1="PADDING_LEFT"
                :x2="WIDTH - PADDING_RIGHT"
                :y1="panel.zeroY"
                :y2="panel.zeroY"
                stroke="hsl(var(--border))"
                stroke-dasharray="4 4"
                vector-effect="non-scaling-stroke"
              />
              <line
                v-for="line in panel.lines"
                :key="line.key"
                :x1="line.x1"
                :y1="line.y1"
                :x2="line.x2"
                :y2="line.y2"
                fill="none"
                :stroke="panel.stroke"
                stroke-width="2"
                :stroke-dasharray="line.dashed ? '4 4' : undefined"
                vector-effect="non-scaling-stroke"
              />
              <circle
                v-for="marker in panel.markers"
                :key="marker.key"
                :cx="marker.x"
                :cy="marker.y"
                :r="marker.point.isPartial ? 3 : 2.5"
                :fill="marker.point.isPartial ? 'none' : panel.stroke"
                :stroke="panel.stroke"
                stroke-width="1.5"
              >
                <title>{{ titleOf(marker, panel.label) }}</title>
              </circle>
            </svg>
          </div>
        </div>
        <p
          v-else
          class="py-8 text-center text-xs text-muted-foreground"
        >
          Нет данных
        </p>
      </div>

      <div class="relative h-4 overflow-hidden text-[10px] text-muted-foreground">
        <span
          v-for="tick in xTicks"
          :key="tick.index"
          class="absolute whitespace-nowrap"
          :style="{ left: `${tick.leftPercent}%`, transform: tick.transform }"
          data-slot="pnl-periods-chart-tick"
        >
          {{ tick.label }}
        </span>
      </div>
    </template>
    <p
      v-else
      class="py-10 text-center text-sm text-muted-foreground"
    >
      Нет данных для графика
    </p>
  </div>
</template>
