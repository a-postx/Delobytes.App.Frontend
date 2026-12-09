<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowUp, ChevronRight, HelpCircle, Minus } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import PnlStatement from '@/components/finance/PnlStatement.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { PnlOverviewMargin, PnlSummaryRow } from '@/types/finance'
import {
  buildMarginBreakdowns,
  buildMarginSummary,
  buildWaterfall,
} from './overviewModel'
import type { MarginBreakdowns, MarginSummary, WaterfallModel } from './overviewModel'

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

const valueClass: ComputedRef<string> = computed<string>(() => {
  if (summary.value.state === 'unavailable' || summary.value.margin === null) {
    return 'text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground'
  }
  if (summary.value.margin < 0) {
    return 'text-3xl font-semibold tracking-tight tabular-nums text-destructive'
  }
  return 'text-3xl font-semibold tracking-tight tabular-nums text-foreground'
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

function segmentWidth(share: number): Record<string, string> {
  const clamped = Math.min(100, Math.max(0, share))
  return { width: `${clamped}%` }
}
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
      <div
        class="grid grid-cols-1 gap-4 rounded-lg border border-border/80 bg-background/50 p-4 sm:grid-cols-12"
      >
        <div
          :class="
            cn(
              'flex flex-col justify-between',
              summary.split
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
            <span>
              Маржа:
              <b class="font-semibold text-foreground">{{ summary.contributionPercent }}</b>
            </span>
            <span class="text-border">•</span>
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
            <span
              class="font-semibold tabular-nums"
              :class="salesToneClass"
            >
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
                <TooltipContent>
                  Строки без продажи: удержания и логистика есть, выручки нет
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span
              class="font-semibold tabular-nums"
              :class="noSaleToneClass"
            >
              {{ summary.split.noSaleFormatted }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="summary.callout"
        class="flex flex-col justify-between gap-3 rounded-lg border border-warning/30 bg-badge-warning/60 px-4 py-3 sm:flex-row sm:items-center"
        data-slot="margin-coverage-callout"
      >
        <div class="space-y-0.5 text-xs">
          <p class="font-semibold text-badge-warning-foreground">
            {{ summary.callout.title }}
          </p>
          <p class="text-badge-warning-foreground/85">
            {{ summary.callout.description }}
          </p>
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

      <div
        class="flex flex-col gap-2"
        data-slot="unified-breakdown"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span class="font-medium text-foreground">
            Структура выручки: {{ breakdowns.unified.revenueFormatted }}
          </span>
          <span class="text-muted-foreground">
            Чистая выручка после удержаний:
            <b class="font-medium text-foreground">
              {{ breakdowns.unified.netFormatted }} ({{ breakdowns.unified.netPercentFormatted }})
            </b>
          </span>
        </div>

        <div
          class="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted p-0.5"
          role="img"
          :aria-label="breakdowns.unified.ariaLabel"
        >
          <span
            v-for="segment in breakdowns.unified.segments"
            :key="segment.key ?? segment.label"
            :class="cn('h-full first:rounded-l-full last:rounded-r-full', segment.class)"
            :style="segmentWidth(segment.share)"
            :title="`${segment.label}: ${segment.value}`"
          />
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span
            v-for="segment in breakdowns.unified.segments"
            :key="`legend-${segment.key ?? segment.label}`"
            class="inline-flex items-center gap-1.5"
          >
            <span :class="cn('size-2 shrink-0 rounded-sm', segment.class)" />
            <span>{{ segment.label }}</span>
            <b class="font-medium tabular-nums text-foreground">{{ segment.value }}</b>
          </span>
        </div>
      </div>

      <div class="border-t border-border pt-4">
        <div
          class="mb-1.5 grid grid-cols-[minmax(0,1fr)_100px_7.5rem_3.5rem] items-center gap-3 px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
          aria-hidden="true"
        >
          <span>Статья P&amp;L</span>
          <span />
          <span class="text-right">Сумма</span>
          <span class="text-right">% выр.</span>
        </div>

        <PnlStatement
          :rows="waterfall.rows"
          :aria-label="`Отчёт о прибыли за ${props.rangeLabel}`"
        />
      </div>

      <div class="flex flex-wrap items-start justify-between gap-3 border-t border-border/60 pt-3 text-xs text-muted-foreground">
        <p
          v-if="summary.tax"
          class="flex flex-wrap items-center gap-x-1.5"
        >
          <span>Налог</span>
          <span class="rounded border border-dashed border-border px-1">оценка</span>
          <span class="tabular-nums">−{{ summary.tax.amount }}</span>
          <span>· после налога</span>
          <b class="font-semibold tabular-nums text-foreground">{{ summary.tax.afterTax }}</b>
          <span v-if="summary.tax.partial">(по части продаж)</span>
        </p>
        <p
          v-else-if="summary.margin !== null"
          class="flex flex-wrap items-center gap-1.5"
        >
          Налог не рассчитан: не задан налоговый профиль.
          <RouterLink
            :to="{ path: '/tenant-settings' }"
            class="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Настроить
          </RouterLink>
        </p>
        <span v-else />

        <details class="group">
          <summary class="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>Как считается маржа</span>
            <ChevronRight class="size-3.5 transition-transform group-open:rotate-90" />
          </summary>
          <div class="mt-2 flex max-w-xl flex-col gap-1.5 rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground">
            <p>
              <b class="font-medium text-foreground">Продажи с себестоимостью:</b> чистая выручка минус полная себестоимость проданных единиц.
            </p>
            <p>
              <b class="font-medium text-foreground">Продажи без себестоимости:</b> полностью исключаются из расчёта маржи, чтобы не создавать ложную завышенную прибыль.
            </p>
            <p>
              <b class="font-medium text-foreground">Невыкупы и возвраты:</b> товар не ушёл со склада (себестоимость не списывается), поэтому их результат равен чистой выручке с учётом удержанной логистики и комиссий.
            </p>
          </div>
        </details>
      </div>
    </div>
  </DashboardWidget>
</template>
