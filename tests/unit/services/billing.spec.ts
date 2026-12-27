import { beforeEach, describe, expect, it, vi } from 'vitest'
import { billingApi } from '@/services/api/endpoints/billing'
import { axiosInstance } from '@/services/api/client'

vi.mock('@/services/api/client', () => ({
  axiosInstance: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

describe('billingApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads current plan from GET /api/billing/plan', async () => {
    const plan = { planCode: 'free', planName: 'Бесплатный' }
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: plan })

    const result = await billingApi.getPlan()

    expect(axiosInstance.get).toHaveBeenCalledWith('/api/billing/plan')
    expect(result).toEqual(plan)
  })

  it('loads usage from GET /api/billing/usage', async () => {
    const usage = { periodStart: '2026-12-01T00:00:00Z' }
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: usage })

    const result = await billingApi.getUsage()

    expect(axiosInstance.get).toHaveBeenCalledWith('/api/billing/usage')
    expect(result).toEqual(usage)
  })

  it('loads public plans from GET /api/billing/plans', async () => {
    const plans = { items: [] }
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: plans })

    const result = await billingApi.getPlans()

    expect(axiosInstance.get).toHaveBeenCalledWith('/api/billing/plans')
    expect(result).toEqual(plans)
  })

  it('loads invoices from GET /api/billing/invoices', async () => {
    const invoices = { items: [] }
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: invoices })

    const result = await billingApi.getInvoices()

    expect(axiosInstance.get).toHaveBeenCalledWith('/api/billing/invoices')
    expect(result).toEqual(invoices)
  })

  it('creates an invoice with POST /api/billing/invoices and planCode body', async () => {
    const invoice = { id: 'inv-1', number: 'СЧ-2026-00001' }
    vi.mocked(axiosInstance.post).mockResolvedValue({ data: invoice })

    const result = await billingApi.createInvoice('standard')

    expect(axiosInstance.post).toHaveBeenCalledWith(
      '/api/billing/invoices',
      { planCode: 'standard' },
    )
    expect(result).toEqual(invoice)
  })

  it('cancels an invoice with POST /api/billing/invoices/:id/cancel', async () => {
    const invoice = { id: 'inv-1', status: 'Canceled' }
    vi.mocked(axiosInstance.post).mockResolvedValue({ data: invoice })

    const result = await billingApi.cancelInvoice('inv-1')

    expect(axiosInstance.post).toHaveBeenCalledWith('/api/billing/invoices/inv-1/cancel')
    expect(result).toEqual(invoice)
  })

  it('loads invoice document as text HTML', async () => {
    vi.mocked(axiosInstance.get).mockResolvedValue({ data: '<html>Счёт</html>' })

    const result = await billingApi.getInvoiceDocument('inv-1', 'invoice')

    expect(axiosInstance.get).toHaveBeenCalledWith(
      '/api/billing/invoices/inv-1/documents/invoice',
      {
        responseType: 'text',
        headers: { Accept: 'text/html' },
      },
    )
    expect(result).toBe('<html>Счёт</html>')
  })

  it('propagates API errors', async () => {
    const error = {
      response: {
        status: 409,
        data: { code: 'billing.invoice.open_exists', message: 'Уже есть открытый счёт' },
      },
    }
    vi.mocked(axiosInstance.post).mockRejectedValue(error)

    await expect(billingApi.createInvoice('standard')).rejects.toEqual(error)
  })
})
