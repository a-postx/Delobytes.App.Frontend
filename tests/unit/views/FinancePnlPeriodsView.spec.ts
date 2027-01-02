import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import FinancePnlPeriodsView from '@/views/finance/FinancePnlPeriodsView.vue'
import { channelsApi, financePnlApi } from '@/services/api'
import type { PnlPeriodsResponse } from '@/types/finance'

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

function periodsResponse(): PnlPeriodsResponse {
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
      {
        periodStart: '2026-02-01',
        periodEnd: '2026-02-28',
        includedFrom: '2026-02-01',
        includedTo: '2026-02-28',
        isPartial: false,
      },
    ],
    rows: [
      {
        key: 'revenue',
        kind: 'Group',
        cells: [
          { amount: 1000, shareOfRevenue: 100 },
          { amount: 2000, shareOfRevenue: 100 },
        ],
        total: { amount: 3000, shareOfRevenue: 100 },
      },
    ],
    series: [
      {
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        isPartial: false,
        revenueAmount: 1000,
        netRevenueAmount: 900,
        margin: 400,
        expensesAmount: 100,
        operatingProfitAmount: 300,
        taxAmount: 60,
        netProfitAmount: 240,
      },
      {
        periodStart: '2026-02-01',
        periodEnd: '2026-02-28',
        isPartial: false,
        revenueAmount: 2000,
        netRevenueAmount: 1800,
        margin: 800,
        expensesAmount: 200,
        operatingProfitAmount: 600,
        taxAmount: 120,
        netProfitAmount: 480,
      },
    ],
    excludedByCurrency: 0,
    excludedCurrencies: [],
  }
}

function createTestRouter(): Router {
  const stub = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/pnl', name: 'finance-pnl', component: stub },
      { path: '/finance/pnl/periods', name: 'finance-pnl-periods', component: stub },
      { path: '/integrations/sync', name: 'integrations-sync', component: stub },
    ],
  })
}

async function mountView(url: string): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createTestRouter()
  await router.push(url)
  await router.isReady()

  const wrapper = mount(FinancePnlPeriodsView, {
    global: { plugins: [router] },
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
  getPeriods.mockResolvedValue(periodsResponse())
})

describe('FinancePnlPeriodsView', () => {
  it('renders the matrix before the chart, keeps view options in its header and marks the periods tab active', async () => {
    const { wrapper } = await mountView(
      '/finance/pnl/periods?period=custom&from=2026-01-01&to=2026-02-28&channel=ch-1',
    )

    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({
      from: '2026-01-01',
      to: '2026-02-28',
      channelId: 'ch-1',
      granularity: 'Month',
    })
    expect(wrapper.find('[data-slot="pnl-view-tab-periods"]').attributes('aria-current')).toBe('page')

    const tableCard = wrapper.find('[data-slot="pnl-periods-table-card"]')
    const chartCard = wrapper.find('[data-slot="pnl-periods-chart-card"]')

    expect(tableCard.exists()).toBe(true)
    expect(chartCard.exists()).toBe(true)
    expect(tableCard.find('[data-slot="pnl-periods-table"]').exists()).toBe(true)
    expect(tableCard.text()).toContain('Недели')
    expect(tableCard.text()).toContain('Месяцы')
    expect(tableCard.text()).toContain('% выручки')

    const tableDocumentPosition = tableCard.element.compareDocumentPosition(chartCard.element)
    expect(tableDocumentPosition & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
