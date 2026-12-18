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
import { queryValue, useFinanceFilters } from '@/composables/useFinanceFilters'
import { useMarginDashboardData } from '@/composables/useMarginDashboardData'
import { useTenantToday } from '@/composables/useTenantToday'
import type { MarginHorizon } from '@/types/financeMargin'

const route = useRoute()
const router = useRouter()
const { timeZone } = useTenantToday()
const filters = useFinanceFilters()

const { preset, currentRange, rangeLabel, setPreset, setCustomRange } = filters

const horizon: ComputedRef<MarginHorizon> = computed<MarginHorizon>(() => {
  const raw: string | null = queryValue(route.query.horizon)
  return raw === 'Week' || raw === 'Day' ? raw : 'Month'
})

function setHorizon(next: MarginHorizon): void {
  void router.replace({ query: { ...route.query, horizon: next } })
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
} = useMarginDashboardData(filters, horizon)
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
          :horizon="horizon"
          :loading="loading"
          :error="error"
          @retry="retry"
          @update:horizon="setHorizon"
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
