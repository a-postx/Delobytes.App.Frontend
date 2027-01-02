import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { failureMessage } from '@/composables/useApiFailureCopy'
import { useTenantToday } from '@/composables/useTenantToday'
import { financePnlApi } from '@/services/api'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import { useChannelsStore } from '@/stores/channels'
import type {
  GetPnlOverviewParams,
  PnlFeedFreshnessResponse,
  PnlOverviewResponse,
} from '@/types/finance'
import { buildCoverageView, buildFreshnessView } from '@/components/finance/overview/overviewModel'
import type { CoverageView, FreshnessView } from '@/components/finance/overview/overviewModel'
import { buildPnlStatementView } from '@/components/finance/pnl/pnlStatementModel'
import type { PnlStatementViewModel } from '@/components/finance/pnl/pnlStatementModel'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import type { FinanceRange } from '@/utils/financePeriod'
import { formatRangeLabel } from '@/utils/financeFormat'

function errorOf(resource: UseAsyncResource<unknown>): string | null {
  if (!resource.isLoadingError.value || resource.error.value === null) {
    return null
  }
  return failureMessage(resource.error.value)
}

/**
 * Data workflow of the P&L statement page: the overview request of the selected period and
 * channel with its comparison range, the channels store for names and colours, the feed freshness
 * for the header, and the statement view model the page renders.
 */
export function usePnlStatementData(
  filters: FinanceFilters,
  comparisonRange: ComputedRef<FinanceRange>,
) {
  const { timeZone } = useTenantToday()

  const channels: UseAsyncResource<GetChannelsResponse> = useAsyncResource<GetChannelsResponse>({
    fetcher: () => useChannelsStore().fetchChannels(),
    fallbackMessage: 'Не удалось загрузить каналы продаж',
  })

  const freshness: UseAsyncResource<PnlFeedFreshnessResponse> =
    useAsyncResource<PnlFeedFreshnessResponse>({
      fetcher: (signal) => financePnlApi.getFreshness(signal),
      fallbackMessage: 'Не удалось загрузить свежесть данных',
    })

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

  // Channels and freshness describe the feed, not the period: they load once per page visit.
  void channels.load()
  void freshness.load()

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

  const channelItems: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(
    () => channels.data.value?.items ?? [],
  )

  const channelMap: ComputedRef<Map<string, { name: string; code: string | null }>> = computed(
    () =>
      new Map(
        channelItems.value.map((channel: ChannelItem) => [
          channel.id,
          { name: channel.name, code: channel.code },
        ]),
      ),
  )

  const coverageView: ComputedRef<CoverageView | null> = computed<CoverageView | null>(() =>
    buildCoverageView(overviewData.value?.coverage, channelMap.value),
  )

  const freshnessView: ComputedRef<FreshnessView> = computed<FreshnessView>(() =>
    buildFreshnessView(
      freshness.data.value,
      channelMap.value,
      timeZone.value,
      coverageView.value?.dataThroughLabel ?? '',
    ),
  )

  const comparisonRangeLabel: ComputedRef<string> = computed<string>(() =>
    formatRangeLabel(comparisonRange.value.from, comparisonRange.value.to),
  )

  const statementView: ComputedRef<PnlStatementViewModel | null> = computed<PnlStatementViewModel | null>(
    () => buildPnlStatementView(overviewData.value, currency.value, coverageView.value?.badgeHint ?? ''),
  )

  const activeChannels: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(() =>
    channelItems.value.filter((channel: ChannelItem) => channel.isActive),
  )

  const noFinanceData: ComputedRef<boolean> = computed<boolean>(() => {
    if (freshness.data.value === null || overviewData.value === null) {
      return false
    }
    return freshness.data.value.channels.length === 0 && overviewData.value.totals === null
  })

  const emptyPeriod: ComputedRef<boolean> = computed<boolean>(() => {
    if (noFinanceData.value || overviewData.value === null) {
      return false
    }
    return overviewData.value.totals === null
  })

  const loading: ComputedRef<boolean> = computed<boolean>(() => overview.isInitialLoading.value)

  const error: ComputedRef<string | null> = computed<string | null>(() => errorOf(overview))

  function retry(): void {
    void overview.load()
  }

  return {
    currency,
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
