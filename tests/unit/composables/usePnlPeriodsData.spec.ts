import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { usePnlPeriodsData } from '@/composables/usePnlPeriodsData'
import { channelsApi, financePnlApi } from '@/services/api'
import type { PnlPeriodsResponse } from '@/types/finance'
import type { FinancePeriodPreset, FinanceRange } from '@/utils/financePeriod'

const routerMock = vi.hoisted(() => ({
  route: { query: {} as Record<string, unknown> },
  replace: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => routerMock.route,
  useRouter: () => ({ replace: routerMock.replace }),
}))

vi.mock('@/services/api', () => ({
  channelsApi: { getAll: vi.fn() },
  financePnlApi: {
    getPeriods: vi.fn(),
    getFreshness: vi.fn(),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({
    currentUser: {
      value: { tenantId: 'tenant-1', timeZone: 'Europe/Samara', currency: 'RUB', name: 'Тест' },
    },
  }),
}))

const getPeriods = vi.mocked(financePnlApi.getPeriods)
const getFreshness = vi.mocked(financePnlApi.getFreshness)
const getChannels = vi.mocked(channelsApi.getAll)

const JANUARY_FEBRUARY: FinanceRange = { from: '2026-01-01', to: '2026-02-28' }

function makeFilters(currentRange: Ref<FinanceRange>): FinanceFilters {
  return {
    preset: computed<FinancePeriodPreset>(() => 'custom'),
    currentRange: computed<FinanceRange>(() => currentRange.value),
    comparisonRange: computed<FinanceRange>(() => ({ from: '2025-11-01', to: '2025-12-31' })),
    channelId: computed<string | null>(() => 'ch-1'),
    rangeLabel: computed<string>(() => ''),
    setPreset: vi.fn(),
    setCustomRange: vi.fn(),
    setChannel: vi.fn(),
  }
}

function periodsResponse(overrides: Partial<PnlPeriodsResponse> = {}): PnlPeriodsResponse {
  return {
    from: '2026-01-01',
    to: '2026-02-28',
    currency: 'RUB',
    granularity: 'Month',
    periods: [
      {
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        includedFrom: '2026-01-01',
        includedTo: '2026-01-31',
        isPartial: false,
      },
    ],
    rows: [
      {
        key: 'revenue',
        kind: 'Group',
        cells: [{ amount: 1000, shareOfRevenue: 100 }],
        total: { amount: 1000, shareOfRevenue: 100 },
      },
    ],
    series: [],
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

function setup(query: Record<string, unknown> = {}, range: FinanceRange = JANUARY_FEBRUARY) {
  routerMock.route = reactive({ query: { ...query } })
  const currentRange: Ref<FinanceRange> = ref<FinanceRange>({ ...range })
  const filters: FinanceFilters = makeFilters(currentRange)

  return {
    data: usePnlPeriodsData(filters),
    filters,
    currentRange,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  routerMock.replace.mockReset()
  routerMock.replace.mockImplementation((location: { query?: Record<string, string> }) => {
    routerMock.route.query = { ...(location.query ?? {}) }
  })

  getChannels.mockResolvedValue({ items: [] })
  getFreshness.mockResolvedValue({ asOf: '2026-01-05T06:00:00Z', channels: [] })
  getPeriods.mockResolvedValue(periodsResponse())
})

describe('usePnlPeriodsData', () => {
  it('читает гранулярность и единицы из URL и отправляет их в запрос', async () => {
    const { data } = setup({ granularity: 'week', display: 'share' })
    await flushPromises()

    expect(data.granularity.value).toBe('Week')
    expect(data.display.value).toBe('share')
    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({
      from: '2026-01-01',
      to: '2026-02-28',
      channelId: 'ch-1',
      granularity: 'Week',
    })
  })

  it('по умолчанию берет месяцы и суммы', async () => {
    const { data } = setup()
    await flushPromises()

    expect(data.granularity.value).toBe('Month')
    expect(data.display.value).toBe('amount')
    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({ granularity: 'Month' })
  })

  it('откатывается на месяцы, если недельная гранулярность превышает лимит сервера', async () => {
    const { data } = setup(
      { granularity: 'week' },
      { from: '2015-01-01', to: '2026-01-01' },
    )
    await flushPromises()

    expect(data.accessibleGranularities.value.Week).toBe(false)
    expect(data.granularity.value).toBe('Month')
    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({ granularity: 'Month' })

    data.setGranularity('Week')

    expect(routerMock.replace).not.toHaveBeenCalled()
  })

  it('пишет гранулярность и единицы в URL, сохраняя остальные параметры', async () => {
    const { data } = setup({ period: 'custom', from: '2026-01-01', to: '2026-02-28', channel: 'ch-1' })

    data.setGranularity('Week')
    expect(routerMock.replace).toHaveBeenLastCalledWith({
      query: {
        period: 'custom',
        from: '2026-01-01',
        to: '2026-02-28',
        channel: 'ch-1',
        granularity: 'week',
      },
    })

    data.setDisplay('share')
    expect(routerMock.replace).toHaveBeenLastCalledWith({
      query: {
        period: 'custom',
        from: '2026-01-01',
        to: '2026-02-28',
        channel: 'ch-1',
        granularity: 'week',
        display: 'share',
      },
    })
  })

  it('убирает параметр единиц при возврате к суммам', async () => {
    const { data } = setup({ period: 'lastMonth', display: 'share' })

    data.setDisplay('amount')

    expect(routerMock.replace).toHaveBeenCalledWith({
      query: { period: 'lastMonth' },
    })
  })

  it('считает отсутствие данных о каналах отдельным состоянием, а не пустым периодом', async () => {
    getPeriods.mockResolvedValue(periodsResponse({ periods: [], rows: [], series: [] }))

    const { data } = setup()
    await flushPromises()

    expect(data.noFinanceData.value).toBe(true)
    expect(data.emptyPeriod.value).toBe(false)
  })

  it('считает период пустым, когда каналы есть, а матрица пуста', async () => {
    getFreshness.mockResolvedValue({
      asOf: '2026-01-05T06:00:00Z',
      channels: [{ channelId: 'ch-1' } as never],
    })
    getPeriods.mockResolvedValue(periodsResponse({ periods: [], rows: [], series: [] }))

    const { data } = setup()
    await flushPromises()

    expect(data.emptyPeriod.value).toBe(true)
    expect(data.noFinanceData.value).toBe(false)
  })

  it('считает период пустым, когда все ячейки матрицы равны null', async () => {
    getFreshness.mockResolvedValue({
      asOf: '2026-01-05T06:00:00Z',
      channels: [{ channelId: 'ch-1' } as never],
    })
    getPeriods.mockResolvedValue(
      periodsResponse({
        rows: [
          {
            key: 'revenue',
            kind: 'Group',
            cells: [{ amount: null, shareOfRevenue: null }],
            total: { amount: null, shareOfRevenue: null },
          },
        ],
      }),
    )

    const { data } = setup()
    await flushPromises()

    expect(data.emptyPeriod.value).toBe(true)
    expect(data.noFinanceData.value).toBe(false)
  })

  it('повторяет запрос по действию retry', async () => {
    const { data } = setup()
    await flushPromises()

    const before: number = getPeriods.mock.calls.length
    data.retry()
    await flushPromises()

    expect(getPeriods.mock.calls.length).toBeGreaterThan(before)
  })
})
