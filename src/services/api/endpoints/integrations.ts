import type { AxiosError } from 'axios'
import { axiosInstance } from '../client'
import { requireArrayField, requireItems } from '../responseShape'
import type {
  AvailableChannel,
  CatalogCard,
  Connection,
  ConnectChannelPayload,
  ConnectChannelResult,
  ProductImportJob,
  ProductImportCreateResponse,
  GetProductImportsResponse,
  StartProductImportRequest,
  ProductImportJobType,
  ProductImportSortKey,
  ProductImportStatus,
  SyncStatusResponse,
} from '@/types'

interface ChannelsResponse {
  items: AvailableChannel[]
}

interface ConnectionsResponse {
  items: Connection[]
}

interface CatalogResponse {
  items: CatalogCard[]
}

interface ApiErrorResponse {
  message: string
}

export interface GetProductImportsParams {
  /** Типы заданий; пустой список означает все типы, доступные Jobs API. */
  types?: ProductImportJobType[]
  /** Статус задания; отсутствие ключа означает все статусы. */
  status?: ProductImportStatus
  page?: number
  pageSize?: number
  sortBy?: ProductImportSortKey
  sortDir?: 'asc' | 'desc'
}

export const integrationsApi = {
  /** Каталог поддерживаемых системных шаблонов каналов (Wildberries, Ozon, ...). */
  getAvailableChannels: async (): Promise<AvailableChannel[]> => {
    const response = await axiosInstance.get<ChannelsResponse>('/api/integrations/channels')
    return requireItems<ChannelsResponse>(response.data, 'каналы интеграций').items
  },

  getConnections: async (signal?: AbortSignal): Promise<Connection[]> => {
    const response = await axiosInstance.get<ConnectionsResponse>('/api/integrations/connections', {
      signal,
    })
    return requireItems<ConnectionsResponse>(response.data, 'подключения интеграций').items
  },

  /**
   * Каталог подключений: все шаблоны плюс состояние подключения тенанта.
   * Сервер собирает его внутри Integrations, поэтому карточка рисуется даже до появления канала.
   */
  getCatalog: async (): Promise<CatalogCard[]> => {
    const response = await axiosInstance.get<CatalogResponse>('/api/integrations/catalog')
    return requireItems<CatalogResponse>(response.data, 'каталог подключений').items
  },

  /**
   * Подключение маркетплейса по коду шаблона. Канал создаётся на бэкенде асинхронно,
   * поэтому ответ приходит в состоянии Provisioning, а карточка дозагружается поллингом.
   */
  connectChannel: async (
    templateCode: string,
    payload: ConnectChannelPayload,
  ): Promise<ConnectChannelResult> => {
    try {
      const response = await axiosInstance.post<ConnectChannelResult>(
        `/api/integrations/catalog/${encodeURIComponent(templateCode)}/connect`,
        payload,
      )
      return response.data
    } catch (error: unknown) {
      const axiosError = error as AxiosError<ApiErrorResponse>
      const status = axiosError.response?.status
      if (status === 400 || status === 404 || status === 409 || status === 422) {
        const message = axiosError.response?.data?.message ?? 'Ошибка подключения'
        throw { message }
      }
      throw error
    }
  },

  /** Пауза: синхронизация останавливается, ключ и накопленные данные остаются. */
  pauseConnection: async (id: string): Promise<void> => {
    await axiosInstance.post(`/api/integrations/connections/${id}/pause`)
  },

  /** Возобновление без повторного ввода ключа. */
  resumeConnection: async (id: string): Promise<void> => {
    await axiosInstance.post(`/api/integrations/connections/${id}/resume`)
  },

  /**
   * Запуск импорта карточек из выбранного подключения.
   * Унифицированный Jobs API: POST /api/integrations/jobs/{type}, где type — ProductImportJobType
   * (products-import для Wildberries, ozon-products-import для Ozon).
   */
  createProductImport: async (
    type: ProductImportJobType,
    payload: StartProductImportRequest,
  ): Promise<ProductImportCreateResponse> => {
    try {
      const response = await axiosInstance.post<ProductImportCreateResponse>(
        `/api/integrations/jobs/${type}`,
        payload,
      )
      return response.data
    } catch (error: unknown) {
      const axiosError = error as AxiosError<ApiErrorResponse>
      const status = axiosError.response?.status
      if (status === 400 || status === 404 || status === 409) {
        const message = axiosError.response?.data?.message ?? 'Ошибка запуска импорта'
        throw { message }
      }
      throw error
    }
  },

  /** Сводка синхронизации по всем подключениям и типам задач: свежесть, статус, расписание. */
  getSyncStatus: async (signal?: AbortSignal): Promise<SyncStatusResponse> => {
    const response = await axiosInstance.get<SyncStatusResponse>('/api/integrations/sync-status', {
      signal,
    })
    return requireArrayField<SyncStatusResponse>(response.data, 'streams', 'статус синхронизации')
  },

  /** История запусков всех типов задач (унифицированный Jobs API). */
  getJobs: async (
    params: { page?: number; pageSize?: number } = {},
    signal?: AbortSignal,
  ): Promise<GetProductImportsResponse> => {
    const response = await axiosInstance.get<GetProductImportsResponse>('/api/integrations/jobs', {
      signal,
      params,
    })
    return response.data
  },

  /**
   * Задачи импорта карточек (унифицированный Jobs API). Сервер всегда режет ответ на страницы:
   * без явных `page`/`pageSize` приходит первая страница, а не вся история.
   */
  getProductImports: async (
    params: GetProductImportsParams = {},
    signal?: AbortSignal,
  ): Promise<GetProductImportsResponse> => {
    const query: URLSearchParams = new URLSearchParams()

    for (const type of params.types ?? []) {
      query.append('types', type)
    }

    if (params.status !== undefined) {
      query.set('status', params.status)
    }
    if (params.page !== undefined) {
      query.set('page', String(params.page))
    }
    if (params.pageSize !== undefined) {
      query.set('pageSize', String(params.pageSize))
    }
    if (params.sortBy !== undefined) {
      query.set('sortBy', params.sortBy)
    }
    if (params.sortDir !== undefined) {
      query.set('sortDir', params.sortDir)
    }

    const queryString: string = query.toString()
    const url: string = queryString.length > 0
      ? `/api/integrations/jobs?${queryString}`
      : '/api/integrations/jobs'
    const response = await axiosInstance.get<GetProductImportsResponse>(url, { signal })
    return response.data
  },

  /** Получить детали задачи импорта по идентификатору. */
  getProductImport: async (id: string): Promise<ProductImportJob> => {
    const response = await axiosInstance.get<ProductImportJob>(`/api/integrations/jobs/${id}`)
    return response.data
  },

  /** Отменить задачу импорта. */
  cancelProductImport: async (id: string): Promise<void> => {
    try {
      await axiosInstance.delete(`/api/integrations/jobs/${id}/cancel`)
    } catch (error: unknown) {
      const axiosError = error as AxiosError<ApiErrorResponse>
      const status = axiosError.response?.status
      if (status === 404 || status === 409) {
        const message = axiosError.response?.data?.message ?? 'Ошибка отмены импорта'
        throw { message }
      }
      throw error
    }
  },
}
