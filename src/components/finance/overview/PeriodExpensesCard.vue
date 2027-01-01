<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowRight, ArrowUp, HelpCircle, Minus } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { BreakdownBar } from '@/components/ui/breakdown-bar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { PnlOverviewPeriodExpenses } from '@/types/finance'
import { formatMoney, formatSignedPercent } from '@/utils/financeFormat'
import { buildOperatingProfitBreakdown } from './overviewModel'
import type { OperatingProfitBreakdown } from './overviewModel'

interface Props {
  expenses: PnlOverviewPeriodExpenses | null
  contributionMargin: number | null
  currency: string
  loading: boolean
  error: string | null
  expensesQuery: Record<string, string>
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

const total: ComputedRef<number> = computed<number>(() => props.expenses?.totalAmount ?? 0)
// A previous-only category comes with a zero current amount for the statement: the current
// expense card lists only categories the period actually spent on.
const categories: ComputedRef<PnlOverviewPeriodExpenses['categories']> = computed(() =>
  (props.expenses?.categories ?? []).filter((category) => category.amount !== 0),
)
const operatingProfit: ComputedRef<number | null> = computed<number | null>(
  () => props.expenses?.operatingProfitAmount ?? null,
)
const expenseDelta: ComputedRef<number | null> = computed<number | null>(
  () => props.expenses?.deltaPercent ?? null,
)
const operatingProfitDelta: ComputedRef<number | null> = computed<number | null>(
  () => props.expenses?.operatingProfitDeltaPercent ?? null,
)

const operatingProfitClass: ComputedRef<string> = computed<string>(() => {
  if (operatingProfit.value === null) {
    return 'text-muted-foreground'
  }
  return operatingProfit.value < 0 ? 'text-destructive' : 'text-foreground'
})

const contributionMarginClass: ComputedRef<string> = computed<string>(() => {
  if (props.contributionMargin === null || props.contributionMargin === 0) {
    return 'text-muted-foreground'
  }
  return props.contributionMargin < 0 ? 'text-destructive' : 'text-success'
})

const expenseTotalClass: ComputedRef<string> = computed<string>(() =>
  total.value === 0 ? 'text-muted-foreground' : 'text-destructive',
)

function deltaToneClass(delta: number | null, higherIsBetter: boolean): string {
  if (delta === null || delta === 0) {
    return 'text-muted-foreground'
  }
  return (delta > 0) === higherIsBetter ? 'text-success' : 'text-destructive'
}

const operatingProfitDeltaToneClass: ComputedRef<string> = computed<string>(() =>
  deltaToneClass(operatingProfitDelta.value, true),
)

const expenseDeltaToneClass: ComputedRef<string> = computed<string>(() =>
  deltaToneClass(expenseDelta.value, false),
)

const hasDynamics: ComputedRef<boolean> = computed<boolean>(
  () => operatingProfitDelta.value !== null || expenseDelta.value !== null,
)

const breakdown: ComputedRef<OperatingProfitBreakdown | null> = computed<OperatingProfitBreakdown | null>(
  () => buildOperatingProfitBreakdown(props.expenses, props.contributionMargin, props.currency),
)
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Операционная прибыль"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <div class="flex items-center gap-3">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                aria-label="Как считается операционная прибыль"
              >
                <HelpCircle class="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent class="max-w-sm">
              <div class="flex flex-col gap-1.5">
                <p>
                  Операционная прибыль (operating income) = Маржинальная прибыль − периодические расходы (OPEX).
                </p>
                <p>
                  Периодические расходы не распределяются по SKU и не входят в маржинальную
                  прибыль по товарам. Сумма в отчёте пропорциональна дням пересечения периода
                  расхода с выбранным периодом.
                </p>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <RouterLink
          :to="{ name: 'finance-expenses', query: props.expensesQuery }"
          class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline hover:underline-offset-4"
        >
          Все расходы
          <ArrowRight class="size-3.5" />
        </RouterLink>
      </div>
    </template>

    <div class="flex flex-col gap-4">
      <div class="grid grid-cols-1 gap-4 rounded-lg border border-border/80 bg-background/50 p-4 sm:grid-cols-12">
        <div class="flex flex-col justify-between border-b border-border/70 pb-3 sm:col-span-5 sm:border-b-0 sm:border-r sm:border-border/70 sm:pb-0 sm:pr-4">
          <span class="text-xs text-muted-foreground">Итог за период</span>
          <p :class="['mt-1 text-3xl font-semibold tracking-tight tabular-nums', operatingProfitClass]">
            {{ formatMoney(operatingProfit, props.currency) }}
          </p>
        </div>

        <div class="flex flex-col justify-center gap-2 text-xs sm:col-span-7 sm:pl-2">
          <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Из чего сложился результат
          </span>
          <div class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5">
            <span class="flex items-center gap-2 text-muted-foreground">
              <span class="size-2 shrink-0 rounded-full bg-success" />
              <span>Маржинальная прибыль</span>
            </span>
            <span :class="['font-semibold tabular-nums', contributionMarginClass]">
              {{ formatMoney(props.contributionMargin, props.currency) }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5">
            <span class="flex items-center gap-2 text-muted-foreground">
              <span class="size-2 shrink-0 rounded-full bg-destructive" />
              <span>Периодические расходы</span>
            </span>
            <span :class="['font-semibold tabular-nums', expenseTotalClass]">
              −{{ formatMoney(total, props.currency) }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="breakdown"
        class="flex flex-col gap-1.5"
      >
        <BreakdownBar
          :caption="breakdown.caption"
          :segments="breakdown.segments"
          :aria-label="breakdown.ariaLabel"
        />
        <p
          v-if="breakdown.lossLine"
          class="text-xs text-destructive"
        >
          {{ breakdown.lossLine }}
        </p>
      </div>

      <div
        v-if="categories.length > 0"
        class="flex flex-col divide-y divide-border/70 rounded-lg border border-border/60"
      >
        <div
          v-for="category in categories"
          :key="category.categoryId"
          class="flex items-center justify-between gap-3 px-3 py-2 text-sm"
        >
          <span class="min-w-0 truncate font-medium">{{ category.name }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            {{ formatMoney(category.amount, props.currency) }}
          </span>
        </div>
      </div>

      <p
        v-else
        class="rounded-lg border border-dashed border-border/70 px-3 py-3 text-sm text-muted-foreground"
      >
        Периодических расходов за период нет
      </p>

      <div
        v-if="hasDynamics"
        class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs"
      >
        <span class="text-muted-foreground">К предыдущему периоду</span>
        <span
          v-if="operatingProfitDelta !== null"
          class="inline-flex items-center gap-0.5 font-medium tabular-nums"
          :class="operatingProfitDeltaToneClass"
        >
          <ArrowUp
            v-if="operatingProfitDelta > 0"
            class="size-3"
          />
          <ArrowDown
            v-else-if="operatingProfitDelta < 0"
            class="size-3"
          />
          <Minus
            v-else
            class="size-3"
          />
          {{ formatSignedPercent(operatingProfitDelta) }}
          <span class="font-normal text-muted-foreground">операционная прибыль</span>
        </span>
        <span
          v-if="expenseDelta !== null"
          class="inline-flex items-center gap-0.5 font-medium tabular-nums"
          :class="expenseDeltaToneClass"
        >
          <ArrowUp
            v-if="expenseDelta > 0"
            class="size-3"
          />
          <ArrowDown
            v-else-if="expenseDelta < 0"
            class="size-3"
          />
          <Minus
            v-else
            class="size-3"
          />
          {{ formatSignedPercent(expenseDelta) }}
          <span class="font-normal text-muted-foreground">периодические расходы</span>
        </span>
      </div>
    </div>
  </DashboardWidget>
</template>
