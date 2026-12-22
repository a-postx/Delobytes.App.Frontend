<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Info, RefreshCw } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import FinancePeriodToolbar from '@/components/finance/FinancePeriodToolbar.vue'
import FinanceFreshness from '@/components/finance/FinanceFreshness.vue'
import FinanceNoDataState from '@/components/finance/FinanceNoDataState.vue'
import MarginHeroCard from '@/components/finance/margin/MarginHeroCard.vue'
import CoverageCard from '@/components/finance/margin/CoverageCard.vue'
import ChannelMarginTable from '@/components/finance/margin/ChannelMarginTable.vue'
import { FINANCE_MAX_PERIODS, queryValue, useFinanceFilters } from '@/composables/useFinanceFilters'
import { useMarginDashboardData } from '@/composables/useMarginDashboardData'
import { useTenantToday } from '@/composables/useTenantToday'
import { defaultGranularity, granularityPeriodCount } from '@/utils/financePeriod'
import type { FinanceGranularity } from '@/utils/financePeriod'

const route = useRoute()
const router = useRouter()
const { timeZone } = useTenantToday()
const filters = useFinanceFilters()

const { preset, currentRange, rangeLabel, setPreset, setCustomRange } = filters

function isStepAllowed(candidate: FinanceGranularity): boolean {
  return granularityPeriodCount(currentRange.value, candidate) <= FINANCE_MAX_PERIODS
}

const accessibleSteps: ComputedRef<Record<FinanceGranularity, boolean>> = computed(
  () => ({
    Day: granularityPeriodCount(currentRange.value, 'Day') <= FINANCE_MAX_PERIODS,
    Week: granularityPeriodCount(currentRange.value, 'Week') <= FINANCE_MAX_PERIODS,
    Month: granularityPeriodCount(currentRange.value, 'Month') <= FINANCE_MAX_PERIODS,
  }),
)

const stepOverride: ComputedRef<FinanceGranularity | null> = computed<FinanceGranularity | null>(() => {
  const raw: string | null = queryValue(route.query.step)
  return raw === 'Day' || raw === 'Week' || raw === 'Month' ? raw : null
})

const step: ComputedRef<FinanceGranularity> = computed<FinanceGranularity>(() => {
  if (stepOverride.value !== null && isStepAllowed(stepOverride.value)) {
    return stepOverride.value
  }
  return defaultGranularity(currentRange.value)
})

function setStep(next: FinanceGranularity): void {
  if (!isStepAllowed(next)) {
    return
  }
  void router.replace({ query: { ...route.query, step: next } })
}

const {
  marginSummary,
  coverage,
  chart,
  channelRows,
  channelTotalRow,
  channelItems,
  freshnessView,
  activeChannels,
  noFinanceData,
  emptyPeriod,
  loading,
  error,
  retry,
} = useMarginDashboardData(filters, step)
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold">
          Маржа
        </h1>
        <p class="text-sm text-muted-foreground">
          Маржа до налогов, покрытие себестоимостью и каналы продаж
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
        :channel-id="null"
        :channels="channelItems"
        :time-zone="timeZone"
        :show-channel="false"
        @update:preset="setPreset"
        @update:range="setCustomRange"
      />

      <div
        v-if="emptyPeriod"
        class="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-6 py-12 text-center"
      >
        <Info class="size-6 text-muted-foreground" />
        <h2 class="text-base font-semibold">
          За выбранный период операций нет
        </h2>
        <p class="text-sm text-muted-foreground">
          Выберите другой период или обновите данные.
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

      <template v-else>
        <MarginHeroCard
          :margin="marginSummary"
          :chart="chart"
          :step="step"
          :accessible-steps="accessibleSteps"
          :loading="loading"
          :error="error"
          @retry="retry"
          @update:step="setStep"
        />

        <CoverageCard
          :coverage="coverage"
          :loading="loading"
          :error="error"
          @retry="retry"
        />

        <ChannelMarginTable
          :rows="channelRows"
          :total-row="channelTotalRow"
          :period-label="rangeLabel"
          :loading="loading"
          :error="error"
          @retry="retry"
        />
      </template>
    </template>
  </div>
</template>
