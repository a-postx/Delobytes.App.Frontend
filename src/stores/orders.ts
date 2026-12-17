import { ref } from 'vue'
import type { Ref } from 'vue'
import { defineStore } from 'pinia'
import { salesOrdersApi } from '@/services/api'
import type { GetOrdersChartParams, GetOrdersChartResponse, OrdersChartTotals } from '@/types/sales'
import { useSessionStore } from '@/stores/session'

export const ORDERS_CHART_CACHE_TTL_MS = 10 * 60_000
export const ORDERS_KPI_CACHE_TTL_MS = 60 * 60_000
const ORDERS_CHART_CACHE_MAX_ENTRIES = 50

interface CacheEntry {
  promise: Promise<GetOrdersChartResponse>
  expiresAt: number
}

/**
 * Состояние одного ряда KPI. Экранов с одинаковым набором карточек несколько,
 * поэтому состояние общее для всех карточек с тем же периодом и тенантом: карточки
 * читают один снимок и не могут показать текущий период от одного ответа,
 * а предыдущий — от другого.
 */
export interface OrdersKpiPeriodStore {
  loading: Ref<boolean>
  errorMessage: Ref<string | null>
  current: Ref<OrdersChartTotals | null>
  previous: Ref<OrdersChartTotals | null>
  previousRangeLabel: Ref<string>
  /** Момент последнего успешного снимка; 0 — снимка ещё не было. */
  loadedAt: number
}

export const useOrdersStore = defineStore('orders', () => {
  const chartCache = new Map<string, CacheEntry>()
  const periodStores = new Map<string, OrdersKpiPeriodStore>()

  function cleanupExpiredEntries(now: number): void {
    for (const [key, entry] of chartCache) {
      if (entry.expiresAt <= now) {
        chartCache.delete(key)
      }
    }
  }

  function pruneCache(now: number): void {
    cleanupExpiredEntries(now)

    while (chartCache.size >= ORDERS_CHART_CACHE_MAX_ENTRIES) {
      const oldestKey: string | undefined = chartCache.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      chartCache.delete(oldestKey)
    }
  }

  function buildChartKey(tenantId: string, params: GetOrdersChartParams): string {
    const from: string = params.from ?? ''
    const to: string = params.to ?? ''
    const granularity: string = params.granularity ?? ''
    const channelId: string = params.channelId ?? ''
    return `${tenantId}|${from}|${to}|${granularity}|${channelId}`
  }

  function fetchChart(params: GetOrdersChartParams): Promise<GetOrdersChartResponse> {
    const session = useSessionStore()
    const tenantId: string | undefined = session.currentUser?.tenantId

    // Пока профиль не загружен, тенанта нет: ответ нельзя привязать к владельцу кэша,
    // поэтому запрос выполняется без запоминания. Ключ-заглушка смешал бы данные разных сессий.
    if (tenantId === undefined || tenantId === '') {
      return salesOrdersApi.getChart(params)
    }

    const key: string = buildChartKey(tenantId, params)
    const now: number = Date.now()
    const cached: CacheEntry | undefined = chartCache.get(key)

    if (cached && cached.expiresAt > now) {
      return cached.promise
    }

    const promise: Promise<GetOrdersChartResponse> = salesOrdersApi.getChart(params).catch((err: unknown) => {
      chartCache.delete(key)
      throw err
    })

    pruneCache(now)
    chartCache.set(key, {
      promise,
      expiresAt: now + ORDERS_CHART_CACHE_TTL_MS,
    })

    return promise
  }

  function getKpiPeriodStore(key: string): OrdersKpiPeriodStore {
    const existing: OrdersKpiPeriodStore | undefined = periodStores.get(key)
    if (existing !== undefined) {
      return existing
    }

    const created: OrdersKpiPeriodStore = {
      loading: ref(false),
      errorMessage: ref(null),
      current: ref(null),
      previous: ref(null),
      previousRangeLabel: ref(''),
      loadedAt: 0,
    }

    periodStores.set(key, created)
    return created
  }

  function resetPeriodStore(store: OrdersKpiPeriodStore): void {
    store.loading.value = false
    store.errorMessage.value = null
    store.current.value = null
    store.previous.value = null
    store.previousRangeLabel.value = ''
    store.loadedAt = 0
  }

  function clearChartCache(): void {
    chartCache.clear()
  }

  function clearKpiPeriods(): void {
    periodStores.forEach(resetPeriodStore)
    periodStores.clear()
  }

  function clearAll(): void {
    clearChartCache()
    clearKpiPeriods()
  }

  return {
    fetchChart,
    getKpiPeriodStore,
    clearChartCache,
    clearKpiPeriods,
    clearAll,
  }
})