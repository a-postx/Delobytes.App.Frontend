import type { GetOrdersChartParams, GetOrdersChartResponse } from '@/types/sales'
import { useOrdersStore } from '@/stores/orders'

export { ORDERS_CHART_CACHE_TTL_MS } from '@/stores/orders'

export function fetchOrdersChart(params: GetOrdersChartParams): Promise<GetOrdersChartResponse> {
  return useOrdersStore().fetchChart(params)
}

export function clearOrdersChartCache(): void {
  useOrdersStore().clearChartCache()
}