export type PnlExpenseSource = 'Manual' | 'WbReport' | 'OzonAccrual'
export type PnlExpenseDirection = 'Income' | 'Expense'

export interface PnlExpenseCategory {
  id: string
  code: string
  name: string
  isSystem: boolean
  sortOrder: number
}

export interface PnlExpenseCategoryListResponse {
  items: PnlExpenseCategory[]
}

export interface PnlExpenseEntry {
  id: string
  categoryId: string
  categoryName: string
  channelId: string | null
  amount: number
  direction: PnlExpenseDirection
  currency: string
  documentDate: string
  periodFrom: string
  periodTo: string
  source: PnlExpenseSource
  unitNumber: string | null
  description: string | null
  amountInRange: number
  createdAt: string
  updatedAt: string | null
}

export interface PnlExpenseListResponse {
  items: PnlExpenseEntry[]
  totalAmount: number
  totalCount: number
  page: number
  pageSize: number
  currency: string
  from: string
  to: string
}

export interface SavePnlExpenseRequest {
  categoryId: string
  channelId?: string | null
  amount: number
  periodFrom: string
  periodTo: string
  documentDate?: string | null
  description?: string | null
}

export interface CreatePnlExpenseCategoryRequest {
  name: string
}

export interface GetPnlExpensesParams {
  from: string
  to: string
  channelId?: string
  categoryId?: string
  page?: number
  pageSize?: number
}
