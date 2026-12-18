import { axiosInstance, HEAVY_API_TIMEOUT_MS } from '../client'
import { requireArrayFields, unexpectedShapeError } from '../responseShape'
import type {
  GetMarginDashboardParams,
  MarginDashboardResponse,
} from '@/types/financeMargin'

export const financeMarginApi = {
  /**
   * Whole margin dashboard of a period: the margin with its comparison and revenue structure, the
   * channels and the dynamics series. One request keeps every block on the same snapshot.
   */
  getDashboard: async (
    params: GetMarginDashboardParams,
    signal?: AbortSignal,
  ): Promise<MarginDashboardResponse> => {
    const query: Record<string, string> = {
      from: params.from,
      to: params.to,
      horizon: params.horizon.toLowerCase(),
    }

    if (params.compareFrom) {
      query.compareFrom = params.compareFrom
    }

    if (params.compareTo) {
      query.compareTo = params.compareTo
    }

    if (params.asOf) {
      query.asOf = params.asOf
    }

    const response = await axiosInstance.get<MarginDashboardResponse>(
      '/api/finance/margin-dashboard',
      {
        signal,
        timeout: HEAVY_API_TIMEOUT_MS,
        params: query,
      },
    )

    const payload: MarginDashboardResponse = requireArrayFields<MarginDashboardResponse>(
      response.data,
      ['channels'],
      'дашборд маржи',
    )
    const series: MarginDashboardResponse['series'] | undefined = payload.series

    if (series === null || typeof series !== 'object' || !Array.isArray(series.points)) {
      throw unexpectedShapeError('Сервер вернул неожиданный ответ при загрузке: дашборд маржи.')
    }

    return payload
  },
}
