import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import BillingView from '@/views/BillingView.vue'
import { billingApi } from '@/services/api'
import type {
  BillingInvoice,
  BillingPlanCatalogItem,
  BillingPlanResponse,
  BillingUsageResponse,
} from '@/services/api'

const permissionsState = vi.hoisted(() => ({ isAdministrator: true }))

vi.mock('@/composables/usePermissions', async () => {
  const { computed } = await import('vue')

  return {
    usePermissions: () => ({
      isAdministrator: computed(() => permissionsState.isAdministrator),
    }),
  }
})

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual<typeof import('@/services/api')>()

  return {
    ...actual,
    billingApi: {
      getPlan: vi.fn(),
      getUsage: vi.fn(),
      getPlans: vi.fn(),
      getInvoices: vi.fn(),
      createInvoice: vi.fn(),
      cancelInvoice: vi.fn(),
      getInvoiceDocument: vi.fn(),
    },
  }
})

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const getPlan = vi.mocked(billingApi.getPlan)
const getUsage = vi.mocked(billingApi.getUsage)
const getPlans = vi.mocked(billingApi.getPlans)
const getInvoices = vi.mocked(billingApi.getInvoices)
const createInvoice = vi.mocked(billingApi.createInvoice)
const cancelInvoice = vi.mocked(billingApi.cancelInvoice)
const getInvoiceDocument = vi.mocked(billingApi.getInvoiceDocument)

function buildPlan(overrides: Partial<BillingPlanResponse> = {}): BillingPlanResponse {
  return {
    planCode: 'free',
    planName: 'Бесплатный',
    planIsPublic: true,
    price: 0,
    currency: 'RUB',
    billingPeriodMonths: 1,
    assignmentSource: 'Default',
    assignedAt: '2026-12-01T00:00:00Z',
    status: 'Active',
    periodStart: null,
    periodEnd: null,
    hasServiceAccess: true,
    limits: {
      maxConnections: 1,
      maxUsers: 1,
      maxSkus: 10,
      maxOrdersPerPeriod: 200,
      maxBackgroundJobsParallelism: 1,
    },
    ...overrides,
  }
}

function buildUsage(overrides: Partial<BillingUsageResponse> = {}): BillingUsageResponse {
  return {
    periodStart: '2026-12-01T00:00:00Z',
    periodEnd: '2027-01-01T00:00:00Z',
    connections: { used: 2, limit: 100, isOverLimit: false },
    users: { used: 3, limit: 100, isOverLimit: false },
    skus: { used: 15, limit: 100000, isOverLimit: false },
    orders: { used: 50, limit: 1000000, isOverLimit: false },
    ...overrides,
  }
}

function buildCatalogPlan(overrides: Partial<BillingPlanCatalogItem> = {}): BillingPlanCatalogItem {
  return {
    code: 'standard',
    name: 'Бизнес',
    description: 'Тариф для организации',
    price: 9900,
    currency: 'RUB',
    billingPeriodMonths: 1,
    limits: {
      maxConnections: 10,
      maxUsers: 10,
      maxSkus: 50000,
      maxOrdersPerPeriod: 200000,
      maxBackgroundJobsParallelism: 2,
    },
    ...overrides,
  }
}

function buildInvoice(overrides: Partial<BillingInvoice> = {}): BillingInvoice {
  return {
    id: 'invoice-1',
    number: 'СЧ-2026-00001',
    status: 'Issued',
    planCode: 'standard',
    planName: 'Бизнес',
    periodMonths: 1,
    unitPrice: 9900,
    amount: 9900,
    vatRatePercent: 20,
    vatAmount: 1650,
    currency: 'RUB',
    issuedAt: '2026-12-27T10:00:00Z',
    dueAt: '2027-01-03T10:00:00Z',
    paidAt: null,
    canceledAt: null,
    isOverdue: false,
    ...overrides,
  }
}

function setupDefaultData(): void {
  getPlan.mockResolvedValue(buildPlan())
  getUsage.mockResolvedValue(buildUsage())
  getPlans.mockResolvedValue({ items: [buildCatalogPlan()] })
  getInvoices.mockResolvedValue({
    items: [
      buildInvoice(),
      buildInvoice({
        id: 'invoice-2',
        number: 'СЧ-2026-00002',
        status: 'Paid',
        paidAt: '2026-12-28T10:00:00Z',
      }),
    ],
  })
}

function mountView(): VueWrapper {
  return mount(BillingView)
}

describe('BillingView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    permissionsState.isAdministrator = true
  })

  it('loads and renders current plan, usage, plans and invoices', async () => {
    setupDefaultData()

    const wrapper = mountView()
    await flushPromises()

    expect(getPlan).toHaveBeenCalledOnce()
    expect(getUsage).toHaveBeenCalledOnce()
    expect(getPlans).toHaveBeenCalledOnce()
    expect(getInvoices).toHaveBeenCalledOnce()

    expect(wrapper.text()).toContain('Биллинг и тариф')
    expect(wrapper.get('[data-testid="current-plan-card"]').text()).toContain('Бесплатный')
    expect(wrapper.get('[data-testid="current-plan-card"]').text()).toContain('без ограничения по времени')
    expect(wrapper.get('[data-testid="current-plan-card"]').text()).not.toContain('пробн')
    expect(wrapper.get('[data-testid="subscription-status"]').text()).toBe('Активна')
    expect(wrapper.get('[data-testid="usage-card"]').text()).toContain('2 / 100')
    expect(wrapper.get('[data-testid="plans-card"]').text()).toContain('Бизнес')
    expect(wrapper.findAll('.invoice-row')).toHaveLength(2)
  })

  it('shows inactive subscription banner and hides access warning when subscription is active', async () => {
    setupDefaultData()
    const activeWrapper = mountView()
    await flushPromises()
    expect(activeWrapper.find('[data-testid="subscription-inactive-banner"]').exists()).toBe(false)

    vi.clearAllMocks()
    getPlan.mockResolvedValue(buildPlan({
      status: 'Suspended',
      hasServiceAccess: false,
    }))
    getUsage.mockResolvedValue(buildUsage())
    getPlans.mockResolvedValue({ items: [buildCatalogPlan()] })
    getInvoices.mockResolvedValue({ items: [] })

    const suspendedWrapper = mountView()
    await flushPromises()

    expect(suspendedWrapper.get('[data-testid="subscription-inactive-banner"]').text())
      .toContain('Доступ к сервису приостановлен')
    expect(suspendedWrapper.get('[data-testid="subscription-status"]').text()).toBe('Приостановлена')
  })

  it('shows over-limit warning without stopping metrics rendering', async () => {
    setupDefaultData()
    getUsage.mockResolvedValue(buildUsage({
      users: { used: 101, limit: 100, isOverLimit: true },
    }))

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="over-limit-warning"]').text()).toContain('Работа сервиса не останавливается')
    expect(wrapper.findAll('[data-testid="over-limit-badge"]')).toHaveLength(1)
    expect(wrapper.get('.usage-metric:nth-child(2)').text()).toContain('101 / 100')
  })

  it('creates an invoice for administrator and reloads the page', async () => {
    setupDefaultData()
    getInvoices.mockResolvedValue({
      items: [buildInvoice({ status: 'Paid', paidAt: '2026-12-28T10:00:00Z' })],
    })
    createInvoice.mockResolvedValue(buildInvoice())

    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="create-invoice-button"]').trigger('click')
    await flushPromises()

    expect(createInvoice).toHaveBeenCalledWith('standard')
    expect(getPlan).toHaveBeenCalledTimes(2)
  })

  it('disables invoice creation when an open invoice exists', async () => {
    setupDefaultData()

    const wrapper = mountView()
    await flushPromises()

    const button = wrapper.get('[data-testid="create-invoice-button"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="plans-card"]').text()).toContain('Сначала оплатите или отмените открытый счёт')
  })

  it('hides create and cancel actions for non-administrator while keeping document download', async () => {
    permissionsState.isAdministrator = false
    setupDefaultData()

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="create-invoice-button"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cancel-invoice-button"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="download-invoice-button"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="download-act-button"]')).toHaveLength(1)
  })

  it('cancels an issued invoice and reloads the page', async () => {
    setupDefaultData()
    cancelInvoice.mockResolvedValue(buildInvoice({ status: 'Canceled' }))

    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="cancel-invoice-button"]').trigger('click')
    await flushPromises()

    expect(cancelInvoice).toHaveBeenCalledWith('invoice-1')
    expect(getPlan).toHaveBeenCalledTimes(2)
  })

  it('downloads invoice and act documents via API', async () => {
    setupDefaultData()
    getInvoiceDocument.mockResolvedValue('<html></html>')
    const createObjectUrl = vi.fn(() => 'blob:test')
    const revokeObjectUrl = vi.fn()
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrl,
      revokeObjectURL: revokeObjectUrl,
    })
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="download-invoice-button"]').trigger('click')
    await flushPromises()
    expect(getInvoiceDocument).toHaveBeenCalledWith('invoice-1', 'invoice')

    await wrapper.get('[data-testid="download-act-button"]').trigger('click')
    await flushPromises()
    expect(getInvoiceDocument).toHaveBeenCalledWith('invoice-2', 'act')
    expect(clickSpy).toHaveBeenCalledTimes(2)
    expect(revokeObjectUrl).toHaveBeenCalledTimes(2)
    clickSpy.mockRestore()
    vi.unstubAllGlobals()
  })

  it('shows error state when initial loading fails', async () => {
    getPlan.mockRejectedValue(new Error('Network error'))
    getUsage.mockResolvedValue(buildUsage())
    getPlans.mockResolvedValue({ items: [] })
    getInvoices.mockResolvedValue({ items: [] })

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Нет связи с сервером')
    expect(wrapper.text()).toContain('Повторить')
    expect(wrapper.find('[data-testid="current-plan-card"]').exists()).toBe(false)
  })
})
