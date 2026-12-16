import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope, ref, watchEffect } from 'vue'
import type { EffectScope } from 'vue'
import type { OrdersKpiPeriod } from '@/composables/useOrdersKpiPeriod'
import { flushPromises } from '@vue/test-utils'
import { useOrdersKpiPeriod } from '@/composables/useOrdersKpiPeriod'
import { fetchOrdersChart, ORDERS_CHART_CACHE_TTL_MS } from '@/composables/useOrdersChartQuery'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { getTenantToday, toIsoDate } from '@/utils/dateRange'
import type { CurrentUser } from '@/types'
import type { GetOrdersChartResponse, OrdersChartTotals } from '@/types/sales'

vi.mock('@/composables/useOrdersChartQuery', () => ({
  fetchOrdersChart: vi.fn(),
  ORDERS_CHART_CACHE_TTL_MS: 60_000,
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: vi.fn(),
}))

vi.mock('@/services/api/errors', () => ({
  extractErrorMessage: (error: unknown, fallback = 'Произошла ошибка. Попробуйте ещё раз.'): string =>
    (error as { message?: string } | null)?.message ?? fallback,
}))

const currentUser = ref<CurrentUser | null>(null)

function buildUser(): CurrentUser {
  return {
    userId: 'user-1',
    displayName: 'Тест',
    email: 'test@example.com',
    tenantId: 'tenant-1',
    tenantName: 'Пространство',
    currency: 'RUB',
    timeZone: 'Europe/Moscow',
    role: 'Administrator',
    tenants: [],
  }
}

function totals(quantity: number, amount: number, orderCount: number): OrdersChartTotals {
  return { quantity, amount, orderCount }
}

function chartResponse(responseTotals: OrdersChartTotals): GetOrdersChartResponse {
  return {
    from: '2026-11-10',
    to: '2026-11-16',
    granularity: 'Month',
    currency: 'RUB',
    channelId: null,
    totals: responseTotals,
    points: [],
  }
}

const currentPeriod = chartResponse(totals(10, 1000, 5))
const previousPeriod = chartResponse(totals(5, 500, 5))

let scope: EffectScope

const createPeriod = (days = 7): OrdersKpiPeriod =>
  scope.run(() => useOrdersKpiPeriod(days))!

describe('useOrdersKpiPeriod', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentUser.value = buildUser()
    scope = effectScope()

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser,
    } as unknown as ReturnType<typeof useCurrentUser>)

    vi.mocked(fetchOrdersChart).mockResolvedValue(chartResponse(totals(0, 0, 0)))
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
  })

  it('считает периоды по завершённым дням, заканчивая вчерашним', async () => {
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)

    createPeriod(7)
    await flushPromises()

    const yesterday = getTenantToday('Europe/Moscow').subtract({ days: 1 })

    expect(fetchOrdersChart).toHaveBeenNthCalledWith(1, {
      from: toIsoDate(yesterday.subtract({ days: 6 })),
      to: toIsoDate(yesterday),
      granularity: 'Month',
    })
    expect(fetchOrdersChart).toHaveBeenNthCalledWith(2, {
      from: toIsoDate(yesterday.subtract({ days: 13 })),
      to: toIsoDate(yesterday.subtract({ days: 7 })),
      granularity: 'Month',
    })
  })

  it('загружает период один раз на все карточки ряда', async () => {
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)

    createPeriod(7)
    createPeriod(7)
    createPeriod(7)

    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
  })

  it('держит текущий и предыдущий периоды в одном снимке', async () => {
    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(currentPeriod)
      .mockResolvedValueOnce(previousPeriod)

    const period = createPeriod(7)
    const snapshots: boolean[][] = []

    watchEffect(() => {
      snapshots.push([period.totals.value !== null, period.previousTotals.value !== null])
    })

    await flushPromises()

    expect(snapshots.every(([current, previous]) => current === previous)).toBe(true)
  })

  it('показывает скелетон только на первой загрузке', async () => {
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)

    const period = createPeriod(7)

    expect(period.isInitialLoading.value).toBe(true)

    await flushPromises()

    expect(period.isInitialLoading.value).toBe(false)
    expect(period.totals.value).toEqual(currentPeriod.totals)
  })

  it('не сбрасывает данные при повторной загрузке', async () => {
    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(currentPeriod)
      .mockResolvedValueOnce(previousPeriod)

    const period = createPeriod(7)
    await flushPromises()

    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(chartResponse(totals(20, 2000, 5)))
      .mockResolvedValueOnce(chartResponse(totals(10, 1000, 5)))

    const reloadPromise = period.reload()

    expect(period.isInitialLoading.value).toBe(false)
    expect(period.totals.value).toEqual(currentPeriod.totals)

    await reloadPromise

    expect(period.totals.value?.quantity).toBe(20)
  })

  it('отдаёт ошибку как блокирующую, пока данных нет', async () => {
    vi.mocked(fetchOrdersChart).mockRejectedValue(new Error('Нет связи с сервером'))

    const period = createPeriod(7)
    await flushPromises()

    expect(period.isInitialLoading.value).toBe(false)
    expect(period.blockingError.value).toBe('Нет связи с сервером')
  })

  it('снимает ошибку после успешного повтора', async () => {
    vi.mocked(fetchOrdersChart).mockRejectedValue(new Error('Нет связи с сервером'))

    const period = createPeriod(7)
    await flushPromises()

    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(currentPeriod)
      .mockResolvedValueOnce(previousPeriod)

    await period.reload()

    expect(period.blockingError.value).toBeNull()
    expect(period.totals.value).toEqual(currentPeriod.totals)
  })

  it('не делит снимок между тенантами', async () => {
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)

    createPeriod(7)
    await flushPromises()

    currentUser.value = { ...buildUser(), tenantId: 'tenant-2' }

    createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(4)
  })

  it('не перезапрашивает снимок, пока он не старше TTL', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)

    createPeriod(7)
    await flushPromises()

    nowSpy.mockReturnValue(1_000_000 + ORDERS_CHART_CACHE_TTL_MS - 1)

    createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
  })

  it('ждёт загрузки профиля и начинает запрос только после появления тенанта', async () => {
    vi.mocked(fetchOrdersChart).mockResolvedValue(currentPeriod)
    currentUser.value = null

    const period = createPeriod(7)

    expect(fetchOrdersChart).not.toHaveBeenCalled()
    expect(period.isInitialLoading.value).toBe(false)
    expect(period.totals.value).toBeNull()

    currentUser.value = buildUser()
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
    expect(period.totals.value).toEqual(currentPeriod.totals)

    createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
  })

  it('тихо перезапрашивает устаревший снимок, сохраняя старые числа до ответа', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(currentPeriod)
      .mockResolvedValueOnce(previousPeriod)

    const period = createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
    expect(period.totals.value).toEqual(currentPeriod.totals)

    nowSpy.mockReturnValue(1_000_000 + ORDERS_CHART_CACHE_TTL_MS)

    vi.mocked(fetchOrdersChart)
      .mockResolvedValueOnce(chartResponse(totals(20, 2000, 7)))
      .mockResolvedValueOnce(chartResponse(totals(10, 1000, 7)))

    createPeriod(7)

    // Старые числа остаются на экране, скелетон не возвращается.
    expect(period.isInitialLoading.value).toBe(false)
    expect(period.totals.value).toEqual(currentPeriod.totals)

    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(4)
    expect(period.totals.value?.quantity).toBe(20)
  })

  it('не повторяет автоматически ошибку, при которой данных нет', async () => {
    vi.mocked(fetchOrdersChart).mockRejectedValue(new Error('Нет связи с сервером'))

    createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)

    createPeriod(7)
    await flushPromises()

    expect(fetchOrdersChart).toHaveBeenCalledTimes(2)
  })
})
