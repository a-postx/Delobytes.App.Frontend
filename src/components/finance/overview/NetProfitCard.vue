<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { HelpCircle } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { BreakdownBar } from '@/components/ui/breakdown-bar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type {
  PnlOverviewNetProfit,
  PnlOverviewPeriodExpenses,
  PnlOverviewTaxes,
} from '@/types/finance'
import { buildNetProfitSummary } from './overviewModel'
import type { NetProfitSummary } from './overviewModel'

interface Props {
  taxes: PnlOverviewTaxes | null
  netProfit: PnlOverviewNetProfit | null
  margin: number | null
  expenses: PnlOverviewPeriodExpenses | null
  revenueAmount: number | null
  currency: string
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

const summary: ComputedRef<NetProfitSummary> = computed<NetProfitSummary>(() =>
  buildNetProfitSummary(
    props.taxes,
    props.netProfit,
    props.margin,
    props.expenses,
    props.revenueAmount,
    props.currency,
  ),
)

const titleClass: ComputedRef<string> = computed<string>(() =>
  summary.value.negative ? 'text-destructive' : 'text-foreground',
)
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Чистая прибыль"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <div class="flex flex-wrap items-center gap-2">
        <Badge
          v-if="summary.profileLabel"
          variant="secondary"
        >
          {{ summary.profileLabel }}
        </Badge>
        <Badge
          v-if="summary.partial"
          variant="warning"
        >
          по части продаж
        </Badge>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                aria-label="Как считается чистая прибыль"
              >
                <HelpCircle class="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent class="max-w-xs">
              Чистая прибыль = операционная прибыль − налоги. Налоги — оценка по налоговому
              профилю, действовавшему на дату продажи: НДС считается внутри выручки, УСН «Доходы» —
              с выручки без НДС. Это не бухгалтерская отчётность и не остаток денег на счетах.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </template>

    <div
      v-if="summary.state === 'unavailable'"
      class="flex flex-col items-start gap-2 rounded-lg border border-dashed border-border px-4 py-4"
    >
      <p class="text-sm font-medium">
        {{ summary.emptyTitle }}
      </p>
      <p class="max-w-prose text-xs text-muted-foreground">
        {{ summary.emptyText }}
      </p>
      <Button
        v-if="summary.showSettingsLink"
        as-child
        size="sm"
      >
        <RouterLink :to="{ path: '/tenant-settings' }">
          Настроить профиль
        </RouterLink>
      </Button>
    </div>

    <div
      v-else
      class="flex flex-col gap-4"
    >
      <div
        class="flex flex-col gap-3 rounded-lg border border-border/80 bg-background/50 p-4"
      >
        <div>
          <span class="text-xs text-muted-foreground">
            Прибыль после всех расходов и налогов
          </span>
          <p :class="['mt-1 text-3xl font-semibold tracking-tight tabular-nums', titleClass]">
            {{ summary.netFormatted }}
          </p>
          <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>
              Рентабельность
              <b class="font-semibold text-foreground">{{ summary.marginPercentFormatted }}</b>
              к выручке
            </span>
            <span v-if="summary.partial">(по части продаж)</span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <span class="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Из чего сложилась прибыль
          </span>

          <div class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5">
            <span class="flex min-w-0 items-center gap-2 text-muted-foreground">
              <span class="size-2 shrink-0 rounded-full bg-success" />
              <span class="flex min-w-0 flex-col">
                <span class="text-sm font-medium text-foreground">Операционная прибыль</span>
                <span class="text-xs text-muted-foreground">
                  маржа {{ summary.marginFormatted }} − периодические расходы {{ summary.opexFormatted }}
                </span>
              </span>
            </span>
            <span class="shrink-0 text-sm font-semibold tabular-nums">
              {{ summary.operatingFormatted }}
            </span>
          </div>

          <div
            v-for="row in summary.taxRows"
            :key="row.key"
            class="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-1.5"
          >
            <span class="flex min-w-0 items-center gap-2 text-muted-foreground">
              <span :class="['size-2 shrink-0 rounded-full', row.dotClass]" />
              <span class="flex min-w-0 flex-col">
                <span class="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  {{ row.name }}
                  <span class="rounded border border-border px-1 text-xs font-normal text-muted-foreground">
                    {{ row.rateLabel }}
                  </span>
                </span>
                <span class="text-xs text-muted-foreground">{{ row.baseNote }}</span>
              </span>
            </span>
            <span class="shrink-0 text-sm font-semibold tabular-nums">
              {{ row.amountFormatted }}
            </span>
          </div>

          <div class="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-1.5 text-sm">
            <span class="text-muted-foreground">Всего налогов</span>
            <span class="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1">
              <span
                v-if="summary.totalShareLabel"
                class="text-xs text-muted-foreground"
              >
                {{ summary.totalShareLabel }}
              </span>
              <b class="font-semibold tabular-nums">{{ summary.totalTaxFormatted }}</b>
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="summary.partial && summary.callout"
        class="rounded-lg border border-warning/25 bg-badge-warning px-3.5 py-2.5 text-xs text-badge-warning-foreground"
      >
        {{ summary.callout }}
      </div>

      <div
        v-if="summary.breakdown"
        class="flex flex-col gap-1.5"
      >
        <BreakdownBar
          :caption="summary.breakdown.caption"
          :segments="summary.breakdown.segments"
          :aria-label="summary.breakdown.ariaLabel"
        />
        <p
          v-if="summary.breakdown.lossLine"
          class="text-xs text-destructive"
        >
          {{ summary.breakdown.lossLine }}
        </p>
      </div>
    </div>
  </DashboardWidget>
</template>
