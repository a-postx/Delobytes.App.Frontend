import { computed, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { resourceErrorMessage, useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import { useFinanceFeed } from '@/composables/useFinanceFeed'
import { financePnlApi } from '@/services/api'
import type { ChannelItem } from '@/services/api'
import type {
  GetPnlOverviewSnapshotParams,
  PnlOverviewMargin,
  PnlOverviewNetProfit,
  PnlOverviewPeriodExpenses,
  PnlOverviewResponse,
  PnlOverviewTaxes,
  PnlOverviewSnapshotResponse,
  PnlProductRankingResponse,
  PnlSummaryResponse,
  PnlSummaryRow,
} from '@/types/finance'
import {
  buildCoverageView,
  buildDynamicsSeries,
  buildDynamicsTable,
  buildSkuRankings,
  mapAttentionItems,
  mapChannelRows,
  mapKpis,
  provisionalShare,
} from '@/components/finance/overview/overviewModel'
import type {
  AttentionItem,
  ChannelRow,
  CoverageView,
  DynamicsPoint,
  DynamicsTableRow,
  FreshnessView,
  SkuRankings,
} from '@/components/finance/overview/overviewModel'
import type { StatsStripItem } from '@/components/ui/stats-strip'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import type { FinanceGranularity } from '@/utils/financePeriod'

/** Overview filters plus the step of its dynamics chart, which no other finance page owns. */
export interface FinanceOverviewFilters extends FinanceFilters {
  step: ComputedRef<FinanceGranularity>
}

export type FinanceBlock = 'totals' | 'series' | 'channels' | 'attention' | 'rankings'

/**
 * Metrics of the overview for the selected filters: the request resource, its loading and failure
 * state, the derived view models and the retry actions. The whole page is one snapshot request, so
 * its blocks describe the same period and the period is read once.
 */
export function useFinanceOverviewData(filters: FinanceOverviewFilters) {
  const snapshot: UseAsyncResource<PnlOverviewSnapshotResponse> =
    useAsyncResource<PnlOverviewSnapshotResponse>({
      fetcher: (signal) => {
        const params: GetPnlOverviewSnapshotParams = {
          channelId: filters.channelId.value ?? undefined,
          from: filters.currentRange.value.from,
          to: filters.currentRange.value.to,
          compareFrom: filters.comparisonRange.value.from,
          compareTo: filters.comparisonRange.value.to,
          granularity: filters.step.value,
          completeness: 'all',
          take: 5,
          coverage: 'complete',
        }
        return financePnlApi.getOverviewSnapshot(params, signal)
      },
      fallbackMessage: 'Не удалось загрузить обзор финансов',
    })

  const overviewData: ComputedRef<PnlOverviewResponse | null> = computed<PnlOverviewResponse | null>(
    () => snapshot.data.value?.overview ?? null,
  )

  const feed = useFinanceFeed(() => coverageView.value?.dataThroughLabel ?? '')

  function loadPeriod(): void {
    void snapshot.load()
  }

  watch(
    [filters.currentRange, filters.channelId, filters.step],
    () => {
      loadPeriod()
    },
    { immediate: true },
  )

  const seriesData: ComputedRef<PnlSummaryResponse | null> = computed<PnlSummaryResponse | null>(
    () => snapshot.data.value?.series ?? null,
  )

  const rankTopData: ComputedRef<PnlProductRankingResponse | null> = computed<PnlProductRankingResponse | null>(
    () => snapshot.data.value?.rankingTop ?? null,
  )

  const rankBottomData: ComputedRef<PnlProductRankingResponse | null> = computed<PnlProductRankingResponse | null>(
    () => snapshot.data.value?.rankingBottom ?? null,
  )

  const currency: ComputedRef<string> = computed<string>(
    () => overviewData.value?.currency ?? 'RUB',
  )

  const totalsRow: ComputedRef<PnlSummaryRow | null> = computed<PnlSummaryRow | null>(
    () => overviewData.value?.totals ?? null,
  )

  const marginView: ComputedRef<PnlOverviewMargin | null> = computed<PnlOverviewMargin | null>(
    () => overviewData.value?.margin ?? null,
  )

  const taxesView: ComputedRef<PnlOverviewTaxes | null> = computed<PnlOverviewTaxes | null>(
    () => overviewData.value?.taxes ?? null,
  )

  const netProfitView: ComputedRef<PnlOverviewNetProfit | null> = computed<PnlOverviewNetProfit | null>(
    () => overviewData.value?.netProfit ?? null,
  )

  const periodExpenses: ComputedRef<PnlOverviewPeriodExpenses | null> = computed<PnlOverviewPeriodExpenses | null>(
    () => overviewData.value?.periodExpenses ?? null,
  )

  const contributionMargin: ComputedRef<number | null> = computed<number | null>(
    () => marginView.value?.amount ?? null,
  )

  const coverageView: ComputedRef<CoverageView | null> = computed<CoverageView | null>(() =>
    buildCoverageView(overviewData.value?.coverage, feed.channelMap.value),
  )

  const freshnessView: ComputedRef<FreshnessView> = feed.freshnessView

  const provisional: ComputedRef<number | null> = computed<number | null>(() =>
    provisionalShare(totalsRow.value),
  )

  const kpis: ComputedRef<StatsStripItem[]> = computed<StatsStripItem[]>(() =>
    mapKpis(overviewData.value, currency.value, coverageView.value?.badgeHint ?? ''),
  )

  const channelRows: ComputedRef<ChannelRow[]> = computed<ChannelRow[]>(() =>
    mapChannelRows(overviewData.value?.channels ?? [], feed.channelMap.value, currency.value),
  )

  const attentionItems: ComputedRef<AttentionItem[]> = computed<AttentionItem[]>(() =>
    mapAttentionItems(
      overviewData.value?.attention ?? [],
      overviewData.value?.excludedCurrencies ?? [],
      currency.value,
    ),
  )

  const overdueLines: ComputedRef<number> = computed<number>(
    () => totalsRow.value?.overdueLines ?? 0,
  )

  const productCount: ComputedRef<number | null> = computed<number | null>(() => {
    const data: PnlOverviewResponse | null = overviewData.value
    return data === null ? null : data.productCount
  })

  const rankings: ComputedRef<SkuRankings> = computed<SkuRankings>(() =>
    buildSkuRankings(rankTopData.value, rankBottomData.value, currency.value),
  )

  const dynamicsPoints: ComputedRef<DynamicsPoint[]> = computed<DynamicsPoint[]>(() =>
    buildDynamicsSeries(
      seriesData.value?.rows ?? [],
      filters.currentRange.value,
      filters.step.value,
      coverageView.value?.uncoveredDates ?? [],
    ),
  )

  const dynamicsTable: ComputedRef<DynamicsTableRow[]> = computed<DynamicsTableRow[]>(() =>
    buildDynamicsTable(dynamicsPoints.value, currency.value),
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

  const loading = computed<Record<FinanceBlock, boolean>>(() => ({
    totals: snapshot.isInitialLoading.value,
    series: snapshot.isInitialLoading.value,
    channels: snapshot.isInitialLoading.value,
    attention: snapshot.isInitialLoading.value,
    rankings: snapshot.isInitialLoading.value,
  }))

  const errors = computed<Record<FinanceBlock, string | null>>(() => ({
    totals: resourceErrorMessage(snapshot),
    series: resourceErrorMessage(snapshot),
    channels: resourceErrorMessage(snapshot),
    attention: resourceErrorMessage(snapshot),
    rankings: resourceErrorMessage(snapshot),
  }))

  const retry: Record<FinanceBlock | 'period', () => void> = {
    totals: () => {
      loadPeriod()
    },
    series: () => {
      loadPeriod()
    },
    channels: () => {
      loadPeriod()
    },
    attention: () => {
      loadPeriod()
    },
    rankings: () => {
      loadPeriod()
    },
    period: () => {
      loadPeriod()
    },
  }

  return {
    currency,
    totalsRow,
    marginView,
    taxesView,
    netProfitView,
    periodExpenses,
    contributionMargin,
    channelItems,
    coverageView,
    freshnessView,
    provisional,
    kpis,
    channelRows,
    attentionItems,
    overdueLines,
    productCount,
    rankings,
    dynamicsPoints,
    dynamicsTable,
    activeChannels,
    noFinanceData,
    emptyPeriod,
    loading,
    errors,
    retry,
  }
}
