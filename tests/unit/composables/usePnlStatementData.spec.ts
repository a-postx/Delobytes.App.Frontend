import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { usePnlStatementData } from '@/composables/usePnlStatementData'
import { channelsApi, financePnlApi } from '@/services/api'
import type { PnlOverviewResponse } from '@/types/finance'
import type { FinancePeriodPreset, FinanceRange } from '@/utils/financePeriod'

vi.mock('@/services/api', () => ({
  channelsApi: { getAll: vi.fn() },
  financePnlApi: {
    getOverview: vi.fn(),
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

const getOverview = vi.mocked(financePnlApi.getOverview)
const getFreshness = vi.mocked(financePnlApi.getFreshness)
const getChannels = vi.mocked(channelsApi.getAll)

const CURRENT: FinanceRange = { from: '2025-12-01', to: '2025-12-31' }
const COMPARISON: FinanceRange = { from: '2025-11-01', to: '2025-11-30' }

function makeFilters(currentRange: Ref<FinanceRange>): FinanceFilters {
  return {
    preset: computed<FinancePeriodPreset>(() => 'custom'),
    currentRange: computed<FinanceRange>(() => currentRange.value),
    comparisonRange: computed<FinanceRange>(() => COMPARISON),
    channelId: computed<string | null>(() => 'ch-1'),
    rangeLabel: computed<string>(() => 'декабрь 2025'),
    setPreset: vi.fn(),
    setCustomRange: vi.fn(),
    setChannel: vi.fn(),
  }
}

function overview(overrides: Partial<PnlOverviewResponse> = {}): PnlOverviewResponse {
  return {
    from: '2025-12-01',
    to: '2025-12-31',
    comparisonFrom: '2025-11-01',
    comparisonTo: '2025-11-30',
    currency: 'RUB',
    totals: null,
    previousTotals: null,
    kpis: [],
    margin: {
      amount: 996064,
      previousAmount: null,
      deltaPercent: null,
      contributionMarginPercent: 41.2,
      returnOnSoldCostPercent: 70.1,
      coveragePercent: 100,
      previousCoveragePercent: null,
      isComplete: true,
      hasTaxProfile: true,
      estimatedTaxAmount: 186470,
      taxAdjustedMarginAmount: 809594,
      isTaxAdjustedComplete: true,
    },
    taxes: {
      hasTaxProfile: true,
      isComplete: true,
      coveragePercent: 100,
      lines: [],
      totalTaxAmount: 186470,
    },
    netProfit: { amount: 272844, marginPercent: 8.8, isComplete: true },
    channels: [],
    attention: [],
    periodExpenses: {
      totalAmount: 536750,
      previousTotalAmount: null,
      deltaPercent: null,
      categories: [],
      operatingProfitAmount: 459314,
      previousOperatingProfitAmount: null,
      operatingProfitDeltaPercent: null,
    },
    statement: {
      rows: [
        {
          key: 'revenue',
          kind: 'Group',
          parentKey: null,
          name: null,
          amount: 3107835,
          shareOfRevenue: 100,
          previousAmount: 2841200,
          deltaAmount: 266635,
          deltaPercent: 9.4,
          effect: 'Favourable',
        },
      ],
    },
    productCount: 0,
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

function setup(queryRange: FinanceRange = CURRENT) {
  const currentRange: Ref<FinanceRange> = ref<FinanceRange>({ ...queryRange })
  const comparisonRange = ref<FinanceRange>({ ...COMPARISON })
  const filters: FinanceFilters = makeFilters(currentRange)

  return {
    data: usePnlStatementData(filters, comparisonRange),
    currentRange,
    comparisonRange,
  }
}

beforeEach(() => {
  vi.clearAllMocks()

  getChannels.mockResolvedValue({ items: [] })
  getFreshness.mockResolvedValue({ asOf: '2026-01-05T06:00:00Z', channels: [] })
  getOverview.mockResolvedValue(overview())
})

describe('usePnlStatementData', () => {
  it('запрашивает обзор периода с каналом и диапазоном сравнения', async () => {
    const { data } = setup()
    await flushPromises()

    expect(getOverview.mock.calls[0]?.[0]).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      compareFrom: '2025-11-01',
      compareTo: '2025-11-30',
      channelId: 'ch-1',
      completeness: 'all',
    })
    expect(data.statementView.value?.rows).toHaveLength(1)
    expect(data.comparisonRangeLabel.value).toBe('1 – 30 ноя 2025')
    expect('currency' in data).toBe(false)
  })

  it('перезапрашивает обзор при смене периода и диапазона сравнения', async () => {
    const { currentRange, comparisonRange } = setup()
    await flushPromises()

    const before: number = getOverview.mock.calls.length

    currentRange.value = { from: '2026-01-01', to: '2026-01-31' }
    await flushPromises()
    expect(getOverview.mock.calls.length).toBeGreaterThan(before)

    comparisonRange.value = { from: '2025-12-01', to: '2025-12-31' }
    await flushPromises()
    expect(getOverview.mock.calls.at(-1)?.[0]).toMatchObject({
      compareFrom: '2025-12-01',
      compareTo: '2025-12-31',
    })
  })

  it('отличает отсутствие финансовых данных от пустого периода', async () => {
    getOverview.mockResolvedValue(overview({ totals: null, statement: null }))

    const withoutChannels = setup()
    await flushPromises()

    expect(withoutChannels.data.noFinanceData.value).toBe(true)
    expect(withoutChannels.data.emptyPeriod.value).toBe(false)

    getFreshness.mockResolvedValue({
      asOf: '2026-01-05T06:00:00Z',
      channels: [{ channelId: 'ch-1' } as never],
    })

    const withChannels = setup()
    await flushPromises()

    expect(withChannels.data.noFinanceData.value).toBe(false)
    expect(withChannels.data.emptyPeriod.value).toBe(true)
  })

  it('показывает ошибку без данных и снимает её после повтора', async () => {
    getOverview.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Сервер не смог обработать запрос' } },
    })

    const { data } = setup()
    await flushPromises()

    expect(data.error.value).not.toBeNull()
    expect(data.statementView.value).toBeNull()

    data.retry()
    await flushPromises()

    expect(data.error.value).toBeNull()
    expect(data.statementView.value).not.toBeNull()
  })
})
