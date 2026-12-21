/**
 * Product lifecycle status matching backend ProductStatus enum.
 * Backend serializes enums as strings, so we use string values here.
 */
export enum ProductStatus {
  Active = 'Active',
  Archived = 'Archived',
  DeletionPending = 'DeletionPending',
  Deleted = 'Deleted',
  DeletionFailed = 'DeletionFailed',
}

export interface ProductBarcode {
  id?: string
  value: string
  type?: string
  isDefault: boolean
}

export interface PackingUnit {
  lengthCm: number
  widthCm: number
  heightCm: number
  weightKg?: number
}

export interface ProductPhoto {
  id: string
  /** Идентификатор логического фото, общий для его вариантов размера. */
  groupId: string
  displayOrder: number
  sizeVariant: string
  url: string
  width?: number
  height?: number
}

/** Ответ эндпоинтов управления канонической галереей товара. */
export interface ProductPhotosResponse {
  photos: ProductPhoto[]
}

/** Баркод, который канал сообщает для своей карточки. Тип — тип канала, не символика. */
export interface ChannelProductBarcode {
  value: string
  type?: string | null
}

/** Фотография собственной галереи карточки канала. */
export interface ProductChannelPhoto {
  displayOrder: number
  sizeVariant: string
  url: string
}

/**
 * Статус карточки в канале, нормализованный бэкендом по разным маркетплейсам.
 * Отличается от `isActive`: `isActive` отвечает за присутствие карточки в каталоге канала,
 * а `status` — что с ней там происходит (продаётся, в архиве, в корзине и т.д.).
 */
export enum ChannelProductStatus {
  Unknown = 'Unknown',
  Active = 'Active',
  Archived = 'Archived',
  Trashed = 'Trashed',
  Unavailable = 'Unavailable',
}

export interface ProductChannelLink {
  channelId: string
  channelName: string
  channelCode: string | null
  /** Артикул карточки в маркетплейсе: `nmID` для Wildberries, `sku` для Ozon. */
  externalProductId: string
  /** Артикул продавца: `vendorCode` для Wildberries, `offer_id` для Ozon. */
  externalSku?: string | null
  /** Карточка существует в каталоге канала (не удалена окончательно). */
  isActive: boolean
  /** Статус карточки в канале; отсутствует в старых ответах и читается как `Unknown`. */
  status?: ChannelProductStatus | null
  /** Статус в исходном виде, как его сообщил канал — для подсказки, не для логики. */
  externalStatus?: string | null
  /** Название карточки в том виде, в каком его отдал маркетплейс. */
  name?: string | null
  description?: string | null
  /**
   * Габариты карточки по данным канала. `null` означает, что канал не сообщил полный набор
   * измерений, — это не ноль и не нулевая посылка.
   */
  packingUnit?: PackingUnit | null
  /**
   * Баркоды канала для этой карточки. `undefined`/`null` — коллекция не загружена
   * (список товаров её не запрашивает), пустой массив — канал не сообщил ни одного.
   */
  barcodes?: ChannelProductBarcode[] | null
  /** Фотографии карточки, упорядочены по displayOrder; `null` — коллекция не загружена. */
  photos?: ProductChannelPhoto[] | null
  lastSyncedAt?: string | null
}

export interface ProductItem {
  id: string
  /** Внутренний код товара, присваивается нумератором тенанта и не редактируется. */
  code: string
  sku: string
  name: string
  description?: string
  status: ProductStatus
  createdAt: string
  updatedAt?: string
  archivedAt?: string
  deletionRequestedAt?: string
  deletedAt?: string
  creationSource: string
  /**
   * Канонические баркоды товара. Список товаров их не запрашивает и не возвращает —
   * баркоды приходят только в ответе карточки (`GetProductResponse`).
   */
  barcodes?: ProductBarcode[]
  packingUnit?: PackingUnit
  photos?: ProductPhoto[]
  channelLinks?: ProductChannelLink[]
  /**
   * true, когда у товара есть хотя бы одна активная норма выработки.
   * Заполняется только при `includeWorkRateCoverage` — подзапрос не нужен основной выдаче каталога.
   */
  hasActiveWorkRate?: boolean
}

/**
 * Per-status totals computed by the backend over the whole (unpaged) result set.
 * Present only when the request asked for counts, so the status tabs stay correct
 * while the list itself is paged.
 */
export interface ProductStatusCounts {
  active: number
  archived: number
  all: number
}

/**
 * `items` holds either a single page or the full list, depending on whether `page` was
 * requested. The remaining fields are additive: callers that do not paginate (product work
 * rates, channel costs) simply ignore them.
 */
export interface GetProductsResponse {
  items: ProductItem[]
  totalCount?: number
  page?: number
  pageSize?: number
  statusCounts?: ProductStatusCounts
}

/**
 * Ключи сортировки, которые принимает эндпоинт товаров. Бэкенд сверяет их с тем же фиксированным
 * списком; всё неизвестное сортируется по `name`, поэтому колонка «Код» передаёт `code`.
 */
export type ProductSortKey = 'code' | 'sku' | 'status' | 'createdAt' | 'updatedAt'

export const PRODUCT_SORT_KEYS: readonly ProductSortKey[] = ['code', 'sku', 'status', 'createdAt', 'updatedAt']

/**
 * Проверка значения на {@link ProductSortKey}. Грид отдаёт id колонок простыми строками,
 * поэтому перед сужением строки до ключа сортировки нужна проверка во время выполнения.
 */
export function isProductSortKey(value: unknown): value is ProductSortKey {
  return typeof value === 'string' && (PRODUCT_SORT_KEYS as readonly string[]).includes(value)
}

export interface GetProductsParams {
  page?: number
  pageSize?: number
  sortBy?: ProductSortKey
  sortDir?: 'asc' | 'desc'
  includeCounts?: boolean
  /** Регистронезависимая подстрока по `Code`, `Name` и `Sku`. Пустое значение бэкенд игнорирует. */
  search?: string
  /**
   * Добавляет `hasActiveWorkRate` каждому товару. Флаг опциональный: лишний подзапрос нужен только
   * тому, кто показывает признак покрытия нормами.
   */
  includeWorkRateCoverage?: boolean
}

export interface GetProductResponse {
  id: string
  code: string
  sku: string
  name: string
  description?: string
  status: ProductStatus
  createdAt: string
  updatedAt?: string
  archivedAt?: string
  deletionRequestedAt?: string
  deletedAt?: string
  creationSource: string
  barcodes?: ProductBarcode[]
  packingUnit?: PackingUnit
  photos?: ProductPhoto[]
  /**
   * Идентичность привязок к каналам: канал, внешний артикул, активность. Содержимое карточки
   * канала (баркоды, фото, габариты) в карточке товара не загружается — его читает вкладка
   * «Каналы продаж» отдельным запросом. `null` в этих полях означает «не загружено».
   */
  channelLinks?: ProductChannelLink[]
}

/** Ответ `GET /api/catalogs/products/{id}/channel-links` — содержимое привязок к каналам. */
export interface GetProductChannelLinksResponse {
  items: ProductChannelLink[]
}

export interface CreateProductRequest {
  sku: string
  name: string
  description?: string
  barcodes?: ProductBarcode[]
  packingUnit?: PackingUnit
}

export interface CreateProductResponse {
  id: string
  /** Код, присвоенный нумератором. Опционален: старый ответ без него остаётся валидным. */
  code?: string
}

/**
 * Частичное обновление товара: пропущенное поле бэкенд не трогает.
 *
 * Канонические поля (`name`, `description`, `barcodes`) редактируются всегда — импорт пишет их
 * только при создании товара. `sku` по-прежнему уходит лишь при изменении: сервер считает
 * отсутствие поля «не менять», а пустую строку — ошибкой. `packingUnit` уходит только с полным
 * набором измерений, иначе отсутствие габаритов трактуется как «неизвестно», а не как ноль.
 * `description` намеренно не чистится через `null`: пустая строка очищает поле.
 */
export interface UpdateProductRequest {
  sku?: string
  name?: string
  description?: string
  barcodes?: ProductBarcode[]
  packingUnit?: PackingUnit
}

export interface ProductDeletionStatusResponse {
  productId: string
  status: ProductStatus
  deletionRequestedAt?: string
  deletedAt?: string
  statusMessage: string
}
