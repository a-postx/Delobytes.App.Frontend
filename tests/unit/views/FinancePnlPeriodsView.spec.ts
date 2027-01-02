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
    ...overrides,
  }
}

const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function buttonByText(wrapper: VueWrapper, text: string) {
  return wrapper.findAll('button').find((button) => button.text().trim() === text)
}

function createTestRouter(): Router {
  const stub = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/pnl', name: 'finance-pnl', component: stub },
      { path: '/finance/pnl/periods', name: 'finance-pnl-periods', component: stub },
      { path: '/integrations/sync', name: 'integrations-sync', component: stub },
      { path: '/catalogs/sales-channels', name: 'sales-channels', component: stub },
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

  it('переключает единицы через URL и показывает доли выручки из ссылки', async () => {
    const { wrapper, router } = await mountView(
      '/finance/pnl/periods?period=custom&from=2026-01-01&to=2026-02-28&display=share',
    )

    const tableText = plain(wrapper.find('[data-slot="pnl-periods-table"]').text())
    expect(tableText).toContain('100,0%')

    await buttonByText(wrapper, 'Суммы')?.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.display).toBeUndefined()
    expect(plain(wrapper.find('[data-slot="pnl-periods-table"]').text())).toContain('1 000 ₽')
  })

  it('переключает гранулярность, записывает её в URL и перезапрашивает матрицу', async () => {
    const { wrapper, router } = await mountView(
      '/finance/pnl/periods?period=custom&from=2026-01-01&to=2026-02-28',
    )

    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({ granularity: 'Month' })

    await buttonByText(wrapper, 'Недели')?.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.granularity).toBe('week')
    expect(getPeriods.mock.calls.at(-1)?.[0]).toMatchObject({ granularity: 'Week' })
  })

  it('не отправляет недельную гранулярность, если период длиннее лимита сервера', async () => {
    const { wrapper } = await mountView(
      '/finance/pnl/periods?period=custom&from=2015-01-01&to=2026-01-01&granularity=week',
    )

    expect(getPeriods.mock.calls[0]?.[0]).toMatchObject({ granularity: 'Month' })
    expect(buttonByText(wrapper, 'Недели')?.attributes('disabled')).toBeDefined()
  })

  it('показывает ошибку загрузки и повторяет запрос', async () => {
    getPeriods.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Сервер не смог обработать запрос' } },
    })

    const { wrapper } = await mountView(
      '/finance/pnl/periods?period=custom&from=2026-01-01&to=2026-02-28',
    )

    expect(wrapper.text()).toContain('Не удалось загрузить отчёт')

    const before: number = getPeriods.mock.calls.length
    await buttonByText(wrapper, 'Повторить')?.trigger('click')
    await flushPromises()

    expect(getPeriods.mock.calls.length).toBeGreaterThan(before)
    expect(wrapper.find('[data-slot="pnl-periods-table"]').exists()).toBe(true)
  })

  it('показывает пустой период, когда в матрице нет ни одной суммы', async () => {
    getFreshness.mockResolvedValue({
      asOf: '2026-01-05T06:00:00Z',
      channels: [{ channelId: 'ch-1' } as never],
    })
    getPeriods.mockResolvedValue(periodsResponse({ periods: [], rows: [], series: [] }))

    const { wrapper } = await mountView('/finance/pnl/periods?period=lastMonth')

    expect(wrapper.text()).toContain('За выбранный период операций нет')
    expect(wrapper.find('[data-slot="pnl-periods-table"]').exists()).toBe(false)
  })

  it('показывает состояние отсутствия финансовых данных, когда каналы не подключены', async () => {
    getFreshness.mockResolvedValue({ asOf: '2026-01-05T06:00:00Z', channels: [] })
    getChannels.mockResolvedValue({ items: [] })
    getPeriods.mockResolvedValue(periodsResponse({ periods: [], rows: [], series: [] }))

    const { wrapper } = await mountView('/finance/pnl/periods?period=lastMonth')

    expect(wrapper.text()).toContain('Финансовых данных пока нет')
  })
})
