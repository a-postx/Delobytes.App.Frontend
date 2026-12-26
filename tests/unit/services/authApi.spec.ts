import { describe, it, expect, vi, beforeEach } from 'vitest'
import { authApi } from '@/services/api/endpoints/auth'

const postMock = vi.fn()

vi.mock('@/services/api/client', () => ({
  axiosInstance: {
    post: (...args: unknown[]) => postMock(...args),
  },
  apiClient: {
    getBaseUrl: () => 'https://api.example.test',
  },
}))

describe('authApi: контракт эндпоинтов', () => {
  beforeEach(() => {
    postMock.mockReset()
    postMock.mockResolvedValue({ data: {} })
  })

  it('register отправляет email и пароль на /api/auth/register и возвращает тело', async () => {
    postMock.mockResolvedValue({
      data: {
        userId: 'u-1',
        accessToken: 'jwt',
        tenantId: null,
        requiresTenantSetup: true,
        success: true,
        emailConfirmationRequired: true,
      },
    })

    const response = await authApi.register('user@example.com', 'Secret123!')

    expect(postMock).toHaveBeenCalledWith('/api/auth/register', {
      email: 'user@example.com',
      displayName: null,
      password: 'Secret123!',
    })
    expect(response.accessToken).toBe('jwt')
    expect(response.emailConfirmationRequired).toBe(true)
  })

  it('confirmEmail отправляет токен', async () => {
    await authApi.confirmEmail('raw-token')

    expect(postMock).toHaveBeenCalledWith('/api/auth/confirm-email', { token: 'raw-token' })
  })

  it('resendConfirmation отправляет адрес', async () => {
    await authApi.resendConfirmation('user@example.com')

    expect(postMock).toHaveBeenCalledWith('/api/auth/confirm-email/resend', {
      email: 'user@example.com',
    })
  })

  it('forgotPassword отправляет адрес', async () => {
    await authApi.forgotPassword('user@example.com')

    expect(postMock).toHaveBeenCalledWith('/api/auth/forgot-password', {
      email: 'user@example.com',
    })
  })

  it('resetPassword отправляет токен и новый пароль', async () => {
    await authApi.resetPassword('raw-token', 'NewPassword123!')

    expect(postMock).toHaveBeenCalledWith('/api/auth/reset-password', {
      token: 'raw-token',
      newPassword: 'NewPassword123!',
    })
  })

  it('changePassword сохраняет прежний контракт', async () => {
    await authApi.changePassword('old', 'new')

    expect(postMock).toHaveBeenCalledWith('/api/auth/change-password', {
      currentPassword: 'old',
      newPassword: 'new',
    })
  })

  it('getOAuthAuthorizeUrl строит адрес старта OAuth на бэкенде', () => {
    expect(authApi.getOAuthAuthorizeUrl('yandex')).toBe(
      'https://api.example.test/api/auth/yandex/authorize',
    )
    expect(authApi.getOAuthAuthorizeUrl('google')).toBe(
      'https://api.example.test/api/auth/google/authorize',
    )
  })

  it('exchangeOAuthTicket отправляет тикет и возвращает сессию', async () => {
    postMock.mockResolvedValue({
      data: {
        accessToken: 'jwt-token',
        userId: 'user-1',
        tenantId: null,
        requiresTenantSetup: true,
      },
    })

    const response = await authApi.exchangeOAuthTicket('one-time-ticket')

    expect(postMock).toHaveBeenCalledWith(
      '/api/auth/oauth/exchange',
      { ticket: 'one-time-ticket' },
      { withCredentials: true },
    )
    expect(response.accessToken).toBe('jwt-token')
    expect(response.requiresTenantSetup).toBe(true)
  })
})
