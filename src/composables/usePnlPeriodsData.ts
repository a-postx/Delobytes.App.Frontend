import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { failureMessage } from '@/composables/useApiFailureCopy'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { useTenantToday } from '@/composables/useTenantToday'
import { financePnlApi } from '@/services/api'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import { useChannelsStore } from '@/stores/channels'
import type {
  GetPnlPeriodsParams,
  PnlFeedFreshnessResponse,
  PnlPeriodsResponse,
} from '@/types/finance'
import { buildFreshnessView } from '@/components/finance/overview/overviewModel'
import type { FreshnessView } from '@/components/finance/overview/overviewModel'
import { buildPnlPeriodsView } from '@/components/finance/pnl/pnlPeriodsModel'
import type { PnlPeriodsViewModel } from '@/components/finance/pnl/pnlPeriodsModel'
import { queryValue } from '@/utils/routeQuery'

export type PnlPeriodsGranularity = 'Week' | 'Month'

function errorOf(resource: UseAsyncResource<unknown>): string | null {
  if (!resource.isLoadingError.value || resource.error.value === null) {
    return null
  }
  return failureMessage(resource.error.value)
}

/**
 * Data workflow of the P&L matrix page. The granularity lives in the URL (`granularity=week|month`)
 * like the period and channel filters, so a shared link restores the same columns.
 */
export function usePnlPeriodsData(filters: FinanceFilters) {
  const route = useRoute()
  const router = useRouter()
  const { timeZone } = useTenantToday()

  const granularity: ComputedRef<PnlPeriodsGranularity> = computed<PnlPeriodsGranularity>(() =>
    queryValue(route.query.granularity)?.toLowerCase() === 'week' ? 'Week' : 'Month',
  )

  function setGranularity(next: PnlPeriodsGranularity): void {
    const query: Record<string, string> = {}

    for (const [key, value] of Object.entries(route.query)) {
      if (typeof value === 'string' && value.length > 0) {
        query[key] = value
      }
    }

    query.granularity = next.toLowerCase()
    void router.replace({ query })
  }

  const channels: UseAsyncResource<GetChannelsResponse> = useAsyncResource<GetChannelsResponse>({
    fetcher: () => useChannelsStore().fetchChannels(),
    fallbackMessage: 'Не удалось загрузить каналы продаж',
  })

  const freshness: UseAsyncResource<PnlFeedFreshnessResponse> =
    useAsyncResource<PnlFeedFreshnessResponse>({
      fetcher: (signal) => financePnlApi.getFreshness(signal),
      fallbackMessage: 'Не удалось загрузить свежесть данных',
    })

  const periods: UseAsyncResource<PnlPeriodsResponse> = useAsyncResource<PnlPeriodsResponse>({
    fetcher: (signal) => {
      const params: GetPnlPeriodsParams = {
        channelId: filters.channelId.value ?? undefined,
        from: filters.currentRange.value.from,
        to: filters.currentRange.value.to,
        granularity: granularity.value,
      }
      return financePnlApi.getPeriods(params, signal)
    },
    fallbackMessage: 'Не удалось загрузить ОПиУ по периодам',
  })

  void channels.load()
  void freshness.load()

  watch(
    [filters.currentRange, filters.channelId, granularity],
    () => {
      void periods.load()
    },
    { immediate: true },
  )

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

  const freshnessView: ComputedRef<FreshnessView> = computed<FreshnessView>(() =>
    buildFreshnessView(
      freshness.data.value,
      channelMap.value,
      timeZone.value,
      '',
    ),
  )

  const periodsView: ComputedRef<PnlPeriodsViewModel | null> = computed<PnlPeriodsViewModel | null>(
    () => buildPnlPeriodsView(periods.data.value, periods.data.value?.currency ?? 'RUB'),
  )

  const activeChannels: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(() =>
    channelItems.value.filter((channel: ChannelItem) => channel.isActive),
  )

  const noFinanceData: ComputedRef<boolean> = computed<boolean>(() => {
    if (freshness.data.value === null || periods.data.value === null) {
      return false
    }
    return freshness.data.value.channels.length === 0 && (periodsView.value?.isEmpty ?? false)
  })

  const emptyPeriod: ComputedRef<boolean> = computed<boolean>(() => {
    if (noFinanceData.value || periodsView.value === null) {
      return false
    }
    return periodsView.value.isEmpty
  })

  const loading: ComputedRef<boolean> = computed<boolean>(() => periods.isInitialLoading.value)
  const error: ComputedRef<string | null> = computed<string | null>(() => errorOf(periods))

  function retry(): void {
    void periods.load()
  }

  return {
    granularity,
    setGranularity,
    channelItems,
    freshnessView,
    periodsView,
    activeChannels,
    noFinanceData,
    emptyPeriod,
    loading,
    error,
    retry,
  }
}
