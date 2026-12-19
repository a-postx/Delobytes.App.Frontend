import { axiosInstance, HEAVY_API_TIMEOUT_MS } from '../client'
import { requireItems, requireObject } from '../responseShape'
import type {
  ProductStatus,
  GetProductsParams,
  GetProductsResponse,
  GetProductResponse,
  GetProductChannelLinksResponse,
  ProductDeletionStatusResponse,
  ProductPhotosResponse,
} from '@/types/products'
import type {
  CreateProductRequest,
  CreateProductResponse,
  UpdateProductRequest,
} from '@/types/products'

export const catalogProductsApi = {
  /**
   * `status` and `params` are both optional, so the pre-paging callers (product work rates,
   * product channel costs) keep calling `getAll()` and receive the full list. Omitted
   * parameters are stripped from the query object: axios would otherwise serialize `undefined`
   * and the backend would see an explicit empty value.
   */
  getAll: async (
    status?: ProductStatus,
    params?: GetProductsParams,
    signal?: AbortSignal,
  ): Promise<GetProductsResponse> => {
    const query: Record<string, string | number | boolean> = {}
    if (status !== undefined) {
      query.status = status
    }
    if (params) {
      if (params.page !== undefined) {
        query.page = params.page
      }
      if (params.pageSize !== undefined) {
        query.pageSize = params.pageSize
      }
      if (params.sortBy !== undefined) {
        query.sortBy = params.sortBy
      }
      if (params.sortDir !== undefined) {
        query.sortDir = params.sortDir
      }
      if (params.includeCounts !== undefined) {
        query.includeCounts = params.includeCounts
      }
      if (params.search !== undefined) {
        query.search = params.search
      }
      if (params.includeWorkRateCoverage !== undefined) {
        query.includeWorkRateCoverage = params.includeWorkRateCoverage
      }
    }
    const response = await axiosInstance.get<GetProductsResponse>('/api/catalogs/products', {
      params: query,
      signal,
    })
    return requireItems<GetProductsResponse>(response.data, 'товары')
  },

  getById: async (id: string, signal?: AbortSignal): Promise<GetProductResponse> => {
    const response = await axiosInstance.get<GetProductResponse>(
      `/api/catalogs/products/${id}`,
      { signal },
    )
    return response.data
  },

  /**
   * Содержимое привязок к каналам: баркоды, фото и габариты карточек, как их отдал канал.
   * Карточка товара этих данных не содержит — вкладка «Каналы продаж» читает их при открытии.
   */
  getChannelLinks: async (id: string, signal?: AbortSignal): Promise<GetProductChannelLinksResponse> => {
    const response = await axiosInstance.get<GetProductChannelLinksResponse>(
      `/api/catalogs/products/${id}/channel-links`,
      { signal },
    )
    return requireItems<GetProductChannelLinksResponse>(response.data, 'каналы продаж товара')
  },

  create: async (data: CreateProductRequest): Promise<CreateProductResponse> => {
    const response = await axiosInstance.post<CreateProductResponse>(
      '/api/catalogs/products',
      data,
    )
    return requireObject<CreateProductResponse>(response.data, 'создание товара')
  },

  update: async (id: string, data: UpdateProductRequest): Promise<void> => {
    await axiosInstance.put(`/api/catalogs/products/${id}`, data)
  },

  uploadPhoto: async (id: string, file: File): Promise<ProductPhotosResponse> => {
    const formData = new FormData()
    formData.append('file', file)
    const response = await axiosInstance.post<ProductPhotosResponse>(
      `/api/catalogs/products/${id}/photos`,
      formData,
      {
        timeout: HEAVY_API_TIMEOUT_MS,
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    )
    return requireObject<ProductPhotosResponse>(response.data, 'загрузка фотографии товара')
  },

  deletePhoto: async (id: string, groupId: string): Promise<ProductPhotosResponse> => {
    const response = await axiosInstance.delete<ProductPhotosResponse>(
      `/api/catalogs/products/${id}/photos/${groupId}`,
    )
    return requireObject<ProductPhotosResponse>(response.data, 'удаление фотографии товара')
  },

  reorderPhotos: async (id: string, groupIds: string[]): Promise<ProductPhotosResponse> => {
    const response = await axiosInstance.put<ProductPhotosResponse>(
      `/api/catalogs/products/${id}/photos/order`,
      { groupIds },
    )
    return requireObject<ProductPhotosResponse>(response.data, 'изменение порядка фотографий товара')
  },

  archive: async (id: string): Promise<void> => {
    await axiosInstance.post(`/api/catalogs/products/${id}/archive`)
  },

  restore: async (id: string): Promise<void> => {
    await axiosInstance.post(`/api/catalogs/products/${id}/restore`)
  },

  requestDeletion: async (id: string): Promise<{ productId: string }> => {
    const response = await axiosInstance.delete<{ productId: string }>(
      `/api/catalogs/products/${id}`,
    )
    return requireObject<{ productId: string }>(response.data, 'запрос удаления товара')
  },

  getDeletionStatus: async (id: string): Promise<ProductDeletionStatusResponse> => {
    const response = await axiosInstance.get<ProductDeletionStatusResponse>(
      `/api/catalogs/products/${id}/deletion-status`,
    )
    return requireObject<ProductDeletionStatusResponse>(response.data, 'статус удаления товара')
  },
}
