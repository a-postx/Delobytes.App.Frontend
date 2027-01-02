import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { resourceErrorMessage, useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { useFinanceFeed } from '@/composables/useFinanceFeed'
import { financePnlApi } from '@/services/api'
import type { ChannelItem } from '@/services/api'
import type {
  GetPnlOverviewParams,
  PnlOverviewResponse,
} from '@/types/finance'
import { buildCoverageView } from '@/components/finance/overview/overviewModel'
import type { CoverageView, FreshnessView } from '@/components/finance/overview/overviewModel'
import { buildPnlStatementView } from '@/components/finance/pnl/pnlStatementModel'
import type { PnlStatementViewModel } from '@/components/finance/pnl/pnlStatementModel'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import type { FinanceRange } from '@/utils/financePeriod'
import { formatRangeLabel } from '@/utils/financeFormat'

/**
 * Data workflow of the P&L statement page: the overview request of the selected period and
 * channel with its comparison range, the channels store for names and colours, the feed freshness
 * for the header, and the statement view model the page renders.
 */
export function usePnlStatementData(
  filters: FinanceFilters,
  comparisonRange: ComputedRef<FinanceRange>,
) {
  const overview: UseAsyncResource<PnlOverviewResponse> = useAsyncResource<PnlOverviewResponse>({
    fetcher: (signal) => {
      const params: GetPnlOverviewParams = {
        channelId: filters.channelId.value ?? undefined,
        from: filters.currentRange.value.from,
        to: filters.currentRange.value.to,
        compareFrom: comparisonRange.value.from,
        compareTo: comparisonRange.value.to,
        completeness: 'all',
      }
      return financePnlApi.getOverview(params, signal)
    },
    fallbackMessage: 'Не удалось загрузить отчёт о прибылях и убытках',
  })

  const feed = useFinanceFeed(() => coverageView.value?.dataThroughLabel ?? '')

  watch(
    [filters.currentRange, comparisonRange, filters.channelId],
    () => {
      void overview.load()
    },
    { immediate: true },
  )

  const overviewData: ComputedRef<PnlOverviewResponse | null> = computed<PnlOverviewResponse | null>(
    () => overview.data.value,
  )

  const currency: ComputedRef<string> = computed<string>(() => overviewData.value?.currency ?? 'RUB')

  const coverageView: ComputedRef<CoverageView | null> = computed<CoverageView | null>(() =>
    buildCoverageView(overviewData.value?.coverage, feed.channelMap.value),
  )

  const freshnessView: ComputedRef<FreshnessView> = feed.freshnessView

  const comparisonRangeLabel: ComputedRef<string> = computed<string>(() =>
    formatRangeLabel(comparisonRange.value.from, comparisonRange.value.to),
  )

  const statementView: ComputedRef<PnlStatementViewModel | null> = computed<PnlStatementViewModel | null>(
    () => buildPnlStatementView(overviewData.value, currency.value, coverageView.value?.badgeHint ?? ''),
  )

  const channelItems: ComputedRef<ChannelItem[]> = feed.channelItems
  const activeChannels: ComputedRef<ChannelItem[]> = feed.activeChannels

  const noFinanceData: ComputedRef<boolean> = computed<boolean>(() => {
    if (feed.freshnessData.value === null || overviewData.value === null) {
      return false
    }
    return feed.freshnessData.value.channels.length === 0 && overviewData.value.totals === null
  })

  const emptyPeriod: ComputedRef<boolean> = computed<boolean>(() => {
    if (noFinanceData.value || overviewData.value === null) {
      return false
    }
    return overviewData.value.totals === null
  })

  const loading: ComputedRef<boolean> = computed<boolean>(() => overview.isInitialLoading.value)

  const error: ComputedRef<string | null> = computed<string | null>(() =>
    resourceErrorMessage(overview),
  )

  function retry(): void {
    void overview.load()
  }

  return {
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
  }
}
