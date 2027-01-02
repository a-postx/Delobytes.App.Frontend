import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { resourceErrorMessage, useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { useFinanceFeed } from '@/composables/useFinanceFeed'
import { useTenantToday } from '@/composables/useTenantToday'
import { financeMarginApi } from '@/services/api'
import type { ChannelItem } from '@/services/api'
import type {
  GetMarginDashboardParams,
  MarginDashboardResponse,
} from '@/types/financeMargin'
import type { FinanceGranularity } from '@/utils/financePeriod'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { formatRangeLabel } from '@/utils/financeFormat'
import {
  buildChannelRows,
  buildChannelTotalRow,
  buildChartModel,
  buildCoverageView,
  buildMarginSummary,
} from '@/components/finance/margin/marginDashboardModel'
import type {
  ChannelMarginRow,
  ChannelTotalRow,
  CoverageView,
  MarginChartModel,
  MarginSummaryView,
} from '@/components/finance/margin/marginDashboardModel'

/**
 * Data workflow of the margin dashboard: the single dashboard request of the selected period and
 * dynamics step, the channels store for names and colours, the feed freshness for the header, and
 * the derived view models the page renders.
 */
export function useMarginDashboardData(
  filters: FinanceFilters,
  step: ComputedRef<FinanceGranularity>,
) {
  const { todayIso } = useTenantToday()
  const feed = useFinanceFeed()

  const dashboard: UseAsyncResource<MarginDashboardResponse> =
    useAsyncResource<MarginDashboardResponse>({
      fetcher: (signal) => {
        const params: GetMarginDashboardParams = {
          from: filters.currentRange.value.from,
          to: filters.currentRange.value.to,
          compareFrom: filters.comparisonRange.value.from,
          compareTo: filters.comparisonRange.value.to,
          horizon: step.value,
          asOf: todayIso(),
        }
        return financeMarginApi.getDashboard(params, signal)
      },
      fallbackMessage: 'Не удалось загрузить дашборд маржи',
    })

  watch(
    [filters.currentRange, filters.comparisonRange, step],
    () => {
      void dashboard.load()
    },
    { immediate: true },
  )

  const data: ComputedRef<MarginDashboardResponse | null> = computed<MarginDashboardResponse | null>(
    () => dashboard.data.value,
  )

  const currency: ComputedRef<string> = computed<string>(() => data.value?.currency ?? 'RUB')

  const comparisonLabel: ComputedRef<string> = computed<string>(() =>
    formatRangeLabel(filters.comparisonRange.value.from, filters.comparisonRange.value.to),
  )

  const marginSummary: ComputedRef<MarginSummaryView | null> = computed<MarginSummaryView | null>(
    () =>
      data.value === null
        ? null
        : buildMarginSummary(
            data.value.margin,
            currency.value,
            filters.rangeLabel.value,
            comparisonLabel.value,
          ),
  )

  const coverage: ComputedRef<CoverageView | null> = computed<CoverageView | null>(
    () => (data.value === null ? null : buildCoverageView(data.value.margin, currency.value)),
  )

  const chart: ComputedRef<MarginChartModel | null> = computed<MarginChartModel | null>(
    () =>
      data.value === null
        ? null
        : buildChartModel(data.value.series, feed.channelMap.value, currency.value),
  )

  const channelRows: ComputedRef<ChannelMarginRow[]> = computed<ChannelMarginRow[]>(
    () =>
      data.value === null
        ? []
        : buildChannelRows(
            data.value.channels,
            feed.channelMap.value,
            data.value.series,
            currency.value,
          ),
  )

  const channelTotalRow: ComputedRef<ChannelTotalRow | null> = computed<ChannelTotalRow | null>(
    () =>
      data.value === null
        ? null
        : buildChannelTotalRow(data.value.margin, data.value.series, currency.value),
  )

  const channelItems: ComputedRef<ChannelItem[]> = feed.channelItems
  const activeChannels: ComputedRef<ChannelItem[]> = feed.activeChannels
  const freshnessView = feed.freshnessView

  const noFinanceData: ComputedRef<boolean> = computed<boolean>(() => {
    if (feed.freshnessData.value === null || data.value === null) {
      return false
    }
    return feed.freshnessData.value.channels.length === 0 && !data.value.hasData
  })

  const emptyPeriod: ComputedRef<boolean> = computed<boolean>(() => {
    if (noFinanceData.value || data.value === null) {
      return false
    }
    return !data.value.hasData
  })

  const loading: ComputedRef<boolean> = computed<boolean>(() => dashboard.isInitialLoading.value)

  const error: ComputedRef<string | null> = computed<string | null>(() =>
    resourceErrorMessage(dashboard),
  )

  function retry(): void {
    void dashboard.load()
  }

  return {
    currency,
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
  }
}
