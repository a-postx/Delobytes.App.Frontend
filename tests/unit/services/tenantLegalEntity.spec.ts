import { describe, it, expect, vi, beforeEach } from 'vitest'
import { tenantLegalEntityApi } from '@/services/api/endpoints/tenantLegalEntity'
import type {
  GetTenantLegalEntityResponse,
  UpdateTenantLegalEntityRequest,
} from '@/services/api/endpoints/tenantLegalEntity'
import { axiosInstance } from '@/services/api/client'

vi.mock('@/services/api/client', () => ({
  axiosInstance: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}))

const buildResponse = (
  overrides: Partial<GetTenantLegalEntityResponse> = {},
): GetTenantLegalEntityResponse => ({
  tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd',
  legalName: null,
  inn: null,
  kpp: null,
  ogrn: null,
  ogrnip: null,
  legalAddress: null,
  ...overrides,
})

const buildPayload = (): UpdateTenantLegalEntityRequest => ({
  legalName: 'ООО «Ромашка»',
  inn: '7712345671',
  kpp: '770101001',
  ogrn: '1027700132195',
  ogrnip: null,
  legalAddress: 'Москва',
})

describe('tenantLegalEntityApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('get', () => {
    it('sends GET request to /api/tenant/legal-entity', async () => {
      vi.mocked(axiosInstance.get).mockResolvedValue({ data: buildResponse() })

      await tenantLegalEntityApi.get()

      expect(axiosInstance.get).toHaveBeenCalledWith('/api/tenant/legal-entity')
    })

    it('returns the payload exactly as the API serializes it', async () => {
      const payload = buildResponse({
        legalName: 'ООО «Ромашка»',
        inn: '7712345671',
        kpp: '770101001',
        ogrn: '1027700132195',
      })

      vi.mocked(axiosInstance.get).mockResolvedValue({ data: payload })

      const result = await tenantLegalEntityApi.get()

      expect(result).toEqual(payload)
    })

    it('propagates the error when the request fails', async () => {
      const mockError = {
        response: {
          status: 401,
          data: { message: 'Пользователь не аутентифицирован.' },
        },
      }

      vi.mocked(axiosInstance.get).mockRejectedValue(mockError)

      await expect(tenantLegalEntityApi.get()).rejects.toEqual(mockError)
    })
  })

  describe('update', () => {
    it('sends PATCH request to /api/tenant/legal-entity with the full payload', async () => {
      const payload = buildPayload()
      const response = { tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd', ...payload }

      vi.mocked(axiosInstance.patch).mockResolvedValue({ data: response })

      const result = await tenantLegalEntityApi.update(payload)

      expect(axiosInstance.patch).toHaveBeenCalledWith('/api/tenant/legal-entity', payload)
      expect(result).toEqual(response)
    })

    it('sends null for text fields that the user cleared', async () => {
      const payload = {
        ...buildPayload(),
        legalName: null,
        inn: null,
        legalAddress: null,
      }

      vi.mocked(axiosInstance.patch).mockResolvedValue({
        data: { tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd', ...payload },
      })

      await tenantLegalEntityApi.update(payload)

      expect(axiosInstance.patch).toHaveBeenCalledWith('/api/tenant/legal-entity', payload)
    })

    it('propagates the error when the request fails', async () => {
      const mockError = {
        response: {
          status: 400,
          data: { message: 'КПП должен состоять из 9 цифр.' },
        },
      }

      vi.mocked(axiosInstance.patch).mockRejectedValue(mockError)

      await expect(tenantLegalEntityApi.update(buildPayload())).rejects.toEqual(mockError)
    })
  })
})
