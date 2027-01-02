<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { Info, RefreshCw } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import FinanceCoverageBanner from '@/components/finance/FinanceCoverageBanner.vue'
import FinanceFreshness from '@/components/finance/FinanceFreshness.vue'
import FinanceNoDataState from '@/components/finance/FinanceNoDataState.vue'
import FinancePeriodToolbar from '@/components/finance/FinancePeriodToolbar.vue'
import PnlComparisonSelect from '@/components/finance/pnl/PnlComparisonSelect.vue'
import PnlStatementCard from '@/components/finance/pnl/PnlStatementCard.vue'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { usePnlComparisonFilter } from '@/composables/usePnlComparisonFilter'
import { usePnlStatementData } from '@/composables/usePnlStatementData'
import { useTenantToday } from '@/composables/useTenantToday'

const { timeZone } = useTenantToday()
const filters = useFinanceFilters()

const {
  preset,
  currentRange,
  channelId,
  rangeLabel,
  setPreset,
  setCustomRange,
  setChannel,
} = filters

const {
  mode: comparisonMode,
  range: comparisonRange,
  label: comparisonLabel,
  previousLabel: previousPeriodLabel,
  yearLabel: yearAgoLabel,
  setMode: setComparisonMode,
  setCustomRange: setComparisonRange,
} = usePnlComparisonFilter(filters)

const {
  channelItems,
  coverageView,
  freshnessView,
  comparisonRangeLabel,
  statementView,
  activeChannels,
  noFinanceData,
  emptyPeriod,
  loading,
  error,
  retry,
} = usePnlStatementData(filters, comparisonRange)

function applyCoveredPeriod(): void {
  const through: string | null | undefined = coverageView.value?.coveredThrough
  if (!through || through < currentRange.value.from) {
    return
  }
  setCustomRange({ from: currentRange.value.from, to: through })
}

const periodsLink: ComputedRef<{ name: string; query: Record<string, string> }> = computed(() => {
  const query: Record<string, string> = {
    period: 'custom',
    from: currentRange.value.from,
    to: currentRange.value.to,
  }

  if (channelId.value !== null) {
    query.channel = channelId.value
  }

  return { name: 'finance-pnl-periods', query }
})
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-xl font-bold">
            ОПиУ
          </h1>
          <RouterLink
            :to="periodsLink"
            class="text-sm font-medium text-primary hover:underline"
            data-slot="pnl-periods-link"
          >
            По периодам
          </RouterLink>
        </div>
        <p class="text-sm text-muted-foreground">
          Отчёт о прибылях и убытках за {{ rangeLabel }} · сравнение с {{ comparisonRangeLabel }}
        </p>
      </div>
      <FinanceFreshness
        v-if="freshnessView.updatedLabel !== ''"
        :freshness="freshnessView"
      />
    </header>

    <template v-if="noFinanceData">
      <FinanceNoDataState :has-active-channels="activeChannels.length > 0" />
    </template>

    <template v-else>
      <FinancePeriodToolbar
        :preset="preset"
        :range="currentRange"
        :range-label="rangeLabel"
        :channel-id="channelId"
        :channels="channelItems"
        :time-zone="timeZone"
        @update:preset="setPreset"
        @update:range="setCustomRange"
        @update:channel="setChannel"
      >
        <template #comparison>
          <PnlComparisonSelect
            :mode="comparisonMode"
            :range="comparisonRange"
            :range-label="comparisonLabel"
            :previous-label="previousPeriodLabel"
            :year-label="yearAgoLabel"
            :time-zone="timeZone"
            @update:mode="setComparisonMode"
            @update:range="setComparisonRange"
          />
        </template>
      </FinancePeriodToolbar>

      <div
        v-if="emptyPeriod"
        class="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-6 py-12 text-center"
      >
        <Info class="size-6 text-muted-foreground" />
        <h2 class="text-base font-semibold">
          За выбранный период операций нет
        </h2>
        <p class="text-sm text-muted-foreground">
          Выберите другой период или канал.
        </p>
        <Button
          size="sm"
          variant="outline"
          class="mt-1"
          @click="retry"
        >
          <RefreshCw class="size-3.5" />
          Обновить
        </Button>
      </div>

      <FinanceCoverageBanner
        v-if="coverageView !== null && !coverageView.isComplete"
        :coverage="coverageView"
        @apply-covered-period="applyCoveredPeriod"
      />

      <PnlStatementCard
        v-else
        :model="statementView"
        :period-label="rangeLabel"
        :previous-label="comparisonRangeLabel"
        :loading="loading"
        :error="error"
        @retry="retry"
      />
    </template>
  </div>
</template>
