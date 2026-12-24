/**
 * Значения соответствуют именам членов Backend-перечисления VatType.
 * API сериализует enum'ы строками (JsonStringEnumConverter), поэтому здесь именно
 * строки, а не числа: иначе сравнение со значением из ответа всегда даёт несовпадение.
 */
export const VatType = {
  None: 'None',
  Five: 'Five',
  Seven: 'Seven',
} as const

export type VatType = typeof VatType[keyof typeof VatType]

export interface ApiResponse<T> {
  data: T
  success: boolean
  message?: string
}

export interface ApiError {
  // Машиночитаемый код формата {module}.{resource}.{reason}. Используй для ветвления, не message.
  code: string
  message: string
  status: number
  errors?: Record<string, string[]>
}

export interface Product {
  id: string
  name: string
  purchasePrice: number
  sellingPrice: number
  margin: number
  marginPercentage: number
  createdAt: string
  updatedAt: string
}

export interface CreateProductRequest {
  name: string
  purchasePrice: number
  sellingPrice: number
}

export interface UpdateProductRequest {
  name?: string
  purchasePrice?: number
  sellingPrice?: number
}

export interface HealthStatus {
  status: string
  timestamp: string
  version?: string
}

export interface MetricsResponse {
  uptime: number
  requestsTotal: number
  requestsPerSecond: number
  memoryUsage: number
}

export interface CurrentUser {
  userId: string
  displayName: string | null
  email: string
  tenantId: string
  tenantName: string
  /** Валюта учёта активного тенанта, ISO 4217. */
  currency: string
  /** Часовой пояс активного тенанта, IANA. */
  timeZone: string
  role: string
  tenants: UserTenant[]
  /** Провайдер, через который создан аккаунт: "Local", "YandexID", "GoogleID". */
  identityProvider: string
  /** Можно ли менять пароль: только у локальных аккаунтов с сохранённым хешем. */
  canChangePassword: boolean
  /** Подтверждён ли адрес электронной почты. По нему показывается баннер подтверждения. */
  emailConfirmed: boolean
}

export interface UserTenant {
  tenantId: string
  tenantName: string
  role: string
}

export interface AvailableChannel {
  id: string
  code: string
  displayName: string
  description: string | null
  apiVersion: string
}

export interface Connection {
  id: string
  channelId: string
  templateCode: string
  templateDisplayName: string
  isActive: boolean
  lastSyncAt: string | null
  createdAt: string
  maskedApiKey: string | null
  customerName: string | null
  customerLegalName: string | null
  customerInn: string | null
}

export interface CreateConnectionPayload {
  channelId: string
  systemChannelTemplateCode: string
  apiKey: string
  apiSecret?: string
  settings?: Record<string, string>
}

export interface CreateConnectionResult {
  connectionId: string
  channelId: string
}

/** Состояние карточки каталога: карточка — это маркетплейс, а не созданный канал. */
export type CatalogCardState = 'Available' | 'Provisioning' | 'Connected' | 'Inactive' | 'Failed' | 'CredentialsRejected'

export interface CatalogCard {
  templateCode: string
  displayName: string
  description: string | null
  apiVersion: string | null
  channelId: string | null
  connectionId: string | null
  state: CatalogCardState
  maskedApiKey: string | null
  customerName: string | null
  customerLegalName: string | null
  customerInn: string | null
  clientId: string | null
  lastSyncAt: string | null
}

export interface ConnectChannelPayload {
  apiKey: string
  apiSecret?: string
  settings?: Record<string, string>
}

export interface ConnectChannelResult {
  connectionId: string
  channelId: string
  state: CatalogCardState
}

export interface Channel {
  id: string
  name: string
  code: string | null
  systemChannelTemplateId: string | null
  isCustom: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string | null
}

export interface CreateChannelPayload {
  name: string
  systemChannelTemplateId?: string
  customApiUrl?: string
}

export interface CreateChannelResult {
  id: string
}

export type { ProductItem, ProductStatus, GetProductsResponse, GetProductResponse, ProductDeletionStatusResponse, ProductChannelLink, ChannelProductStatus } from './products'
export { ProductStatus as ProductStatusEnum } from './products'
export type { ProductImportJob, ProductImportCreateResponse, GetProductImportsResponse, StartProductImportRequest, ProductImportJobType, ProductImportSortKey } from './productImports'
export { ProductImportStatus, PRODUCTS_IMPORT_JOB_TYPE, OZON_PRODUCTS_IMPORT_JOB_TYPE, PRODUCT_IMPORT_SORT_KEYS, isProductImportSortKey } from './productImports'
export type { SyncStreamState, SyncStreamStatus, SyncStatusResponse } from './syncStatus'
