<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { FillPatternType } from '@unovis/ts'
import { VisAxis, VisPlotline, VisStackedBar, VisTooltip, VisXYContainer } from '@unovis/vue'
import { ChartContainer, ChartCrosshair, componentToString } from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCompactMoney } from '@/utils/financeFormat'
import type { FinanceGranularity } from '@/utils/financePeriod'
import MarginChartTooltip from './MarginChartTooltip.vue'
import type { MarginChartPoint } from './marginDashboardModel'

interface Props {
  points: MarginChartPoint[]
  step: FinanceGranularity
  accessibleSteps: Record<FinanceGranularity, boolean>
  summaryLabel: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'update:step', value: FinanceGranularity): void
}>()

const STEPS: { id: FinanceGranularity; label: string }[] = [
  { id: 'Day', label: 'День' },
  { id: 'Week', label: 'Неделя' },
  { id: 'Month', label: 'Месяц' },
]

const BAR_SUCCESS = 'hsl(var(--success))'
const BAR_LOSS = 'hsl(var(--destructive))'

const chartConfig: ChartConfig = {
  margin: { label: 'Маржа', color: BAR_SUCCESS },
}

const xIndex = (point: MarginChartPoint): number => point.idx
const yMargin = (point: MarginChartPoint): number => point.margin

function barColor(point: MarginChartPoint): string {
  return point.margin < 0 ? BAR_LOSS : BAR_SUCCESS
}

function barPattern(point: MarginChartPoint): FillPatternType | undefined {
  return point.coverageWarning ? FillPatternType.StripesDiagonal : undefined
}

function barStyle(point: MarginChartPoint): { opacity: number } | undefined {
  return point.isPartial ? { opacity: 0.55 } : undefined
}

function stepTitle(step: FinanceGranularity): string | undefined {
  return props.accessibleSteps[step]
    ? undefined
    : 'Слишком много точек — выберите шаг крупнее или период короче'
}

function handleStep(value: unknown): void {
  if (value === 'Month' || value === 'Week' || value === 'Day') {
    if (props.accessibleSteps[value]) {
      emit('update:step', value)
    }
  }
}

const chartContainerRef: Ref<HTMLElement | null> = ref(null)
const { width: chartWidth } = useElementSize(chartContainerRef)

function labelIndices(count: number, max: number): number[] {
  const step: number = Math.max(1, Math.ceil(count / max))
  const indices: number[] = []

  for (let index = 0; index < count; index++) {
    if (index % step === 0 || index === count - 1) {
      indices.push(index)
    }
  }

  if (
    indices.length >= 2
    && indices[indices.length - 1] - indices[indices.length - 2] < Math.max(1, step * 0.75)
  ) {
    indices.splice(indices.length - 2, 1)
  }

  return indices
}

const xTickValues: ComputedRef<number[]> = computed<number[]>(() =>
  labelIndices(props.points.length, chartWidth.value < 430 ? 4 : 6),
)

function xTickFormat(index: number): string {
  return props.points[index]?.shortLabel ?? ''
}

function yTickFormat(value: number): string {
  return formatCompactMoney(value)
}

function tooltipTemplate(point: unknown): string {
  const data: MarginChartPoint = point as MarginChartPoint
  const title: string = data.isPartial ? `${data.fullLabel} · не завершён` : data.fullLabel
  const notes: string[] = []

  if (data.isPartial) {
    notes.push(data.partialNote)
  }

  if (data.coverageWarning) {
    notes.push('Неполное покрытие себестоимости')
  }

  const rows = [
    ...data.channels.map((channel) => ({
      key: channel.channelId,
      label: channel.label,
      value: channel.valueFormatted,
      color: channel.color,
      negative: channel.negative,
    })),
    {
      key: 'marginPercent',
      label: 'Маржинальность',
      value: data.contributionPercentText,
    },
    {
      key: 'coverage',
      label: 'Покрытие',
      value: data.coverageText,
      warning: data.coverageWarning,
    },
  ]

  return componentToString(MarginChartTooltip, {
    title,
    value: data.marginFormatted,
    subtitle: 'Маржа до налогов',
    negative: data.marginNegative,
    rows,
    notes,
  })
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold">
        Динамика
      </h2>
      <ToggleGroup
        type="single"
        :model-value="props.step"
        @update:model-value="handleStep"
      >
        <ToggleGroupItem
          v-for="option in STEPS"
          :key="option.id"
          :value="option.id"
          :disabled="!props.accessibleSteps[option.id]"
          :title="stepTitle(option.id)"
          class="px-2.5 py-1 text-xs"
        >
          {{ option.label }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>

    <div
      ref="chartContainerRef"
      role="group"
      tabindex="0"
      :aria-label="props.summaryLabel"
    >
      <ChartContainer
        :config="chartConfig"
        class="h-[280px] w-full"
      >
        <VisXYContainer
          :data="props.points"
          :height="280"
          :duration="0"
        >
          <VisStackedBar
            :data="props.points"
            :x="xIndex"
            :y="yMargin"
            :color="barColor"
            :pattern="barPattern"
            :bar-style="barStyle"
            :bar-padding="0.28"
            :bar-max-width="34"
            :rounded-corners="3"
          />
          <VisPlotline :value="0" />
          <VisAxis
            type="x"
            :tick-values="xTickValues"
            :tick-format="xTickFormat"
            :tick-line="false"
            :domain-line="false"
            :grid-line="false"
          />
          <VisAxis
            type="y"
            :tick-format="yTickFormat"
            :tick-line="false"
            :domain-line="false"
            grid-line
          />
          <ChartCrosshair
            :data="props.points"
            :x="xIndex"
            :y="yMargin"
            :color="BAR_SUCCESS"
            :template="tooltipTemplate"
          />
          <VisTooltip />
        </VisXYContainer>
      </ChartContainer>

      <div class="sr-only">
        <table>
          <caption>{{ props.summaryLabel }}</caption>
          <thead>
            <tr>
              <th scope="col">
                Период
              </th>
              <th scope="col">
                Маржа до налогов
              </th>
              <th scope="col">
                Покрытие
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="point in props.points"
              :key="point.periodStart"
            >
              <th scope="row">
                {{ point.fullLabel }}{{ point.isPartial ? ' (не завершён)' : '' }}
              </th>
              <td>{{ point.marginFormatted }}</td>
              <td>{{ point.coverageText }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
      aria-hidden="true"
    >
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span
          class="size-2 rounded-sm"
          :style="{ backgroundColor: BAR_SUCCESS }"
        />
        Маржа
      </span>
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
        <i class="inline-block h-2 w-4 rounded-sm border border-dashed border-muted-foreground/60" />
        не завершён
      </span>
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
        <svg
          class="size-2.5"
          viewBox="0 0 14 10"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1 9 L7 1 M5 9 L11 1 M9 9 L14 3"
            stroke="currentColor"
            stroke-width="1.2"
          />
        </svg>
        неполное покрытие
      </span>
    </div>

    <p
      v-if="props.points.length === 0"
      class="py-2 text-center text-sm text-muted-foreground"
    >
      За выбранный период данных для динамики нет
    </p>
  </div>
</template>

