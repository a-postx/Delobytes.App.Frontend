<script setup lang="ts">
import { ArrowDown, ArrowUp, HelpCircle, Minus } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import ErrorState from '@/components/feedback/ErrorState.vue'
import MarginDynamicsChart from './MarginDynamicsChart.vue'
import type { MarginChartModel, MarginSummaryView } from './marginDashboardModel'
import type { FinanceGranularity } from '@/utils/financePeriod'

interface Props {
  margin: MarginSummaryView | null
  chart: MarginChartModel | null
  step: FinanceGranularity
  accessibleSteps: Record<FinanceGranularity, boolean>
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
  (event: 'update:step', value: FinanceGranularity): void
}>()

function deltaToneClass(tone: 'positive' | 'negative' | 'neutral'): string {
  if (tone === 'positive') {
    return 'text-success'
  }

  if (tone === 'negative') {
    return 'text-destructive'
  }

  return 'text-muted-foreground'
}
</script>

<template>
  <Card class="flex h-full flex-col">
    <CardContent class="flex flex-1 flex-col p-5 sm:p-6">
      <ErrorState
        v-if="props.error"
        variant="compact"
        title="Не удалось загрузить данные"
        :description="props.error"
        retry-label="Повторить"
        @retry="emit('retry')"
      />

      <div
        v-else-if="props.loading"
        class="flex flex-col gap-6"
      >
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(250px,0.75fr)_minmax(0,2fr)]">
          <div class="flex flex-col gap-3">
            <Skeleton class="h-4 w-36" />
            <Skeleton class="h-3 w-28" />
            <Skeleton class="h-9 w-48" />
            <Skeleton class="h-5 w-56" />
            <Skeleton class="h-4 w-64" />
            <Skeleton class="h-6 w-44" />
          </div>
          <Skeleton class="h-[280px] w-full" />
        </div>
      </div>

      <div
        v-else-if="props.margin && props.chart"
        class="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(250px,0.75fr)_1px_minmax(0,2fr)] xl:items-stretch"
      >
        <div class="flex min-w-0 flex-col gap-2">
          <div class="flex items-center gap-1.5">
            <span class="text-sm font-medium text-muted-foreground">Маржа до налогов</span>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                    aria-label="Как считается маржа"
                  >
                    <HelpCircle class="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent class="max-w-sm">
                  <div class="flex flex-col gap-1.5">
                    <p>
                      Чистая выручка минус себестоимость проданных товаров. Периодические расходы
                      (например, хранение) учитываются отдельно и не входят в маржу по строкам.
                    </p>
                    <p>
                      Маржа считается только по строкам с известной себестоимостью.
                    </p>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <p class="text-xs text-muted-foreground">
            {{ props.margin.periodLabel }}
          </p>

          <p
            class="text-3xl font-semibold tracking-tight tabular-nums"
            :class="props.margin.negative ? 'text-destructive' : 'text-foreground'"
          >
            {{ props.margin.amountFormatted }}
          </p>

          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span
              v-if="props.margin.delta"
              class="inline-flex items-center gap-1 font-medium tabular-nums"
              :class="deltaToneClass(props.margin.delta.tone)"
            >
              <ArrowUp
                v-if="props.margin.delta.direction === 'up'"
                class="size-3.5"
              />
              <ArrowDown
                v-else-if="props.margin.delta.direction === 'down'"
                class="size-3.5"
              />
              <Minus
                v-else
                class="size-3.5"
              />
              {{ props.margin.delta.percentText }} · {{ props.margin.delta.amountText }}
            </span>
            <span
              v-else
              class="font-medium text-muted-foreground"
            >—</span>
            <span class="text-xs text-muted-foreground">к пред. периоду</span>
          </div>

          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              Маржинальность
              <b class="font-semibold text-foreground">{{ props.margin.marginPercentText }}</b>
            </span>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <span
                    tabindex="0"
                    class="cursor-help border-b border-dashed border-border"
                  >
                    {{ props.margin.previousText }}
                  </span>
                </TooltipTrigger>
                <TooltipContent>{{ props.margin.previousTooltip }}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <TooltipProvider v-if="props.margin.tax">
            <Tooltip>
              <TooltipTrigger as-child>
                <span
                  tabindex="0"
                  class="inline-flex w-fit max-w-full cursor-help flex-wrap items-center gap-x-1.5 rounded-md bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                >
                  <span>Налог <b class="font-medium tabular-nums text-foreground">{{ props.margin.tax.amountText }}</b></span>
                  <span>· после налога <b class="font-semibold tabular-nums text-foreground">{{ props.margin.tax.afterTaxText }}</b></span>
                  <span v-if="props.margin.tax.partial">(по части продаж)</span>
                </span>
              </TooltipTrigger>
              <TooltipContent class="max-w-xs">
                {{ props.margin.tax.tooltip }}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <p
            v-else-if="props.margin.amount !== null"
            class="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
          >
            Налог не рассчитан: не задан налоговый профиль.
            <RouterLink
              :to="{ path: '/tenant-settings' }"
              class="font-medium text-primary hover:underline hover:underline-offset-4"
            >
              Настроить
            </RouterLink>
          </p>
        </div>

        <div
          class="hidden bg-border xl:block"
          aria-hidden="true"
        />

        <MarginDynamicsChart
          :points="props.chart.points"
          :step="props.step"
          :accessible-steps="props.accessibleSteps"
          :summary-label="props.chart.ariaLabel"
          @update:step="emit('update:step', $event)"
        />
      </div>
    </CardContent>
  </Card>
</template>

