import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { useTenantToday } from '@/composables/useTenantToday'
import { financePnlApi } from '@/services/api'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import { useChannelsStore } from '@/stores/channels'
import type { PnlFeedFreshnessResponse } from '@/types/finance'
import { buildFreshnessView } from '@/components/finance/overview/overviewModel'
import type { FreshnessView } from '@/components/finance/overview/overviewModel'

export interface FinanceChannelInfo {
  name: string
  code: string | null
}

export interface FinanceFeed {
  channelItems: ComputedRef<ChannelItem[]>
  channelMap: ComputedRef<Map<string, FinanceChannelInfo>>
  activeChannels: ComputedRef<ChannelItem[]>
  freshnessData: ComputedRef<PnlFeedFreshnessResponse | null>
  freshnessView: ComputedRef<FreshnessView>
}

/**
 * Feed state shared by the finance pages: the channels catalogue and the freshness of the import,
 * which describe the feed rather than the selected period, so they load once per page visit.
 * `dataThroughLabel` lets a page add the coverage label of its own request to the freshness header.
 */
export function useFinanceFeed(dataThroughLabel: () => string = () => ''): FinanceFeed {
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

  void channels.load()
  void freshness.load()

  const channelItems: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(
    () => channels.data.value?.items ?? [],
  )

  const channelMap: ComputedRef<Map<string, FinanceChannelInfo>> = computed<Map<string, FinanceChannelInfo>>(
    () =>
      new Map<string, FinanceChannelInfo>(
        channelItems.value.map((channel: ChannelItem) => [
          channel.id,
          { name: channel.name, code: channel.code },
        ]),
      ),
  )

  const activeChannels: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(() =>
    channelItems.value.filter((channel: ChannelItem) => channel.isActive),
  )

  const freshnessData: ComputedRef<PnlFeedFreshnessResponse | null> =
    computed<PnlFeedFreshnessResponse | null>(() => freshness.data.value)

  const freshnessView: ComputedRef<FreshnessView> = computed<FreshnessView>(() =>
    buildFreshnessView(
      freshness.data.value,
      channelMap.value,
      timeZone.value,
      dataThroughLabel(),
    ),
  )

  return {
    channelItems,
    channelMap,
    activeChannels,
    freshnessData,
    freshnessView,
  }
}
