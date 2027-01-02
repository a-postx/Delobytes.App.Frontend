import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resourceErrorMessage, useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { useFinanceFeed } from '@/composables/useFinanceFeed'
import { FINANCE_MAX_PERIODS } from '@/composables/useFinanceFilters'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { financePnlApi } from '@/services/api'
import type { ChannelItem } from '@/services/api'
import type {
  GetPnlPeriodsParams,
  PnlPeriodsResponse,
} from '@/types/finance'
import { granularityPeriodCount } from '@/utils/financePeriod'
import { pickQuery, queryValue } from '@/utils/routeQuery'
import type { FreshnessView } from '@/components/finance/overview/overviewModel'
import { buildPnlPeriodsView } from '@/components/finance/pnl/pnlPeriodsModel'
import type { PnlPeriodsDisplay, PnlPeriodsViewModel } from '@/components/finance/pnl/pnlPeriodsModel'

export type PnlPeriodsGranularity = 'Week' | 'Month'

export interface PnlPeriodsAccessibleGranularities {
  Week: boolean
  Month: boolean
}

/**
 * Data workflow of the P&L matrix page. The granularity (`granularity=week|month`) and the units
 * (`display=share`) live in the URL like the period and channel filters, so a shared link restores
 * the same columns and values.
 */
export function usePnlPeriodsData(filters: FinanceFilters) {
  const route = useRoute()
  const router = useRouter()

  const accessibleGranularities: ComputedRef<PnlPeriodsAccessibleGranularities> =
    computed<PnlPeriodsAccessibleGranularities>(() => ({
      Week: granularityPeriodCount(filters.currentRange.value, 'Week') <= FINANCE_MAX_PERIODS,
      Month: granularityPeriodCount(filters.currentRange.value, 'Month') <= FINANCE_MAX_PERIODS,
    }))

  const requestedGranularity: ComputedRef<PnlPeriodsGranularity> =
    computed<PnlPeriodsGranularity>(() =>
      queryValue(route.query.granularity)?.toLowerCase() === 'week' ? 'Week' : 'Month',
    )

  const granularity: ComputedRef<PnlPeriodsGranularity> = computed<PnlPeriodsGranularity>(() => {
    if (requestedGranularity.value === 'Week' && accessibleGranularities.value.Week) {
      return 'Week'
    }
    return 'Month'
  })

  function replaceQuery(patch: { granularity?: PnlPeriodsGranularity; display?: PnlPeriodsDisplay }): void {
    const query: Record<string, string> = pickQuery(route.query)

    if (patch.granularity !== undefined) {
      query.granularity = patch.granularity.toLowerCase()
    }
    if (patch.display !== undefined) {
      if (patch.display === 'share') {
        query.display = 'share'
      } else {
        delete query.display
      }
    }

    void router.replace({ query })
  }

  function setGranularity(next: PnlPeriodsGranularity): void {
    if (!accessibleGranularities.value[next]) {
      return
    }
    replaceQuery({ granularity: next })
  }

  const display: ComputedRef<PnlPeriodsDisplay> = computed<PnlPeriodsDisplay>(() =>
    queryValue(route.query.display) === 'share' ? 'share' : 'amount',
  )

  function setDisplay(next: PnlPeriodsDisplay): void {
    replaceQuery({ display: next })
  }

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

  const feed = useFinanceFeed()

  watch(
    [filters.currentRange, filters.channelId, granularity],
    () => {
      void periods.load()
    },
    { immediate: true },
  )

  const channelItems: ComputedRef<ChannelItem[]> = feed.channelItems
  const activeChannels: ComputedRef<ChannelItem[]> = feed.activeChannels
  const freshnessView: ComputedRef<FreshnessView> = feed.freshnessView

  const periodsView: ComputedRef<PnlPeriodsViewModel | null> = computed<PnlPeriodsViewModel | null>(
    () => buildPnlPeriodsView(periods.data.value),
  )

  const noFinanceData: ComputedRef<boolean> = computed<boolean>(() => {
    if (feed.freshnessData.value === null || periodsView.value === null) {
      return false
    }
    return feed.freshnessData.value.channels.length === 0 && periodsView.value.isEmpty
  })

  const emptyPeriod: ComputedRef<boolean> = computed<boolean>(() => {
    if (noFinanceData.value || periodsView.value === null) {
      return false
    }
    return periodsView.value.isEmpty
  })

  const loading: ComputedRef<boolean> = computed<boolean>(() => periods.isInitialLoading.value)
  const error: ComputedRef<string | null> = computed<string | null>(() =>
    resourceErrorMessage(periods),
  )

  function retry(): void {
    void periods.load()
  }

  return {
    granularity,
    setGranularity,
    accessibleGranularities,
    display,
    setDisplay,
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
