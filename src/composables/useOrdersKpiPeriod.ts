import { computed, shallowRef, watch } from 'vue'
import type { ComputedRef, ShallowRef } from 'vue'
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
    // Текущий день всегда неполный, поэтому KPI считаем по завершённым дням вплоть до вчерашнего:
    // иначе утром сегодняшний ноль сравнивается с полным предыдущим периодом и показатели падают.
    const today: CalendarDate = getTenantToday(timeZone)
    const yesterday: CalendarDate = today.subtract({ days: 1 })
    const currentFrom: CalendarDate = yesterday.subtract({ days: days - 1 })
    const previousTo: CalendarDate = currentFrom.subtract({ days: 1 })
    const previousFrom: CalendarDate = previousTo.subtract({ days: days - 1 })

    const rangeLabel: string = `${formatFullDate(previousFrom)} – ${formatFullDate(previousTo)}`

    const [currentResponse, previousResponse]: [GetOrdersChartResponse, GetOrdersChartResponse] =
      await Promise.all([
        fetchOrdersChart({
          from: toIsoDate(currentFrom),
          to: toIsoDate(yesterday),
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

  const activeStore: ShallowRef<OrdersKpiPeriodStore | null> = shallowRef<OrdersKpiPeriodStore | null>(null)

  const tenantId: ComputedRef<string | null> = computed<string | null>(() => {
    const id: string | undefined = currentUser.value?.tenantId
    return id !== undefined && id !== '' ? id : null
  })

  const timeZone = (): string =>
    currentUser.value?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone

  const loadIfStale = (store: OrdersKpiPeriodStore): void => {
    const isStale: boolean =
      store.loadedAt === 0 || Date.now() - store.loadedAt >= ORDERS_CHART_CACHE_TTL_MS
    const mayLoad: boolean = store.current.value !== null || store.errorMessage.value === null

    if (!store.loading.value && isStale && mayLoad) {
      void loadPeriod(store, days, timeZone())
    }
  }

  // Профиль приходит асинхронно после первого рендера. До появления тенанта снимок не
  // запрашивается и не привязывается к выдуманному ключу; с приходом тенанта берётся его слот.
  watch(
    tenantId,
    (nextTenantId: string | null) => {
      if (nextTenantId === null) {
        activeStore.value = null
        return
      }

      const store: OrdersKpiPeriodStore = orders.getKpiPeriodStore(`${nextTenantId}:${days}`)
      activeStore.value = store
      loadIfStale(store)
    },
    { immediate: true },
  )

  const totals: ComputedRef<OrdersChartTotals | null> = computed<OrdersChartTotals | null>(
    () => activeStore.value?.current.value ?? null,
  )
  const previousTotals: ComputedRef<OrdersChartTotals | null> = computed<OrdersChartTotals | null>(
    () => activeStore.value?.previous.value ?? null,
  )
  const previousRangeLabel: ComputedRef<string> = computed<string>(
    () => activeStore.value?.previousRangeLabel.value ?? '',
  )
  const isInitialLoading: ComputedRef<boolean> = computed<boolean>(() => {
    const store: OrdersKpiPeriodStore | null = activeStore.value
    return store !== null && store.current.value === null && store.loading.value
  })
  const blockingError: ComputedRef<string | null> = computed<string | null>(() => {
    const store: OrdersKpiPeriodStore | null = activeStore.value
    if (store === null || store.current.value !== null) {
      return null
    }
    return store.errorMessage.value
  })

  const reload = (): Promise<void> => {
    const store: OrdersKpiPeriodStore | null = activeStore.value
    if (store === null) {
      return Promise.resolve()
    }
    return loadPeriod(store, days, timeZone())
  }

  return {
    totals,
    previousTotals,
    previousRangeLabel,
    isInitialLoading,
    blockingError,
    reload,
  }
}