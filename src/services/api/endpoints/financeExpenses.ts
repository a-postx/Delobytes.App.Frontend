import { axiosInstance } from '../client'
import { requireArrayField } from '../responseShape'
import type {
  CreatePnlExpenseCategoryRequest,
  GetPnlExpensesParams,
  PnlExpenseCategory,
  PnlExpenseCategoryListResponse,
  PnlExpenseEntry,
  PnlExpenseListResponse,
  SavePnlExpenseRequest,
} from '@/types/financeExpenses'

function buildQuery(params: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      query[key] = String(value)
    }
  }

  return query
}

export const financeExpensesApi = {
  getCategories: async (signal?: AbortSignal): Promise<PnlExpenseCategoryListResponse> => {
    const response = await axiosInstance.get<PnlExpenseCategoryListResponse>(
      '/api/finance/expenses/categories',
      { signal },
    )
    return requireArrayField<PnlExpenseCategoryListResponse>(
      response.data,
      'items',
      'категории расходов',
    )
  },

  createCategory: async (payload: CreatePnlExpenseCategoryRequest): Promise<PnlExpenseCategory> => {
    const response = await axiosInstance.post<PnlExpenseCategory>(
      '/api/finance/expenses/categories',
      payload,
    )
    return response.data
  },

  getExpenses: async (
    params: GetPnlExpensesParams,
    signal?: AbortSignal,
  ): Promise<PnlExpenseListResponse> => {
    const response = await axiosInstance.get<PnlExpenseListResponse>('/api/finance/expenses', {
      signal,
      params: buildQuery({
        from: params.from,
        to: params.to,
        channelId: params.channelId,
        categoryId: params.categoryId,
        page: params.page,
        pageSize: params.pageSize,
      }),
    })
    return requireArrayField<PnlExpenseListResponse>(response.data, 'items', 'расходы периода')
  },

  createExpense: async (payload: SavePnlExpenseRequest): Promise<PnlExpenseEntry> => {
    const response = await axiosInstance.post<PnlExpenseEntry>('/api/finance/expenses', payload)
    return response.data
  },

  updateExpense: async (id: string, payload: SavePnlExpenseRequest): Promise<PnlExpenseEntry> => {
    const response = await axiosInstance.put<PnlExpenseEntry>(
      `/api/finance/expenses/${encodeURIComponent(id)}`,
      payload,
    )
    return response.data
  },

  deleteExpense: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/finance/expenses/${encodeURIComponent(id)}`)
  },
}
