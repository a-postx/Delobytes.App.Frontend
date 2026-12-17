import { axiosInstance } from '../client'
import { requireItems } from '../responseShape'
import type { ComponentCategory } from '@/types/bom'

// ---------- Enums ----------

export enum Unit {
  Piece = 'Piece',
  Kg = 'Kg',
  Meter = 'Meter',
  Liter = 'Liter',
  Ml = 'Ml',
  Gram = 'Gram',
}

// ---------- Suppliers ----------

export interface SupplierItem {
  id: string
  inn: string
  name: string
  description?: string
  phone?: string
  email?: string
  isActive: boolean
  createdAt: string
}

/** Счётчики фильтра считаются на сервере по всему отфильтрованному набору, а не по странице. */
export interface SupplierStatusCounts {
  active: number
  inactive: number
  all: number
}

/**
 * Ключи сортировки совпадают с id колонок грида и с белым списком бэкенда.
 * Неизвестное значение бэкенд молча заменяет на сортировку по названию.
 */
export type SupplierSortKey = 'name' | 'inn' | 'createdAt'

export const SUPPLIER_SORT_KEYS: readonly SupplierSortKey[] = ['name', 'inn', 'createdAt']

export function isSupplierSortKey(value: unknown): value is SupplierSortKey {
  return typeof value === 'string' && (SUPPLIER_SORT_KEYS as readonly string[]).includes(value)
}

export interface GetSuppliersParams {
  /** Статус поставщика; отсутствие ключа означает «все поставщики», а не «активные». */
  isActive?: boolean
  /** Регистронезависимая подстрока по названию и ИНН. Пустое значение бэкенд игнорирует. */
  search?: string
  /** Номер страницы, начиная с 1. Без него бэкенд отдаёт первую страницу. */
  page?: number
  pageSize?: number
  sortBy?: SupplierSortKey
  sortDir?: 'asc' | 'desc'
  /** Добавляет `statusCounts`, посчитанные по всему отфильтрованному набору. */
  includeCounts?: boolean
}

export interface GetSuppliersResponse {
  /** Строки запрошенной страницы; бэкенд никогда не отдаёт весь справочник одним ответом. */
  items: SupplierItem[]
  /** Число строк после фильтрации, без учёта разбиения на страницы. */
  totalCount?: number
  page?: number
  pageSize?: number
  statusCounts?: SupplierStatusCounts
}

export interface CreateSupplierRequest {
  inn: string
  name: string
  description?: string
  phone?: string
  email?: string
}

export interface UpdateSupplierRequest {
  inn: string
  name: string
  description?: string
  phone?: string
  email?: string
  isActive: boolean
}

// ---------- Components ----------

export interface ComponentPriceDto {
  id: string
  pricePerUnit: number
  /** Количество единиц компонента, за которое указана цена. Цена за единицу = pricePerUnit / quantity. */
  quantity: number
  supplierId?: string
  supplierName?: string
  /** Короткая подпись поставщика для таблиц; полное имя остаётся в supplierName. */
  supplierShortName?: string
  validFrom: string // YYYY-MM-DD
}

export interface ComponentItem {
  id: string
  name: string
  description?: string
  unit: Unit
  category: ComponentCategory
  activePrice: ComponentPriceDto | null
  isActive: boolean
  createdAt: string
}

/**
 * Счётчики вкладок статуса считаются на сервере по всему отфильтрованному набору,
 * а не по загруженной странице: иначе после включения пагинации они показывали бы
 * числа только для видимых строк.
 */
export interface ComponentStatusCounts {
  active: number
  inactive: number
  all: number
}

/**
 * Ключи сортировки совпадают с id колонок грида и с белым списком бэкенда.
 * Неизвестное значение бэкенд молча заменяет на сортировку по названию.
 */
export type ComponentSortKey = 'name' | 'supplier' | 'validFrom' | 'createdAt'

export const COMPONENT_SORT_KEYS: readonly ComponentSortKey[] = ['name', 'supplier', 'validFrom', 'createdAt']

export function isComponentSortKey(value: unknown): value is ComponentSortKey {
  return typeof value === 'string' && (COMPONENT_SORT_KEYS as readonly string[]).includes(value)
}

export interface GetComponentsParams {
  /** Статус компонента; отсутствие ключа означает «все компоненты», а не «активные». */
  isActive?: boolean
  /** Регистронезависимая подстрока по названию. Пустое значение бэкенд игнорирует. */
  search?: string
  /** Номер страницы, начиная с 1. Без него бэкенд отдаёт первую страницу. */
  page?: number
  pageSize?: number
  sortBy?: ComponentSortKey
  sortDir?: 'asc' | 'desc'
  /** Добавляет `statusCounts`, посчитанные по всему отфильтрованному набору. */
  includeCounts?: boolean
}

export interface GetComponentsResponse {
  /** Строки запрошенной страницы; бэкенд никогда не отдаёт весь каталог одним ответом. */
  items: ComponentItem[]
  /** Число строк после фильтрации, без учёта разбиения на страницы. */
  totalCount?: number
  page?: number
  pageSize?: number
  statusCounts?: ComponentStatusCounts
}

export interface CreateComponentRequest {
  name: string
  description?: string
  unit: Unit
  category?: ComponentCategory
  pricePerUnit: number
  quantity: number
  supplierId?: string
  validFrom: string // YYYY-MM-DD
}

export interface UpdateComponentRequest {
  name: string
  description?: string
  unit: Unit
  category?: ComponentCategory
}

export interface CreateComponentPriceRequest {
  pricePerUnit: number
  quantity: number
  supplierId?: string
  validFrom: string // YYYY-MM-DD
}

// ---------- Channels ----------

export interface ChannelItem {
  id: string
  systemChannelTemplateId?: string
  name: string
  code: string | null
  isCustom: boolean
  isActive: boolean
  createdAt: string
  updatedAt?: string
}

export interface GetChannelsResponse {
  items: ChannelItem[]
}

export interface CreateChannelRequest {
  systemChannelTemplateId?: string
  name: string
  code?: string
  customApiUrl?: string
}

export interface CreateChannelResponse {
  id: string
}

// ---------- Work Rates ----------

export interface WorkRateVersionDto {
  id: string
  dailyWage: number
  validFrom: string // YYYY-MM-DD
}

export interface WorkRateItem {
  id: string
  name: string
  /** Текущая активная версия ставки или null, если активной версии нет. */
  activeVersion: WorkRateVersionDto | null
  isActive: boolean
  createdAt: string
}

/** Счётчики фильтра считаются на сервере по всему отфильтрованному набору, а не по странице. */
export interface WorkRateStatusCounts {
  active: number
  inactive: number
  all: number
}

/**
 * Ключи сортировки совпадают с id колонок грида и с белым списком бэкенда.
 * Неизвестное значение бэкенд молча заменяет на сортировку по названию.
 */
export type WorkRateSortKey = 'name' | 'validFrom' | 'createdAt'

export const WORK_RATE_SORT_KEYS: readonly WorkRateSortKey[] = ['name', 'validFrom', 'createdAt']

export function isWorkRateSortKey(value: unknown): value is WorkRateSortKey {
  return typeof value === 'string' && (WORK_RATE_SORT_KEYS as readonly string[]).includes(value)
}

export interface GetWorkRatesParams {
  /** Статус ставки; отсутствие ключа означает «все ставки», а не «активные». */
  isActive?: boolean
  /** Регистронезависимая подстрока по названию. Пустое значение бэкенд игнорирует. */
  search?: string
  /** Номер страницы, начиная с 1. Без него бэкенд отдаёт первую страницу. */
  page?: number
  pageSize?: number
  sortBy?: WorkRateSortKey
  sortDir?: 'asc' | 'desc'
  /** Добавляет `statusCounts`, посчитанные по всему отфильтрованному набору. */
  includeCounts?: boolean
}

export interface GetWorkRatesResponse {
  /** Строки запрошенной страницы; бэкенд никогда не отдаёт весь справочник одним ответом. */
  items: WorkRateItem[]
  /** Число строк после фильтрации, без учёта разбиения на страницы. */
  totalCount?: number
  page?: number
  pageSize?: number
  statusCounts?: WorkRateStatusCounts
}

export interface CreateWorkRateRequest {
  name: string
  dailyWage: number
  validFrom: string
}

export interface UpdateWorkRateRequest {
  name: string
  isActive: boolean
}

export interface CreateWorkRateVersionRequest {
  dailyWage: number
  validFrom: string // YYYY-MM-DD
}

// ---------- Product Work Rates ----------

/** Lifecycle of one rate version; mirrors the backend ProductWorkRateStatus enum. */
export type ProductWorkRateStatus = 'Active' | 'Superseded' | 'Removed'

export interface ProductWorkRateItem {
  id: string
  productId: string
  /** Название товара версии. Приходит от бэкенда, чтобы списку не требовался резолвер имён на клиенте. */
  productName: string
  productSku: string
  workRateId: string
  /**
   * Название ставки работы, разрешённое на сервере. Список норм не грузит справочник ставок,
   * поэтому подпись строки и диалога берётся отсюда.
   */
  workRateName?: string
  /** Дневная ставка действующей версии ставки; 0, если действующей версии нет. */
  workRateDailyWage?: number
  assemblyRatePerDay: number
  validFrom: string
  status: ProductWorkRateStatus
  /** Первая дата, с которой версия не действует; null, если версия не была снята. */
  removedFrom?: string | null
  createdAt: string
  updatedAt?: string | null
}

/** Счётчики фильтра считают товары, а не версии: страница нарезается по товарам. */
export interface ProductWorkRateStatusCounts {
  active: number
  inactive: number
  all: number
}

export interface GetProductWorkRatesResponse {
  /**
   * Строки запрошенной страницы; без `page` приходит первая страница.
   * Длина не равна `totalCount`, когда у товара больше одной версии.
   */
  items: ProductWorkRateItem[]
  totalCount?: number
  page?: number
  pageSize?: number
  statusCounts?: ProductWorkRateStatusCounts
}

export type ProductWorkRateGroupFilter = 'Active' | 'All' | 'Inactive'

/**
 * Ключи сортировки совпадают с id колонок грида и с белым списком бэкенда.
 * Неизвестное значение бэкенд молча заменяет на сортировку по дате изменения.
 */
export type ProductWorkRateSortKey = 'productName' | 'updatedAt' | 'validFrom'

export const PRODUCT_WORK_RATE_SORT_KEYS: readonly ProductWorkRateSortKey[] = ['productName', 'updatedAt', 'validFrom']

export function isProductWorkRateSortKey(value: unknown): value is ProductWorkRateSortKey {
  return typeof value === 'string' && (PRODUCT_WORK_RATE_SORT_KEYS as readonly string[]).includes(value)
}

export interface GetProductWorkRatesParams {
  /** Регистронезависимая подстрока по названию и SKU товара. Пустое значение бэкенд игнорирует. */
  search?: string
  /** Точный фильтр по товару: переход из карточки себестоимости не смешивает разные артикулы. */
  productId?: string
  status?: ProductWorkRateGroupFilter
  /** 1-based. Отсутствие значения означает первую страницу, а не весь список. */
  page?: number
  pageSize?: number
  sortBy?: ProductWorkRateSortKey
  sortDir?: 'asc' | 'desc'
  includeCounts?: boolean
}

export interface CreateProductWorkRateRequest {
  productId: string
  workRateId: string
  assemblyRatePerDay: number
  validFrom: string
}

/**
 * Корректировка существующей (активной) версии нормы на месте, без создания новой записи.
 * Допустима только пока версия не начала действовать: с её начала норму уже использовал расчёт
 * себестоимости, и перезапись изменила бы закрытую историю.
 * Серверный ответ не содержит токен конкурентности — оптимистическая блокировка через xmin
 * целиком на стороне бэкенда и в контракт не выносится.
 */
export interface UpdateProductWorkRateRequest {
  workRateId: string
  assemblyRatePerDay: number
  validFrom: string
}

// ---------- API objects ----------

export const channelsApi = {
  getAll: async (signal?: AbortSignal): Promise<GetChannelsResponse> => {
    const response = await axiosInstance.get<GetChannelsResponse>('/api/catalogs/channels', {
      signal,
    })
    return requireItems<GetChannelsResponse>(response.data, 'каналы продаж')
  },

  create: async (data: CreateChannelRequest): Promise<CreateChannelResponse> => {
    const response = await axiosInstance.post<CreateChannelResponse>('/api/catalogs/channels', data)
    return response.data
  },

  rename: async (id: string, name: string): Promise<void> => {
    await axiosInstance.patch(`/api/catalogs/channels/${id}`, { name })
  },
}

export const suppliersApi = {
  /**
   * Пагинация обязательна на бэкенде: без `page` приходит первая страница, а не весь справочник.
   * Ключи с `undefined` не попадают в query: axios сериализовал бы их пустой строкой, и бэкенд
   * прочитал бы это как реальный фильтр.
   */
  getAll: async (params?: GetSuppliersParams, signal?: AbortSignal): Promise<GetSuppliersResponse> => {
    const query: Record<string, string | number | boolean> = {}
    if (params) {
      if (params.isActive !== undefined) {
        query.isActive = params.isActive
      }
      if (params.search !== undefined) {
        query.search = params.search
      }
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
    }

    const response = await axiosInstance.get<GetSuppliersResponse>('/api/catalogs/suppliers', {
      params: query,
      signal,
    })
    return requireItems<GetSuppliersResponse>(response.data, 'поставщики')
  },

  create: async (data: CreateSupplierRequest): Promise<SupplierItem> => {
    const response = await axiosInstance.post<SupplierItem>('/api/catalogs/suppliers', data)
    return response.data
  },

  update: async (id: string, data: UpdateSupplierRequest): Promise<void> => {
    await axiosInstance.put(`/api/catalogs/suppliers/${id}`, data)
  },

  delete: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/catalogs/suppliers/${id}`)
  },
}

export const componentsApi = {
  /**
   * Пагинация обязательна на бэкенде: без `page` приходит первая страница, а не весь каталог.
   * Кому нужен полный справочник (BOM-редактор), тот листает страницы по `totalCount`.
   * Ключи с `undefined` не попадают в query: axios сериализовал бы их пустой строкой, и бэкенд
   * прочитал бы это как реальный фильтр.
   */
  getAll: async (params?: GetComponentsParams, signal?: AbortSignal): Promise<GetComponentsResponse> => {
    const query: Record<string, string | number | boolean> = {}
    if (params) {
      if (params.isActive !== undefined) {
        query.isActive = params.isActive
      }
      if (params.search !== undefined) {
        query.search = params.search
      }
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
    }

    const response = await axiosInstance.get<GetComponentsResponse>('/api/catalogs/components', {
      params: query,
      signal,
    })
    return requireItems<GetComponentsResponse>(response.data, 'компоненты')
  },

  create: async (data: CreateComponentRequest): Promise<ComponentItem> => {
    const response = await axiosInstance.post<ComponentItem>('/api/catalogs/components', data)
    return response.data
  },

  update: async (id: string, data: UpdateComponentRequest): Promise<void> => {
    await axiosInstance.put(`/api/catalogs/components/${id}`, data)
  },

  createPrice: async (id: string, data: CreateComponentPriceRequest): Promise<void> => {
    await axiosInstance.post(`/api/catalogs/components/${id}/prices`, data)
  },

  restore: async (id: string): Promise<void> => {
    await axiosInstance.post(`/api/catalogs/components/${id}/restore`)
  },

  delete: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/catalogs/components/${id}`)
  },
}

export const workRatesApi = {
  /**
   * Пагинация обязательна на бэкенде: без `page` приходит первая страница. Ключи с `undefined`
   * не попадают в query: axios сериализовал бы их пустой строкой, и бэкенд прочитал бы это как
   * реальный фильтр.
   */
  getAll: async (params?: GetWorkRatesParams, signal?: AbortSignal): Promise<GetWorkRatesResponse> => {
    const query: Record<string, string | number | boolean> = {}
    if (params) {
      if (params.isActive !== undefined) {
        query.isActive = params.isActive
      }
      if (params.search !== undefined) {
        query.search = params.search
      }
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
    }

    const response = Object.keys(query).length > 0
      ? await axiosInstance.get<GetWorkRatesResponse>('/api/catalogs/work-rates', { params: query, signal })
      : await axiosInstance.get<GetWorkRatesResponse>('/api/catalogs/work-rates', { signal })
    return requireItems<GetWorkRatesResponse>(response.data, 'ставки работ')
  },

  create: async (data: CreateWorkRateRequest): Promise<WorkRateItem> => {
    const response = await axiosInstance.post<WorkRateItem>('/api/catalogs/work-rates', data)
    return response.data
  },

  update: async (id: string, data: UpdateWorkRateRequest): Promise<void> => {
    await axiosInstance.put(`/api/catalogs/work-rates/${id}`, data)
  },

  createVersion: async (id: string, data: CreateWorkRateVersionRequest): Promise<void> => {
    await axiosInstance.post(`/api/catalogs/work-rates/${id}/versions`, data)
  },

  delete: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/catalogs/work-rates/${id}`)
  },
}

export const productWorkRatesApi = {
  /**
   * Отсутствующие поля параметров не попадают в query: axios иначе сериализовал бы `undefined`
   * в пустое значение, и бэкенд прочитал бы его как явный фильтр.
   */
  getAll: async (params?: GetProductWorkRatesParams, signal?: AbortSignal): Promise<GetProductWorkRatesResponse> => {
    const query: Record<string, string | number | boolean> = {}
    if (params) {
      if (params.search !== undefined) {
        query.search = params.search
      }
      if (params.productId !== undefined) {
        query.productId = params.productId
      }
      if (params.status !== undefined) {
        query.status = params.status
      }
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
    }
    const url = '/api/catalogs/product-work-rates'
    // Пустой набор параметров уходит без query: axios сериализовал бы `{}` в пустую строку,
    // и адрес разошёлся бы с вызовом без параметров. Пагинация на бэкенде всё равно применяется.
    const response = Object.keys(query).length > 0
      ? await axiosInstance.get<GetProductWorkRatesResponse>(url, { params: query, signal })
      : await axiosInstance.get<GetProductWorkRatesResponse>(url, { signal })
    return requireItems<GetProductWorkRatesResponse>(response.data, 'нормы выработки')
  },

  getByProduct: async (productId: string): Promise<GetProductWorkRatesResponse> => {
    const response = await axiosInstance.get<GetProductWorkRatesResponse>(
      `/api/catalogs/product-work-rates/by-product/${productId}`,
    )
    return requireItems<GetProductWorkRatesResponse>(response.data, 'нормы выработки товара')
  },

  create: async (data: CreateProductWorkRateRequest): Promise<ProductWorkRateItem> => {
    const response = await axiosInstance.post<ProductWorkRateItem>(
      '/api/catalogs/product-work-rates',
      data,
    )
    return response.data
  },

  /** Исправляет активную версию на месте (PUT), не создавая новую запись истории. */
  update: async (id: string, data: UpdateProductWorkRateRequest): Promise<void> => {
    await axiosInstance.put(`/api/catalogs/product-work-rates/${id}`, data)
  },

  delete: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/catalogs/product-work-rates/${id}`)
  },
}