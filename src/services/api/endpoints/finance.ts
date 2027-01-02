import { axiosInstance, HEAVY_API_TIMEOUT_MS } from '../client'
import { requireArrayField, requireArrayFields } from '../responseShape'
import type {
  GetPnlOverviewParams,
  GetPnlOverviewSnapshotParams,
  GetPnlPeriodsParams,
  GetPnlProductRankingParams,
  GetPnlSummaryParams,
  PnlFeedFreshnessResponse,
  PnlOverviewResponse,
  PnlOverviewSnapshotResponse,
  PnlPeriodsResponse,
  PnlProductRankingResponse,
  PnlSummaryResponse,
} from '@/types/finance'

/**
 * Absent parameters are omitted from the query: axios would serialize `undefined` as an empty
 * string and the backend would read it as an explicit filter.
 */
function buildQuery(params: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      query[key] = String(value)
    }
  }

  return query
}

export const financePnlApi = {
  getSummary: async (
    params: GetPnlSummaryParams,
    signal?: AbortSignal,
  ): Promise<PnlSummaryResponse> => {
    const response = await axiosInstance.get<PnlSummaryResponse>('/api/finance/pnl-summary', {
      signal,
      params: buildQuery({
        channelId: params.channelId,
        from: params.from,
        to: params.to,
        granularity: params.granularity.toLowerCase(),
        groupBy: params.groupBy.toLowerCase(),
        completeness: params.completeness,
      }),
    })
    return requireArrayField<PnlSummaryResponse>(response.data, 'rows', 'сводка P&L')
  },

  getProductRanking: async (
    params: GetPnlProductRankingParams,
    signal?: AbortSignal,
  ): Promise<PnlProductRankingResponse> => {
    const response = await axiosInstance.get<PnlProductRankingResponse>(
      '/api/finance/pnl-product-ranking',
      {
        signal,
        params: buildQuery({
          channelId: params.channelId,
          from: params.from,
          to: params.to,
          completeness: params.completeness,
          sortBy: params.sortBy,
          sortDir: params.sortDir,
          take: params.take,
          coverage: params.coverage,
        }),
      },
    )
    return requireArrayField<PnlProductRankingResponse>(response.data, 'rows', 'рейтинг товаров')
  },

  getPeriods: async (
    params: GetPnlPeriodsParams,
    signal?: AbortSignal,
  ): Promise<PnlPeriodsResponse> => {
    const response = await axiosInstance.get<PnlPeriodsResponse>('/api/finance/pnl-periods', {
      signal,
      timeout: HEAVY_API_TIMEOUT_MS,
      params: buildQuery({
        channelId: params.channelId,
        from: params.from,
        to: params.to,
        granularity: params.granularity.toLowerCase(),
      }),
    })
    return requireArrayFields<PnlPeriodsResponse>(
      response.data,
      ['periods', 'rows', 'series'],
      'ОПиУ по периодам',
    )
  },

  getFreshness: async (signal?: AbortSignal): Promise<PnlFeedFreshnessResponse> => {
    const response = await axiosInstance.get<PnlFeedFreshnessResponse>('/api/finance/freshness', {
      signal,
    })
    return requireArrayField<PnlFeedFreshnessResponse>(response.data, 'channels', 'свежесть данных')
  },

  /**
   * Whole overview of a period: totals, their comparison, channels and the remarks of the page.
   * One request keeps every block on the same snapshot instead of five reads that may see a
   * different import.
   */
  getOverview: async (
    params: GetPnlOverviewParams,
    signal?: AbortSignal,
  ): Promise<PnlOverviewResponse> => {
    const response = await axiosInstance.get<PnlOverviewResponse>('/api/finance/overview', {
      signal,
      timeout: HEAVY_API_TIMEOUT_MS,
      params: buildQuery({
        channelId: params.channelId,
        from: params.from,
        to: params.to,
        compareFrom: params.compareFrom,
        compareTo: params.compareTo,
        completeness: params.completeness,
      }),
    })
    return requireArrayFields<PnlOverviewResponse>(
      response.data,
      ['kpis', 'channels', 'attention'],
      'обзор финансов',
    )
  },

  /**
   * Whole overview page: overview, dynamics and both rankings read in one repeatable-read
   * transaction, so the blocks cannot describe different snapshots and the period is read once.
   */
  getOverviewSnapshot: async (
    params: GetPnlOverviewSnapshotParams,
    signal?: AbortSignal,
  ): Promise<PnlOverviewSnapshotResponse> => {
    const response = await axiosInstance.get<PnlOverviewSnapshotResponse>(
      '/api/finance/overview-snapshot',
      {
        signal,
        timeout: HEAVY_API_TIMEOUT_MS,
        params: buildQuery({
          channelId: params.channelId,
          from: params.from,
          to: params.to,
          compareFrom: params.compareFrom,
          compareTo: params.compareTo,
          granularity: params.granularity,
          completeness: params.completeness,
          take: params.take,
          coverage: params.coverage,
        }),
      },
    )

    const data = response.data
    const overview = requireArrayFields<PnlOverviewResponse>(
      data?.overview,
      ['kpis', 'channels', 'attention'],
      'обзор финансов',
    )
    const series = requireArrayField<PnlSummaryResponse>(data?.series, 'rows', 'динамика')
    const rankingTop = requireArrayField<PnlProductRankingResponse>(
      data?.rankingTop,
      'rows',
      'лидеры по марже',
    )
    const rankingBottom = requireArrayField<PnlProductRankingResponse>(
      data?.rankingBottom,
      'rows',
      'убыточные товары',
    )

    return { overview, series, rankingTop, rankingBottom }
  },
}
