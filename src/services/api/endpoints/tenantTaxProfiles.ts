import { axiosInstance } from '../client'
import { requireItems } from '../responseShape'
import type { VatType } from '@/types'

export const TaxRegime = {
  UsnIncome: 'UsnIncome',
} as const

export type TaxRegime = typeof TaxRegime[keyof typeof TaxRegime]

export const TAX_REGIME_OPTIONS: { value: TaxRegime; label: string }[] = [
  { value: TaxRegime.UsnIncome, label: 'УСН «Доходы»' },
]

export interface TenantTaxProfileItem {
  id: string
  regime: TaxRegime
  /** Ставка в процентах: 6 — это 6 %, а не доля 0,06. */
  ratePercent: number
  vat: VatType
  /** Дата начала действия, YYYY-MM-DD. */
  validFrom: string
  createdAt: string
}

export interface GetTenantTaxProfilesResponse {
  /** Версии профиля в порядке отображения: от новой к старой. */
  items: TenantTaxProfileItem[]
  /** Версия, действующая сегодня в часовом поясе тенанта; null — ни одна ещё не вступила в силу. */
  activeId: string | null
  /** Последняя назначенная версия (максимальный validFrom), включая будущую. */
  latestId: string | null
  /** Минимальная дата начала новой версии, YYYY-MM-DD; null — версий ещё нет. */
  nextValidFrom: string | null
  /** Версия, которую сейчас примет DELETE; null — удалять нечего. */
  deletableId: string | null
}

/**
 * Бэкенд отдаёт активный профиль плоским объектом, а не вложенным `profile`,
 * и сообщает об отсутствии профиля через `found: false` со статусом 200.
 */
export interface GetActiveTenantTaxProfileResponse {
  found: boolean
  id: string
  regime: TaxRegime
  ratePercent: number
  vat: VatType
  validFrom: string
}

export interface CreateTenantTaxProfileRequest {
  regime: TaxRegime
  ratePercent: number
  vat: VatType
  validFrom: string
}

export interface CreateTenantTaxProfileResponse {
  id: string
  conflict: boolean
}

export const tenantTaxProfilesApi = {
  getAll: async (): Promise<GetTenantTaxProfilesResponse> => {
    const response = await axiosInstance.get<GetTenantTaxProfilesResponse>(
      '/api/tenant/tax-profiles'
    )
    return requireItems<GetTenantTaxProfilesResponse>(response.data, 'налоговые профили')
  },

  getActive: async (at?: string): Promise<GetActiveTenantTaxProfileResponse> => {
    const response = await axiosInstance.get<GetActiveTenantTaxProfileResponse>(
      '/api/tenant/tax-profiles/active',
      { params: at ? { at } : undefined }
    )
    return response.data
  },

  create: async (data: CreateTenantTaxProfileRequest): Promise<CreateTenantTaxProfileResponse> => {
    const response = await axiosInstance.post<CreateTenantTaxProfileResponse>(
      '/api/tenant/tax-profiles',
      data
    )
    return response.data
  },

  /**
   * Удаление версии профиля. Отказы приходят кодами в общем конверте ошибок:
   * `identity.tenant_tax_profile.not_found` (404),
   * `identity.tenant_tax_profile.not_latest` и `...already_effective` (409).
   */
  remove: async (id: string): Promise<void> => {
    await axiosInstance.delete(`/api/tenant/tax-profiles/${id}`)
  },
}
