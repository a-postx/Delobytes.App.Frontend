<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowUp, HelpCircle, Minus } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import PnlStatement from '@/components/finance/PnlStatement.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { BreakdownBar } from '@/components/ui/breakdown-bar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { PnlOverviewMargin, PnlSummaryRow } from '@/types/finance'
import { buildMarginBreakdowns, buildMarginSummary, buildWaterfall } from './overviewModel'
import type { MarginBreakdowns, MarginState, MarginSummary, WaterfallModel } from './overviewModel'

interface Props {
  totals: PnlSummaryRow | null
  margin: PnlOverviewMargin | null
  currency: string
  rangeLabel: string
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

const summary: ComputedRef<MarginSummary> = computed<MarginSummary>(() =>
  buildMarginSummary(props.margin, props.currency, props.totals),
)

const breakdowns: ComputedRef<MarginBreakdowns> = computed<MarginBreakdowns>(() =>
  buildMarginBreakdowns(props.totals, props.currency),
)

const waterfall: ComputedRef<WaterfallModel> = computed<WaterfallModel>(() =>
  buildWaterfall(props.totals, props.currency),
)

const state: ComputedRef<MarginState> = computed<MarginState>(() => summary.value.state)

const isLoss: ComputedRef<boolean> = computed<boolean>(
  () => summary.value.margin !== null && summary.value.margin < 0,
)

const hasSplit: ComputedRef<boolean> = computed<boolean>(() => summary.value.split !== null)

const valueClass: ComputedRef<string> = computed<string>(() => {
  if (state.value === 'unavailable') {
    return 'text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground'
  }
  return isLoss.value
    ? 'text-3xl font-semibold tracking-tight tabular-nums text-destructive'
    : 'text-3xl font-semibold tracking-tight tabular-nums text-foreground'
})

const badgeVariant: ComputedRef<'warning' | 'secondary'> = computed<'warning' | 'secondary'>(() =>
  summary.value.badgeVariant === 'warning' ? 'warning' : 'secondary',
)

const salesToneClass: ComputedRef<string> = computed<string>(() => {
  const amount: number | null = summary.value.split?.salesAmount ?? null
  if (amount === null) {
    return 'text-muted-foreground'
  }
  return amount < 0 ? 'text-destructive' : 'text-success'
})

const noSaleToneClass: ComputedRef<string> = computed<string>(() => {
  const amount: number | null = summary.value.split?.noSaleAmount ?? null
  if (amount === null) {
    return 'text-muted-foreground'
  }
  return amount < 0 ? 'text-destructive' : 'text-foreground'
})

const deltaToneClass: ComputedRef<string> = computed<string>(() => {
  if (!summary.value.delta) {
    return 'text-muted-foreground'
  }
  return summary.value.delta.tone === 'positive'
    ? 'text-success'
    : summary.value.delta.tone === 'negative'
      ? 'text-destructive'
      : 'text-muted-foreground'
})

const hasContribution: ComputedRef<boolean> = computed<boolean>(
  () => props.margin?.contributionMarginPercent != null,
)

const stackCaption: ComputedRef<string> = computed<string>(
  () =>
    `Структура выручки ${breakdowns.value.unified.revenueFormatted} · чистая выручка ${breakdowns.value.unified.netFormatted} (${breakdowns.value.unified.netPercentFormatted})`,
)

</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Маржинальная прибыль"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <div class="flex items-center gap-2">
        <TooltipProvider v-if="summary.badgeLabel">
          <Tooltip>
            <TooltipTrigger as-child>
              <Badge :variant="badgeVariant">
                Рассчитано для {{ summary.badgeLabel }}
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              Маржа описана для {{ summary.coverageLabel }}: остальная выручка в неё не входит
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                aria-label="Что не учитывается в маржинальной прибыли"
              >
                <HelpCircle class="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent class="max-w-xs">
              Реклама, хранение, приёмка и штрафы пока не учитываются — фактическая прибыль
              ниже. Выручка товаров без себестоимости не входит в маржу, чтобы не завышать
              результат.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </template>

    <div class="flex flex-col gap-5">
      <div class="grid grid-cols-1 gap-4 rounded-lg border border-border/80 bg-background/50 p-4 sm:grid-cols-12">
        <div
          :class="
            cn(
              'flex flex-col justify-between',
              hasSplit
                ? 'border-b border-border/70 pb-3 sm:col-span-5 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4'
                : 'sm:col-span-12',
            )
          "
        >
          <span class="text-xs text-muted-foreground">Итог по учтённым операциям</span>
          <div class="mt-1 flex flex-wrap items-baseline gap-2">
            <p :class="valueClass">
              {{ summary.marginFormatted }}
            </p>
          </div>

          <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span v-if="hasContribution">
              Маржа:
              <b class="font-semibold text-foreground">{{ summary.contributionPercent }}</b>
            </span>
            <span
              v-if="hasContribution"
              class="text-border"
            >•</span>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <span class="cursor-help border-b border-dashed border-border">
                    ROI:
                    <b class="font-semibold text-foreground">{{ summary.roiPercent }}</b>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  Маржинальная прибыль к себестоимости проданных товаров
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span
              v-if="summary.delta"
              class="inline-flex items-center gap-0.5 font-medium tabular-nums"
              :class="deltaToneClass"
            >
              <ArrowUp
                v-if="summary.delta.direction === 'up'"
                class="size-3"
              />
              <ArrowDown
                v-else-if="summary.delta.direction === 'down'"
                class="size-3"
              />
              <Minus
                v-else
                class="size-3"
              />
              {{ summary.delta.text }}
              <span class="font-normal text-muted-foreground">к пред. периоду</span>
            </span>
          </div>
        </div>

        <div
          v-if="summary.split"
          class="flex flex-col justify-center gap-2 text-xs sm:col-span-7 sm:pl-2"
        >
          <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Из чего сложился результат
          </span>
          <div class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5">
            <span class="flex items-center gap-2 text-muted-foreground">
              <span class="size-2 shrink-0 rounded-full bg-success" />
              <span>По товарам с себестоимостью</span>
            </span>
            <span :class="cn('font-semibold tabular-nums', salesToneClass)">
              {{ summary.split.salesFormatted }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <span class="flex cursor-help items-center gap-2 text-muted-foreground">
                    <span class="size-2 shrink-0 rounded-full bg-destructive" />
                    <span class="border-b border-dashed border-border">Невыкупы и возвраты</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent class="max-w-xs">
                  Строки без продажи: удержания и логистика есть, выручки нет. Себестоимость
                  такого товара не списывается — он не ушёл со склада.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span :class="cn('font-semibold tabular-nums', noSaleToneClass)">
              {{ summary.split.noSaleFormatted }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="state === 'partial' && summary.callout"
        class="flex flex-col justify-between gap-3 rounded-lg border border-warning/25 bg-badge-warning px-3.5 py-2.5 text-xs text-badge-warning-foreground sm:flex-row sm:items-center"
      >
        <div class="space-y-0.5">
          <b class="block font-semibold">{{ summary.callout.title }}</b>
          <p>{{ summary.callout.description }}</p>
        </div>
        <Button
          as-child
          size="sm"
          class="shrink-0"
        >
          <RouterLink :to="{ name: 'finance-products' }">
            Заполнить себестоимость
          </RouterLink>
        </Button>
      </div>

      <BreakdownBar
        :caption="stackCaption"
        :segments="breakdowns.unified.segments"
        :aria-label="breakdowns.unified.ariaLabel"
      />

      <PnlStatement
        :rows="waterfall.rows"
        :aria-label="`Отчёт о прибыли за ${props.rangeLabel}`"
      />

      <div
        v-if="summary.tax"
        class="flex items-center justify-between gap-3 rounded-md bg-muted px-2.5 py-1.5 text-sm"
      >
        <span class="flex flex-wrap items-baseline gap-x-1.5">
          <span class="text-muted-foreground">Налог</span>
          <b class="font-medium tabular-nums">−{{ summary.tax.amount }}</b>
          <span class="text-muted-foreground">· после налога</span>
          <b class="font-semibold tabular-nums">{{ summary.tax.afterTax }}</b>
          <span
            v-if="summary.tax.partial"
            class="text-muted-foreground"
          >(по части продаж)</span>
        </span>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                aria-label="Что означает оценка налога"
              >
                <HelpCircle class="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent class="max-w-xs">
              Оценка по налоговому профилю, действовавшему на дату продажи: ставка с выручки
              без НДС. Это не налоговая декларация.
              <template v-if="summary.tax.partial">
                Учтена только часть продаж: у остальных строк нет себестоимости или профиля
                на дату продажи.
              </template>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      <p
        v-else-if="summary.margin !== null"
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

      <details class="rounded-md border border-border px-3 py-2 text-xs">
        <summary class="cursor-pointer font-medium text-foreground">
          Как считается маржа
        </summary>
        <div class="mt-2 flex flex-col gap-2 text-muted-foreground">
          <p>
            Маржа строки — чистая выручка минус себестоимость. Если себестоимость неизвестна или
            неполна, маржи у строки нет: частичная себестоимость дала бы не осторожную оценку,
            а завышенный результат, поэтому такая выручка в итог не входит.
          </p>
          <p>
            Невыкуп и полный возврат себестоимости не несут — товар не ушёл. Их результат равен их
            чистой выручке, а она отрицательная: удержания и логистика есть, выручки нет.
          </p>
          <p>
            Покрытие — доля выручки с посчитанной маржой. Сравнивать итог с прошлым периодом можно,
            только когда покрыта почти вся выручка.
          </p>
        </div>
      </details>
    </div>
  </DashboardWidget>
</template>
