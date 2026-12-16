import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentUser } from '@/types'
import type { GetOrdersChartResponse } from '@/types/sales'

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual<typeof import('@/services/api')>()
  return {
    ...actual,
    salesOrdersApi: {
      getChart: vi.fn(),
    },
  }
})

import { salesOrdersApi } from '@/services/api'
import { useSessionStore } from '@/stores/session'
import { useOrdersStore, ORDERS_CHART_CACHE_TTL_MS } from '@/stores/orders'

const getChart = vi.mocked(salesOrdersApi.getChart)

const userOf = (tenantId: string): CurrentUser => ({
  userId: `user-${tenantId}`,
  displayName: 'Тест',
  email: 'test@example.com',
  tenantId,
  tenantName: tenantId,
  currency: 'RUB',
  timeZone: 'Europe/Moscow',
  role: 'Administrator',
  tenants: [],
  identityProvider: 'Local',
  canChangePassword: true,
  emailConfirmed: true,
})

const chart = (quantity: number): GetOrdersChartResponse => ({
  from: '2026-01-01',
  to: '2026-01-07',
  granularity: 'Month',
  currency: 'RUB',
  channelId: null,
  totals: { quantity, amount: quantity * 100, orderCount: quantity },
  points: [],
})

describe('useOrdersStore: кэш графика заказов', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getChart.mockResolvedValue(chart(1))
  })

  it('кэширует одинаковый запрос в пределах тенанта', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const orders = useOrdersStore()
    const params = { from: '2026-01-01', to: '2026-01-07', granularity: 'Month' as const }

    await orders.fetchChart(params)
    await orders.fetchChart(params)

    expect(getChart).toHaveBeenCalledTimes(1)
  })

  it('не отдаёт кэш другому тенанту', async () => {
    const session = useSessionStore()
    const orders = useOrdersStore()
    const params = { from: '2026-01-01', to: '2026-01-07', granularity: 'Month' as const }

    session.currentUser = userOf('tenant-1')
    await orders.fetchChart(params)
    session.currentUser = userOf('tenant-2')
    await orders.fetchChart(params)

    expect(getChart).toHaveBeenCalledTimes(2)
  })

  it('не кэширует запрос, пока тенант не загружен', async () => {
    const session = useSessionStore()
    const orders = useOrdersStore()
    const params = { from: '2026-01-01', to: '2026-01-07', granularity: 'Month' as const }

    await orders.fetchChart(params)
    await orders.fetchChart(params)
    expect(getChart).toHaveBeenCalledTimes(2)

    session.currentUser = userOf('tenant-1')
    await orders.fetchChart(params)
    await orders.fetchChart(params)
    expect(getChart).toHaveBeenCalledTimes(3)
  })

  it('перезапрашивает после истечения TTL', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    useSessionStore().currentUser = userOf('tenant-1')
    const orders = useOrdersStore()
    const params = { from: '2026-01-01', to: '2026-01-07', granularity: 'Month' as const }

    await orders.fetchChart(params)
    nowSpy.mockReturnValue(1_000_000 + ORDERS_CHART_CACHE_TTL_MS)

    await orders.fetchChart(params)

    expect(getChart).toHaveBeenCalledTimes(2)
    nowSpy.mockRestore()
  })

  it('очищает кэш и KPI-снимки через clearAll', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const orders = useOrdersStore()
    const period = orders.getKpiPeriodStore('tenant-1:7')
    period.current.value = chart(1).totals

    orders.clearAll()

    const freshPeriod = orders.getKpiPeriodStore('tenant-1:7')
    expect(freshPeriod).not.toBe(period)
    expect(period.current.value).toBeNull()
  })
})