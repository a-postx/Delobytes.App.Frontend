import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { fetchOrdersChart, ORDERS_CHART_CACHE_TTL_MS } from '@/composables/useOrdersChartQuery'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useOrdersStore } from '@/stores/orders'
import type { OrdersKpiPeriodStore } from '@/stores/orders'
import { extractErrorMessage } from '@/services/api/errors'
import { formatFullDate, getTenantToday, toIsoDate } from '@/utils/dateRange'
import type { CalendarDate } from '@internationalized/date'
import type { GetOrdersChartResponse, OrdersChartTotals } from '@/types/sales'

export interface OrdersKpiPeriod {
  totals: ComputedRef<OrdersChartTotals | null>
  previousTotals: ComputedRef<OrdersChartTotals | null>
  previousRangeLabel: ComputedRef<string>
  /** Скелетон только на первой загрузке: при повторной старые числа остаются на месте. */
  isInitialLoading: ComputedRef<boolean>
  /** Ошибка, из-за которой нечего показывать. С данными на экране она не рвёт карточку. */
  blockingError: ComputedRef<string | null>
  reload: () => Promise<void>
}

async function loadPeriod(
  store: OrdersKpiPeriodStore,
  days: number,
  timeZone: string,
): Promise<void> {
  if (store.loading.value) {
    return
  }

  store.loading.value = true
  store.errorMessage.value = null

  try {
    const today: CalendarDate = getTenantToday(timeZone)
    const currentFrom: CalendarDate = today.subtract({ days: days - 1 })
    const previousFrom: CalendarDate = today.subtract({ days: 2 * days - 1 })
    const previousTo: CalendarDate = today.subtract({ days })

    const rangeLabel: string = `${formatFullDate(previousFrom)} – ${formatFullDate(previousTo)}`

    const [currentResponse, previousResponse]: [GetOrdersChartResponse, GetOrdersChartResponse] =
      await Promise.all([
        fetchOrdersChart({
          from: toIsoDate(currentFrom),
          to: toIsoDate(today),
          granularity: 'Month',
        }),
        fetchOrdersChart({
          from: toIsoDate(previousFrom),
          to: toIsoDate(previousTo),
          granularity: 'Month',
        }),
      ])

    // Обе половины снимка присваиваются синхронно, до следующего флаша:
    // карточки ряда не должны увидеть рассинхронизированное состояние.
    store.previousRangeLabel.value = rangeLabel
    store.previous.value = previousResponse.totals
    store.current.value = currentResponse.totals
    store.loadedAt = Date.now()
  } catch (err: unknown) {
    store.errorMessage.value = extractErrorMessage(err)
  } finally {
    store.loading.value = false
  }
}

export function useOrdersKpiPeriod(days: number): OrdersKpiPeriod {
  const { currentUser } = useCurrentUser()
  const orders = useOrdersStore()
  const tenantId: string = currentUser.value?.tenantId ?? 'anonymous'
  const key: string = `${tenantId}:${days}`
  const store: OrdersKpiPeriodStore = orders.getKpiPeriodStore(key)

  const timeZone = (): string =>
    currentUser.value?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone

  const isStale: boolean =
    store.loadedAt === 0 || Date.now() - store.loadedAt >= ORDERS_CHART_CACHE_TTL_MS
  const mayLoad: boolean = store.current.value !== null || store.errorMessage.value === null

  if (!store.loading.value && isStale && mayLoad) {
    void loadPeriod(store, days, timeZone())
  }

  const totals: ComputedRef<OrdersChartTotals | null> = computed<OrdersChartTotals | null>(
    () => store.current.value,
  )
  const previousTotals: ComputedRef<OrdersChartTotals | null> = computed<OrdersChartTotals | null>(
    () => store.previous.value,
  )
  const previousRangeLabel: ComputedRef<string> = computed<string>(() => store.previousRangeLabel.value)
  const isInitialLoading: ComputedRef<boolean> = computed<boolean>(
    () => store.current.value === null && store.loading.value,
  )
  const blockingError: ComputedRef<string | null> = computed<string | null>(() =>
    store.current.value === null ? store.errorMessage.value : null,
  )

  const reload = (): Promise<void> => loadPeriod(store, days, timeZone())

  return {
    totals,
    previousTotals,
    previousRangeLabel,
    isInitialLoading,
    blockingError,
    reload,
  }
}