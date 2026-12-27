import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { axiosInstance } from '@/services/api/client'

const originalAdapter = axiosInstance.defaults.adapter

function buildResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status: number = 200,
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: new AxiosHeaders(),
    config,
  }
}

function buildError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: Record<string, unknown>,
): AxiosError {
  const response: AxiosResponse = buildResponse(config, data, status)
  return new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, undefined, response)
}

describe('ApiClient: обработка refresh_conflict', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    axiosInstance.defaults.adapter = originalAdapter
  })

  it('повторяет refresh после 409 и продолжает исходный запрос', async () => {
    localStorage.setItem('accessToken', 'expired-token')

    let refreshCalls: number = 0
    let apiCalls: number = 0

    axiosInstance.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/api/auth/refresh') {
        refreshCalls += 1
        if (refreshCalls === 1) {
          throw buildError(config, 409, {
            code: 'identity.session.refresh_conflict',
            message: 'Обновление сессии уже выполняется. Повторите запрос.',
          })
        }

        return buildResponse(config, {
          accessToken: 'fresh-token',
          userId: 'user-1',
          tenantId: 'tenant-1',
        })
      }

      if (config.url === '/api/me') {
        apiCalls += 1
        if (apiCalls === 1) {
          throw buildError(config, 401, {
            code: 'common.unauthorized',
            message: 'Требуется авторизация.',
          })
        }

        expect(config.headers?.Authorization).toBe('Bearer fresh-token')
        return buildResponse(config, { userId: 'user-1' })
      }

      throw new Error(`Unexpected request: ${config.url}`)
    }

    const response = await axiosInstance.get('/api/me')

    expect(response.data).toEqual({ userId: 'user-1' })
    expect(refreshCalls).toBe(2)
    expect(apiCalls).toBe(2)
    expect(localStorage.getItem('accessToken')).toBe('fresh-token')
    expect(localStorage.getItem('tenantId')).toBe('tenant-1')
  })

  it('после 409 использует токен, обновлённый другой вкладкой, без повторного refresh', async () => {
    localStorage.setItem('accessToken', 'expired-token')

    let refreshCalls: number = 0
    let apiCalls: number = 0

    axiosInstance.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/api/auth/refresh') {
        refreshCalls += 1
        localStorage.setItem('accessToken', 'other-tab-token')
        throw buildError(config, 409, {
          code: 'identity.session.refresh_conflict',
          message: 'Обновление сессии уже выполняется. Повторите запрос.',
        })
      }

      if (config.url === '/api/me') {
        apiCalls += 1
        if (apiCalls === 1) {
          throw buildError(config, 401, {
            code: 'common.unauthorized',
            message: 'Требуется авторизация.',
          })
        }

        expect(config.headers?.Authorization).toBe('Bearer other-tab-token')
        return buildResponse(config, { userId: 'user-1' })
      }

      throw new Error(`Unexpected request: ${config.url}`)
    }

    const response = await axiosInstance.get('/api/me')

    expect(response.data).toEqual({ userId: 'user-1' })
    expect(refreshCalls).toBe(1)
    expect(apiCalls).toBe(2)
    expect(localStorage.getItem('accessToken')).toBe('other-tab-token')
  })
})
