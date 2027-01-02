<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { formatCompactMoney, formatMoney } from '@/utils/financeFormat'
import type { PnlPeriodsChartPoint } from './pnlPeriodsModel'

interface Props {
  points: PnlPeriodsChartPoint[]
  currency: string
}

const props = defineProps<Props>()

const WIDTH = 800
const HEIGHT = 240
const PADDING_X = 24
const PADDING_TOP = 16
const PADDING_BOTTOM = 28

const values: ComputedRef<number[]> = computed<number[]>(() => {
  const result: number[] = []
  for (const point of props.points) {
    if (point.revenue !== null) {
      result.push(point.revenue)
    }
    if (point.netProfit !== null) {
      result.push(point.netProfit)
    }
  }
  return result
})

const minValue: ComputedRef<number> = computed<number>(() =>
  values.value.length > 0 ? Math.min(0, ...values.value) : 0,
)

const maxValue: ComputedRef<number> = computed<number>(() =>
  values.value.length > 0 ? Math.max(0, ...values.value) : 1,
)

const range: ComputedRef<number> = computed<number>(() => {
  const difference = maxValue.value - minValue.value
  return difference === 0 ? 1 : difference
})

function xOf(index: number): number {
  if (props.points.length <= 1) {
    return WIDTH / 2
  }
  return PADDING_X + (index / (props.points.length - 1)) * (WIDTH - PADDING_X * 2)
}

function yOf(value: number): number {
  const usable = HEIGHT - PADDING_TOP - PADDING_BOTTOM
  return PADDING_TOP + ((maxValue.value - value) / range.value) * usable
}

function polyline(key: 'revenue' | 'netProfit'): string {
  const segments: string[] = []
  props.points.forEach((point, index) => {
    const value = point[key]
    if (value !== null) {
      segments.push(`${xOf(index).toFixed(1)},${yOf(value).toFixed(1)}`)
    }
  })
  return segments.join(' ')
}

function pointsFor(key: 'revenue' | 'netProfit'): { x: number; y: number; point: PnlPeriodsChartPoint; value: number }[] {
  const result: { x: number; y: number; point: PnlPeriodsChartPoint; value: number }[] = []
  props.points.forEach((point, index) => {
    const value = point[key]
    if (value !== null) {
      result.push({ x: xOf(index), y: yOf(value), point, value })
    }
  })
  return result
}

const revenueLine: ComputedRef<string> = computed<string>(() => polyline('revenue'))
const netProfitLine: ComputedRef<string> = computed<string>(() => polyline('netProfit'))
const revenuePoints = computed(() => pointsFor('revenue'))
const netProfitPoints = computed(() => pointsFor('netProfit'))
const zeroY: ComputedRef<number> = computed<number>(() => yOf(0))
const maxLabel: ComputedRef<string> = computed<string>(() => formatCompactMoney(maxValue.value))
const minLabel: ComputedRef<string> = computed<string>(() => formatCompactMoney(minValue.value))
const hasData: ComputedRef<boolean> = computed<boolean>(() => values.value.length > 0)
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-2"
    data-slot="pnl-periods-chart"
  >
    <div class="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
      <span class="inline-flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4 bg-success" />
        Выручка
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="inline-block h-0.5 w-4 bg-primary" />
        Чистая прибыль
      </span>
    </div>

    <div
      v-if="hasData"
      class="relative w-full"
    >
      <svg
        :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
        class="h-56 w-full"
        role="img"
        aria-label="Динамика выручки и чистой прибыли по периодам"
      >
        <line
          :x1="PADDING_X"
          :x2="WIDTH - PADDING_X"
          :y1="zeroY"
          :y2="zeroY"
          stroke="hsl(var(--border))"
          stroke-dasharray="4 4"
          vector-effect="non-scaling-stroke"
        />
        <polyline
          v-if="revenueLine"
          :points="revenueLine"
          fill="none"
          stroke="hsl(var(--success))"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        <polyline
          v-if="netProfitLine"
          :points="netProfitLine"
          fill="none"
          stroke="hsl(var(--primary))"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        <circle
          v-for="item in revenuePoints"
          :key="`revenue-${item.point.label}`"
          :cx="item.x"
          :cy="item.y"
          r="2.5"
          fill="hsl(var(--success))"
        >
          <title>{{ item.point.fullLabel }} · Выручка: {{ formatMoney(item.value, props.currency) }}</title>
        </circle>
        <circle
          v-for="item in netProfitPoints"
          :key="`profit-${item.point.label}`"
          :cx="item.x"
          :cy="item.y"
          r="2.5"
          fill="hsl(var(--primary))"
        >
          <title>{{ item.point.fullLabel }} · Чистая прибыль: {{ formatMoney(item.value, props.currency) }}</title>
        </circle>
        <text
          :x="PADDING_X"
          :y="PADDING_TOP + 10"
          class="fill-muted-foreground text-[10px]"
        >{{ maxLabel }}</text>
        <text
          :x="PADDING_X"
          :y="HEIGHT - PADDING_BOTTOM + 18"
          class="fill-muted-foreground text-[10px]"
        >{{ minLabel }}</text>
      </svg>
      <div class="flex justify-between gap-2 overflow-hidden text-[10px] text-muted-foreground">
        <span
          v-for="(point, index) in props.points"
          :key="`label-${index}`"
          class="min-w-0 flex-1 truncate text-center"
        >
          {{ point.label }}
        </span>
      </div>
    </div>
    <p
      v-else
      class="py-10 text-center text-sm text-muted-foreground"
    >
      Нет данных для графика
    </p>
  </div>
</template>
