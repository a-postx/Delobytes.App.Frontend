import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import FinancePnlView from '@/views/finance/FinancePnlView.vue'
import { channelsApi, financePnlApi } from '@/services/api'
import type { PnlOverviewResponse, PnlSummaryRow } from '@/types/finance'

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

/** Intl inserts non-breaking spaces: assertions compare the readable form. */
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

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
    revenueAmount: 3107835,
    commissionAmount: -2088473,
    acquiringAmount: -92877,
    deliveryFeeAmount: -180601,
    refundAmount: -64250,
    compensationAmount: 1746830,
    penaltyAmount: -12400,
    netRevenueAmount: 2416064,
    productionCostAmount: 1420000,
    estimatedTax: 186470,
    margin: 996064,
    marginFromSalesAmount: 996064,
    marginWithoutSaleAmount: null,
    taxAdjustedMargin: 809594,
    contributionMarginPercent: 41.2,
    returnOnSoldCostPercent: 70.1,
    quantityOrdered: 10,
    quantitySold: 9,
    revenueWithMarginAmount: 3107835,
    productionCostWithMarginAmount: 1420000,
    netRevenueWithMarginAmount: 2416064,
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
      lines: [{ kind: 'UsnIncome', ratePercent: 6, baseAmount: 3107835, amount: 186470 }],
      totalTaxAmount: 186470,
    },
    netProfit: { amount: 272844, marginPercent: 8.8, isComplete: true },
    channels: [],
    attention: [],
    periodExpenses: {
      totalAmount: 536750,
      previousTotalAmount: null,
      deltaPercent: null,
      categories: [
        { categoryId: 'c1', name: 'Реклама и продвижение', amount: 218400, previousAmount: null },
      ],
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
        {
          key: 'commission',
          kind: 'Detail',
          parentKey: 'revenue',
          name: null,
          amount: -2088473,
          shareOfRevenue: -67.2,
          previousAmount: -1917800,
          deltaAmount: 170673,
          deltaPercent: 8.9,
          effect: 'Unfavourable',
        },
        {
          key: 'netRevenue',
          kind: 'Total',
          parentKey: null,
          name: null,
          amount: 2416064,
          shareOfRevenue: 77.7,
          previousAmount: 2198800,
          deltaAmount: 217264,
          deltaPercent: 9.9,
          effect: 'Favourable',
        },
        {
          key: 'productionCost',
          kind: 'Detail',
          parentKey: null,
          name: null,
          amount: -1420000,
          shareOfRevenue: -45.7,
          previousAmount: -1302500,
          deltaAmount: 117500,
          deltaPercent: 9,
          effect: 'Unfavourable',
        },
        {
          key: 'margin',
          kind: 'Total',
          parentKey: null,
          name: null,
          amount: 996064,
          shareOfRevenue: 32,
          previousAmount: 896300,
          deltaAmount: 99764,
          deltaPercent: 11.1,
          effect: 'Favourable',
        },
        {
          key: 'opex',
          kind: 'Group',
          parentKey: null,
          name: null,
          amount: -536750,
          shareOfRevenue: -17.3,
          previousAmount: -498200,
          deltaAmount: 38550,
          deltaPercent: 7.7,
          effect: 'Unfavourable',
        },
        {
          key: 'netProfit',
          kind: 'Result',
          parentKey: null,
          name: null,
          amount: 272844,
          shareOfRevenue: 8.8,
          previousAmount: 227628,
          deltaAmount: 45216,
          deltaPercent: 19.9,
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

function createTestRouter(): Router {
  const stub = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/pnl', name: 'finance-pnl', component: stub },
      { path: '/finance/pnl/periods', name: 'finance-pnl-periods', component: stub },
      { path: '/finance/products', name: 'finance-products', component: stub },
      { path: '/finance/expenses', name: 'finance-expenses', component: stub },
      { path: '/integrations/sync', name: 'integrations-sync', component: stub },
      { path: '/catalogs/sales-channels', name: 'sales-channels', component: stub },
    ],
  })
}

async function mountView(url: string): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createTestRouter()
  await router.push(url)
  await router.isReady()

  const wrapper = mount(FinancePnlView, {
    global: {
      plugins: [router],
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
    channels: [],
  })
  getOverview.mockResolvedValue(overview())
})

describe('FinancePnlView', () => {
  it('loads the overview of the URL period and channel and renders the statement', async () => {
    const { wrapper } = await mountView(
      '/finance/pnl?period=custom&from=2025-12-01&to=2025-12-31&channel=ch-1',
    )
    const text: string = plain(wrapper.text())

    expect(text).toContain('ОПиУ')
    expect(text).toContain('Отчёт о прибылях и убытках')
    expect(text).toContain('3 107 835 ₽')
    expect(text).toContain('Чистая прибыль')
    expect(text).toContain('Себестоимость продаж')
    expect(text).toContain('Сравнение: 31 окт – 30 ноя 2025')
    expect(wrapper.findAll('[data-slot="pnl-statement-row"]')).toHaveLength(7)

    expect(getOverview.mock.calls[0]?.[0]).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      compareFrom: '2025-10-31',
      compareTo: '2025-11-30',
      channelId: 'ch-1',
      completeness: 'all',
    })
  })

  it('keeps the statement visible below an incomplete coverage banner and shows the view tabs', async () => {
    getOverview.mockResolvedValue(overview({
      coverage: {
        from: '2025-12-01',
        to: '2025-12-31',
        periodDays: 31,
        uncoveredDays: 1,
        isComplete: false,
        coveredThrough: '2025-12-30',
        channels: [{ channelId: 'ch-1', coveredThrough: '2025-12-30' }],
        days: [{ date: '2025-12-31', channelIds: ['ch-1'] }],
      },
    }))

    const { wrapper } = await mountView(
      '/finance/pnl?period=custom&from=2025-12-01&to=2025-12-31&channel=ch-1',
    )

    expect(wrapper.find('[data-slot="finance-coverage-banner"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-slot="pnl-statement-row"]')).toHaveLength(7)
    expect(wrapper.find('[data-slot="pnl-view-tabs"]').exists()).toBe(true)
    expect(wrapper.find('[data-slot="pnl-view-tab-statement"]').attributes('aria-current')).toBe('page')
    expect(wrapper.find('[data-slot="pnl-view-tab-periods"]').attributes('href')).toContain('/finance/pnl/periods')
  })

  it('compares with the same period of the previous year from the URL', async () => {
    const { wrapper } = await mountView(
      '/finance/pnl?period=custom&from=2025-12-01&to=2025-12-31&compare=year',
    )
    const text: string = plain(wrapper.text())

    expect(getOverview.mock.calls[0]?.[0]).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      compareFrom: '2024-12-01',
      compareTo: '2024-12-31',
    })
    expect(text).toContain('Сравнение: декабрь 2024')
    expect(text).toContain('сравнение с 1 – 31 дек 2024')
  })

  it('passes a custom comparison range from the URL and shows its label', async () => {
    const { wrapper } = await mountView(
      '/finance/pnl?period=custom&from=2025-12-01&to=2025-12-31'
      + '&compare=custom&compareFrom=2025-01-01&compareTo=2025-01-15',
    )
    const text: string = plain(wrapper.text())

    expect(getOverview.mock.calls[0]?.[0]).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      compareFrom: '2025-01-01',
      compareTo: '2025-01-15',
    })
    expect(text).toContain('Сравнение: 1 – 15 янв 2025')
    expect(text).toContain('сравнение с 1 – 15 янв 2025')
  })

  it('shows the empty state when no finance data exists', async () => {
    getFreshness.mockResolvedValue({ asOf: '2026-01-05T06:00:00Z', channels: [] })
    getChannels.mockResolvedValue({ items: [] })
    getOverview.mockResolvedValue(overview({ totals: null, statement: null }))

    const { wrapper } = await mountView('/finance/pnl?period=lastMonth')

    expect(wrapper.text()).toContain('Финансовых данных пока нет')
    expect(wrapper.find('[data-slot="pnl-statement-card"]').exists()).toBe(false)
  })

  it('shows the empty period notice when the period holds no lines', async () => {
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
    getOverview.mockResolvedValue(overview({ totals: null, statement: null }))

    const { wrapper } = await mountView('/finance/pnl?period=lastMonth')

    expect(wrapper.text()).toContain('За выбранный период операций нет')
  })

  it('reports a failed overview and retries the same request', async () => {
    getOverview.mockRejectedValue({
      response: { status: 500, data: { message: 'Сервер не смог обработать запрос' } },
    })

    const { wrapper } = await mountView('/finance/pnl?period=lastMonth')

    expect(wrapper.text()).toContain('Не удалось загрузить отчёт')

    const retry = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Повторить'))

    expect(retry).toBeDefined()

    const before: number = getOverview.mock.calls.length
    await retry?.trigger('click')
    await flushPromises()

    expect(getOverview.mock.calls.length).toBeGreaterThan(before)
  })
})
