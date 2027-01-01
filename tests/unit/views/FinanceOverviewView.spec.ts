import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import FinanceOverviewView from '@/views/finance/FinanceOverviewView.vue'
import { channelsApi, financePnlApi } from '@/services/api'
import type {
  PnlOverviewResponse,
  PnlOverviewSnapshotResponse,
  PnlProductRankingResponse,
  PnlSummaryResponse,
  PnlSummaryRow,
} from '@/types/finance'

vi.mock('@/services/api', () => ({
  channelsApi: { getAll: vi.fn() },
  financePnlApi: {
    getOverviewSnapshot: vi.fn(),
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

const getOverviewSnapshot = vi.mocked(financePnlApi.getOverviewSnapshot)
const getFreshness = vi.mocked(financePnlApi.getFreshness)
const getChannels = vi.mocked(channelsApi.getAll)

function makeRow(overrides: Partial<PnlSummaryRow> = {}): PnlSummaryRow {
  return {
    productId: null,
    sku: null,
    rank: null,
    channelId: null,
    isUnlinkedProduct: false,
    periodStart: '2025-12-01',
    periodEnd: '2025-12-31',
    isPartial: false,
    lines: 1,
    revenueAmount: 100000,
    commissionAmount: -10000,
    acquiringAmount: -1000,
    deliveryFeeAmount: -5000,
    refundAmount: null,
    compensationAmount: null,
    netRevenueAmount: 84000,
    productionCostAmount: 50000,
    estimatedTax: null,
    margin: 34000,
    marginFromSalesAmount: 34000,
    marginWithoutSaleAmount: null,
    taxAdjustedMargin: null,
    contributionMarginPercent: 40.5,
    returnOnSoldCostPercent: 68,
    quantityOrdered: 10,
    quantitySold: 9,
    revenueWithMarginAmount: 100000,
    productionCostWithMarginAmount: 50000,
    netRevenueWithMarginAmount: 84000,
    netRevenueWithoutCostAmount: 0,
    revenueWithoutCostAmount: 0,
    isMarginComplete: true,
    isTaxAdjustedMarginComplete: true,
    provisionalRevenueAmount: 0,
    overdueLines: 0,
    overdueRevenueAmount: 0,
    closedWithExceptionRevenueAmount: 0,
    completenessState: 'Complete',
    ...overrides,
  }
}

function overview(overrides: Partial<PnlOverviewResponse> = {}): PnlOverviewResponse {
  return {
    from: '2025-12-01',
    to: '2025-12-31',
    comparisonFrom: '2025-11-01',
    comparisonTo: '2025-11-30',
    currency: 'RUB',
    totals: makeRow(),
    previousTotals: null,
    kpis: [],
    margin: {
      amount: 34000,
      previousAmount: null,
      deltaPercent: null,
      contributionMarginPercent: 40.5,
      returnOnSoldCostPercent: 68,
      coveragePercent: 100,
      previousCoveragePercent: null,
      isComplete: true,
      hasTaxProfile: false,
      estimatedTaxAmount: null,
      taxAdjustedMarginAmount: null,
      isTaxAdjustedComplete: false,
    },
    taxes: {
      hasTaxProfile: false,
      isComplete: false,
      coveragePercent: null,
      lines: [],
      totalTaxAmount: null,
    },
    netProfit: null,
    channels: [],
    attention: [],
    periodExpenses: {
      totalAmount: 0,
      previousTotalAmount: null,
      deltaPercent: null,
      categories: [],
      operatingProfitAmount: 34000,
      previousOperatingProfitAmount: null,
      operatingProfitDeltaPercent: null,
    },
    statement: null,
    productCount: 0,
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

function series(overrides: Partial<PnlSummaryResponse> = {}): PnlSummaryResponse {
  return {
    rows: [],
    currency: 'RUB',
    groupBy: 'None',
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

function ranking(): PnlProductRankingResponse {
  return {
    rows: [],
    rankedRows: 0,
    totalRows: 0,
    currency: 'RUB',
    excludedByCurrency: 0,
    excludedCurrencies: [],
    sortBy: 'margin',
    descending: true,
    take: 5,
  }
}

function snapshot(overrides: Partial<PnlOverviewSnapshotResponse> = {}): PnlOverviewSnapshotResponse {
  return {
    overview: overview(),
    series: series(),
    rankingTop: ranking(),
    rankingBottom: ranking(),
    ...overrides,
  }
}

function createTestRouter(): Router {
  const stub = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance', name: 'finance-overview', component: stub },
      { path: '/finance/products', name: 'finance-products', component: stub },
      { path: '/finance/operations', name: 'finance-operations', component: stub },
      { path: '/finance/expenses', name: 'finance-expenses', component: stub },
      { path: '/integrations/sync', name: 'integrations-sync', component: stub },
      { path: '/catalogs/sales-channels', name: 'sales-channels', component: stub },
      { path: '/tenant-settings', name: 'tenant-settings', component: stub },
    ],
  })
}

async function mountView(url: string): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createTestRouter()
  await router.push(url)
  await router.isReady()

  const wrapper = mount(FinanceOverviewView, {
    global: {
      plugins: [router],
      stubs: {
        DynamicsCard: { template: '<div data-test="dynamics" />' },
      },
    },
  })

  await flushPromises()
  await flushPromises()

  return { wrapper, router }
}

beforeEach(() => {
  vi.clearAllMocks()

  getChannels.mockResolvedValue({
    items: [
      {
        id: 'ch-1',
        name: 'Wildberries',
        code: 'wildberries',
        isCustom: false,
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
      },
    ],
  })
  getFreshness.mockResolvedValue({
    asOf: '2026-01-05T06:00:00Z',
    channels: [
      {
        channelId: 'ch-1',
        lastJobRunId: 'run-1',
        lastBatchAt: '2026-01-04T06:00:00Z',
        lastChangeAt: '2026-01-04T06:00:00Z',
        lastBatchAppended: 10,
        lastBatchDuplicates: 0,
        lastBatchFailed: 0,
      },
    ],
  })
  getOverviewSnapshot.mockResolvedValue(snapshot())
})

describe('FinanceOverviewView', () => {
  it('replaces the dashboard with the empty state when no finance data exists', async () => {
    getFreshness.mockResolvedValue({ asOf: '2026-01-05T06:00:00Z', channels: [] })
    getChannels.mockResolvedValue({ items: [] })
    getOverviewSnapshot.mockResolvedValue(snapshot({ overview: overview({ totals: null }) }))

    const { wrapper } = await mountView('/finance?period=lastMonth')

    expect(wrapper.text()).toContain('Финансовых данных пока нет')
    expect(wrapper.text()).toContain('Подключить канал')
    expect(wrapper.find('[data-test="dynamics"]').exists()).toBe(false)
  })

  it('reports a failed overview and retries the same request', async () => {
    getOverviewSnapshot.mockRejectedValue({
      response: { status: 500, data: { message: 'Сервер не смог обработать запрос' } },
    })

    const { wrapper } = await mountView('/finance?period=lastMonth')

    const retry = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Повторить'))

    expect(retry).toBeDefined()

    const before: number = getOverviewSnapshot.mock.calls.length
    await retry?.trigger('click')
    await flushPromises()

    expect(getOverviewSnapshot.mock.calls.length).toBeGreaterThan(before)
  })

  it('restores the range and the channel from the URL and sends completeness=all', async () => {
    const { wrapper } = await mountView(
      '/finance?period=custom&from=2025-12-01&to=2025-12-31&channel=ch-1&step=Week',
    )

    expect(wrapper.text()).toContain('1 – 31 дек 2025')
    expect(wrapper.text()).toContain('Выручка')

    expect(getOverviewSnapshot.mock.calls[0]?.[0]).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      channelId: 'ch-1',
      completeness: 'all',
      granularity: 'Week',
      // The comparison is the same 31 days immediately before the range, not a calendar month.
      compareFrom: '2025-10-31',
      compareTo: '2025-11-30',
    })
  })

  it('shows the net profit widget with the tax split and the operating profit shares', async () => {
    getOverviewSnapshot.mockResolvedValue(
      snapshot({
        overview: overview({
          taxes: {
            hasTaxProfile: true,
            isComplete: true,
            coveragePercent: 100,
            lines: [
              { kind: 'UsnIncome', ratePercent: 6, baseAmount: 20000, amount: 1200 },
              { kind: 'Vat', ratePercent: 5, baseAmount: 10000, amount: 34 },
            ],
            totalTaxAmount: 1234,
          },
          netProfit: { amount: 31766, marginPercent: 32.8, isComplete: true },
          periodExpenses: {
            totalAmount: 1000,
            previousTotalAmount: null,
            deltaPercent: null,
            categories: [
              { categoryId: 'c1', name: 'Хранение', amount: 1000, previousAmount: null },
            ],
            operatingProfitAmount: 33000,
            previousOperatingProfitAmount: null,
            operatingProfitDeltaPercent: null,
          },
        }),
      }),
    )

    const { wrapper } = await mountView('/finance?period=lastMonth')
    const text: string = wrapper.text()

    expect(text).toContain('Чистая прибыль')
    expect(text).toContain('Всего налогов')
    expect(text).toContain('УСН «Доходы»')
    expect(text).toContain('НДС')
    expect(text).toContain('Из маржинальной прибыли')
    expect(text).toContain('Из операционной прибыли')
  })

  it('reloads the snapshot when the period changes with the same step', async () => {
    const { router } = await mountView(
      '/finance?period=custom&from=2025-12-01&to=2025-12-31&step=Week',
    )

    const before: number = getOverviewSnapshot.mock.calls.length
    await router.replace({
      query: { ...router.currentRoute.value.query, from: '2025-11-01', to: '2025-11-30' },
    })
    await flushPromises()
    await flushPromises()

    expect(getOverviewSnapshot.mock.calls.length).toBeGreaterThan(before)
    expect(getOverviewSnapshot.mock.calls.at(-1)?.[0]).toMatchObject({
      from: '2025-11-01',
      to: '2025-11-30',
      granularity: 'Week',
    })
  })
})
