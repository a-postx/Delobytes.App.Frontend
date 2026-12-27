import { axiosInstance } from '../client'

export type BillingSubscriptionStatus = 'Active' | 'Suspended' | 'Expired'
export type BillingInvoiceStatus = 'Issued' | 'Paid' | 'Canceled'
export type BillingDocumentKind = 'invoice' | 'act'

export interface BillingPlanLimits {
  maxConnections: number | null
  maxUsers: number | null
  maxSkus: number | null
  maxOrdersPerPeriod: number | null
  maxBackgroundJobsParallelism: number
}

export interface BillingPlanResponse {
  planCode: string
  planName: string
  planIsPublic: boolean
  price: number
  currency: string
  billingPeriodMonths: number
  assignmentSource: string
  assignedAt: string
  status: BillingSubscriptionStatus
  periodStart: string | null
  periodEnd: string | null
  hasServiceAccess: boolean
  limits: BillingPlanLimits
}

export interface BillingUsageMetric {
  used: number
  limit: number | null
  isOverLimit: boolean
}

export interface BillingUsageResponse {
  periodStart: string
  periodEnd: string
  connections: BillingUsageMetric
  users: BillingUsageMetric
  skus: BillingUsageMetric
  orders: BillingUsageMetric
}

export interface BillingPlanCatalogItem {
  code: string
  name: string
  description: string | null
  price: number
  currency: string
  billingPeriodMonths: number
  limits: BillingPlanLimits
}

export interface BillingPlansResponse {
  items: BillingPlanCatalogItem[]
}

export interface BillingInvoice {
  id: string
  number: string
  status: BillingInvoiceStatus
  planCode: string
  planName: string
  periodMonths: number
  unitPrice: number
  amount: number
  vatRatePercent: number
  vatAmount: number
  currency: string
  issuedAt: string
  dueAt: string
  paidAt: string | null
  canceledAt: string | null
  isOverdue: boolean
}

export interface BillingInvoicesResponse {
  items: BillingInvoice[]
}

export interface CreateInvoiceRequest {
  planCode: string
}

export const billingApi = {
  getPlan: async (): Promise<BillingPlanResponse> => {
    const response = await axiosInstance.get<BillingPlanResponse>('/api/billing/plan')
    return response.data
  },

  getUsage: async (): Promise<BillingUsageResponse> => {
    const response = await axiosInstance.get<BillingUsageResponse>('/api/billing/usage')
    return response.data
  },

  getPlans: async (): Promise<BillingPlansResponse> => {
    const response = await axiosInstance.get<BillingPlansResponse>('/api/billing/plans')
    return response.data
  },

  getInvoices: async (): Promise<BillingInvoicesResponse> => {
    const response = await axiosInstance.get<BillingInvoicesResponse>('/api/billing/invoices')
    return response.data
  },

  createInvoice: async (planCode: string): Promise<BillingInvoice> => {
    const response = await axiosInstance.post<BillingInvoice>(
      '/api/billing/invoices',
      { planCode } as CreateInvoiceRequest,
    )
    return response.data
  },

  cancelInvoice: async (invoiceId: string): Promise<BillingInvoice> => {
    const response = await axiosInstance.post<BillingInvoice>(
      `/api/billing/invoices/${invoiceId}/cancel`,
    )
    return response.data
  },

  getInvoiceDocument: async (invoiceId: string, kind: BillingDocumentKind): Promise<string> => {
    const response = await axiosInstance.get<string>(
      `/api/billing/invoices/${invoiceId}/documents/${kind}`,
      {
        responseType: 'text',
        headers: { Accept: 'text/html' },
      },
    )
    return response.data
  },
}
