import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import FinanceMarginView from '@/views/finance/FinanceMarginView.vue'
import { channelsApi, financeMarginApi, financePnlApi } from '@/services/api'
import type { MarginDashboardResponse } from '@/types/financeMargin'

vi.mock('@/services/api', () => ({
  channelsApi: { getAll: vi.fn() },
  financePnlApi: { getFreshness: vi.fn() },
  financeMarginApi: { getDashboard: vi.fn() },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({
    currentUser: {
      value: { tenantId: 'tenant-1', timeZone: 'Europe/Samara', currency: 'RUB', name: 'Тест' },
    },
  }),
}))

vi.mock('@/composables/useTenantToday', async () => {
  const { ref } = await import('vue')
  return {
    useTenantToday: () => ({
      timeZone: ref('Europe/Samara'),
      todayIso: () => '2026-12-18',
    }),
  }
})

const getDashboard = vi.mocked(financeMarginApi.getDashboard)
const getFreshness = vi.mocked(financePnlApi.getFreshness)
const getChannels = vi.mocked(channelsApi.getAll)

/** Intl inserts non-breaking spaces: assertions compare the readable form. */
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

const CHANNEL_WB = '11111111-1111-1111-1111-111111111111'
const CHANNEL_OZ = '22222222-2222-2222-2222-222222222222'

function dashboard(overrides: Partial<MarginDashboardResponse> = {}): MarginDashboardResponse {
  return {
    currency: 'RUB',
    hasData: true,
    from: '2026-11-18',
    to: '2026-12-17',
    comparisonFrom: '2026-10-19',
    comparisonTo: '2026-11-17',
    margin: {
      amount: 1284600,
      previousAmount: 1118400,
      deltaPercent: 14.9,
      deltaAmount: 166200,
      contributionMarginPercent: 24.8,
      coveragePercent: 96,
      isComplete: false,
      isPartial: false,
      tax: {
        hasTaxProfile: true,
        estimatedTaxAmount: 74200,
        taxAdjustedMarginAmount: 1210400,
        isComplete: false,
      },
      structure: {
        revenueAmount: 6240000,
        deductionsAmount: 900000,
        deductionsPercent: 14.4,
        withoutCostAmount: 245400,
        withoutCostPercent: 3.9,
        costAmount: 3810000,
        costPercent: 61.1,
        marginAmount: 1284600,
        marginPercent: 20.6,
      },
    },
    channels: [
      {
        channelId: CHANNEL_WB,
        margin: 690400,
        contributionMarginPercent: 26.1,
        coveragePercent: 100,
        isComplete: true,
        sharePercent: 53.7,
      },
      {
        channelId: CHANNEL_OZ,
        margin: 412300,
        contributionMarginPercent: 23.9,
        coveragePercent: 96,
        isComplete: false,
        sharePercent: 32.1,
      },
    ],
    series: {
      horizon: 'Month',
      from: '2026-01-01',
      to: '2026-12-17',
      points: [
        {
          periodStart: '2026-11-01',
          periodEnd: '2026-11-30',
          isPartial: false,
          margin: 750000,
          contributionMarginPercent: 25.6,
          coveragePercent: 100,
          isComplete: true,
          channels: [
            { channelId: CHANNEL_WB, margin: 440000 },
            { channelId: CHANNEL_OZ, margin: 185000 },
          ],
        },
        {
          periodStart: '2026-12-01',
          periodEnd: '2026-12-31',
          isPartial: true,
          margin: 780000,
          contributionMarginPercent: 23.9,
          coveragePercent: 92,
          isComplete: false,
          channels: [
            { channelId: CHANNEL_WB, margin: 420000 },
            { channelId: CHANNEL_OZ, margin: 250000 },
          ],
        },
      ],
    },
    ...overrides,
  }
}

function createTestRouter(): Router {
  const stub = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance', name: 'finance-overview', component: stub },
      { path: '/finance/margin', name: 'finance-margin', component: stub },
      { path: '/finance/products', name: 'finance-products', component: stub },
      { path: '/finance/operations', name: 'finance-operations', component: stub },
      { path: '/integrations/sync', name: 'integrations-sync', component: stub },
      { path: '/catalogs/sales-channels', name: 'sales-channels', component: stub },
      { path: '/tenant-settings', name: 'tenant-settings', component: stub },
    ],
  })
}

const chartStub = {
  props: ['step', 'accessibleSteps'],
  emits: ['update:step'],
  template: '<button data-test="step-week" @click="$emit(\'update:step\', \'Week\')">Неделя</button>',
}

async function mountView(url: string): Promise<{ wrapper: VueWrapper; router: Router }> {
  const router = createTestRouter()
  await router.push(url)
  await router.isReady()

  const wrapper = mount(FinanceMarginView, {
    global: {
      plugins: [router],
      stubs: {
        MarginDynamicsChart: chartStub,
        SparklineChart: { template: '<div data-test="sparkline" />' },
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
        id: CHANNEL_WB,
        name: 'Wildberries',
        code: 'wildberries',
        isCustom: false,
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
      },
      {
        id: CHANNEL_OZ,
        name: 'Ozon',
        code: 'ozon',
        isCustom: false,
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z',
      },
    ],
  })
  getFreshness.mockResolvedValue({
    asOf: '2026-12-17T06:00:00Z',
    channels: [
      {
        channelId: CHANNEL_WB,
        lastJobRunId: 'run-1',
        lastBatchAt: '2026-12-17T06:00:00Z',
        lastChangeAt: '2026-12-17T06:00:00Z',
        lastBatchAppended: 10,
        lastBatchDuplicates: 0,
        lastBatchFailed: 0,
      },
    ],
  })
  getDashboard.mockResolvedValue(dashboard())
})

describe('FinanceMarginView', () => {
  it('requests the dashboard for the URL period and renders the three blocks', async () => {
    const { wrapper } = await mountView(
      '/finance/margin?period=custom&from=2026-11-18&to=2026-12-17&step=Month',
    )

    expect(getDashboard).toHaveBeenCalledTimes(1)
    expect(getDashboard.mock.calls[0]?.[0]).toEqual({
      from: '2026-11-18',
      to: '2026-12-17',
      compareFrom: '2026-10-19',
      compareTo: '2026-11-17',
      horizon: 'Month',
      asOf: '2026-12-18',
    })

    const text: string = plain(wrapper.text())
    expect(text).toContain('Маржа')
    expect(text).toContain('1 284 600')
    expect(text).toContain('Покрытие себестоимостью')
    expect(text).toContain('96% выручки')
    expect(text).toContain('3,9%')
    expect(text).toContain('Каналы продаж')
    expect(text).toContain('Wildberries')
    expect(text).toContain('Ozon')
    expect(text).toContain('Итого')
    expect(text).not.toContain('Все каналы')
    expect(wrapper.findAll('[data-test="sparkline"]')).toHaveLength(3)
  })

  it('reloads the dashboard with the next step and keeps it in the URL', async () => {
    const { wrapper, router } = await mountView(
      '/finance/margin?period=custom&from=2026-11-18&to=2026-12-17&step=Month',
    )

    await wrapper.find('[data-test="step-week"]').trigger('click')
    await flushPromises()
    await flushPromises()

    expect(router.currentRoute.value.query.step).toBe('Week')
    expect(getDashboard.mock.calls.at(-1)?.[0]).toMatchObject({ horizon: 'Week' })
  })

  it('picks the default step from the length of the period', async () => {
    await mountView('/finance/margin?period=custom&from=2026-11-18&to=2026-12-17')

    expect(getDashboard.mock.calls.at(-1)?.[0]).toMatchObject({
      from: '2026-11-18',
      to: '2026-12-17',
      horizon: 'Week',
    })
  })

  it('shows the empty-period state when the period has no lines', async () => {
    getDashboard.mockResolvedValue(dashboard({ hasData: false }))

    const { wrapper } = await mountView('/finance/margin?period=lastMonth')

    expect(wrapper.text()).toContain('За выбранный период операций нет')
    expect(wrapper.find('[data-test="step-week"]').exists()).toBe(false)
  })

  it('shows the no-finance-data state when no channel has delivered a report', async () => {
    getFreshness.mockResolvedValue({ asOf: '2026-12-17T06:00:00Z', channels: [] })
    getChannels.mockResolvedValue({ items: [] })
    getDashboard.mockResolvedValue(dashboard({ hasData: false, channels: [] }))

    const { wrapper } = await mountView('/finance/margin?period=lastMonth')

    expect(wrapper.text()).toContain('Финансовых данных пока нет')
    expect(wrapper.find('[data-test="step-week"]').exists()).toBe(false)
  })

  it('reports a failed request and retries it', async () => {
    getDashboard.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Сервер не смог обработать запрос' } },
    })

    const { wrapper } = await mountView('/finance/margin?period=lastMonth')

    const retry = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Повторить'))

    expect(retry).toBeDefined()

    const before: number = getDashboard.mock.calls.length
    await retry?.trigger('click')
    await flushPromises()
    await flushPromises()

    expect(getDashboard.mock.calls.length).toBeGreaterThan(before)
    expect(wrapper.find('[data-test="step-week"]').exists()).toBe(true)
  })
})
