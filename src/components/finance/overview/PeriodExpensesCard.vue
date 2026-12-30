<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowRight, ArrowUp, HelpCircle, Minus } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { PnlOverviewPeriodExpenses } from '@/types/finance'
import { formatMoney, formatSignedPercent } from '@/utils/financeFormat'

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
const categories: ComputedRef<PnlOverviewPeriodExpenses['categories']> = computed(() => props.expenses?.categories ?? [])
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
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Операционная прибыль"
    description="Contribution Margin − периодические расходы"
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
                  Operating Profit = Contribution Margin − периодические расходы (OPEX).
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

    <div class="flex flex-col gap-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex min-w-0 flex-col gap-1">
          <span class="text-xs text-muted-foreground">Operating Profit</span>
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span :class="['text-3xl font-semibold tracking-tight tabular-nums', operatingProfitClass]">
              {{ formatMoney(operatingProfit, props.currency) }}
            </span>
            <span
              v-if="operatingProfitDelta !== null"
              class="inline-flex items-center gap-0.5 text-xs font-medium tabular-nums"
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
              <span class="font-normal text-muted-foreground">к пред. периоду</span>
            </span>
          </div>
        </div>

        <div class="flex flex-col items-end gap-1 text-right text-xs max-sm:items-start max-sm:text-left">
          <div class="flex flex-wrap items-baseline justify-end gap-x-2 max-sm:justify-start">
            <span class="text-muted-foreground">Contribution Margin</span>
            <span class="font-medium tabular-nums text-foreground">
              {{ formatMoney(props.contributionMargin, props.currency) }}
            </span>
          </div>
          <div class="flex flex-wrap items-baseline justify-end gap-x-2 max-sm:justify-start">
            <span class="text-muted-foreground">− Периодические расходы</span>
            <span class="font-medium tabular-nums text-foreground">
              {{ formatMoney(total, props.currency) }}
            </span>
          </div>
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
            <span class="font-normal text-muted-foreground">OPEX к пред. периоду</span>
          </span>
        </div>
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
    </div>
  </DashboardWidget>
</template>
