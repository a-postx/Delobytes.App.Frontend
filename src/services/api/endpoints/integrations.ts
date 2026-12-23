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

  /** Задачи импорта карточек одного типа (унифицированный Jobs API, отфильтрованный по типу). */
  getProductImports: async (
    type: ProductImportJobType,
    signal?: AbortSignal,
  ): Promise<GetProductImportsResponse> => {
    const response = await axiosInstance.get<GetProductImportsResponse>('/api/integrations/jobs', {
      params: { type },
      signal,
    })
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
