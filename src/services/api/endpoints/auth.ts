import { apiClient, axiosInstance } from '../client'
import { requireObject } from '../responseShape'

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface RegisterResponse {
  success: boolean
  emailConfirmationRequired: boolean
}

export interface LoginResponse {
  accessToken: string
  userId: string
  tenantId: string | null
  requiresTenantSetup: boolean
}

export interface CreateTenantResponse {
  accessToken: string
  tenantId: string
}

export type OAuthProviderId = 'google' | 'yandex'

export const authApi = {
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>(
      '/api/auth/login',
      {
        email,
        password,
      },
      { withCredentials: true },
    )

    return requireObject<LoginResponse>(response.data, 'вход в систему')
  },

  /**
   * Обновляет access-токен по HttpOnly refresh-cookie. Куки отправляются только при
   * withCredentials: true, потому что frontend и API работают на разных origin.
   */
  refresh: async (): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>(
      '/api/auth/refresh',
      undefined,
      { withCredentials: true },
    )

    return requireObject<LoginResponse>(response.data, 'обновление сессии')
  },

  logout: async (): Promise<void> => {
    await axiosInstance.post('/api/auth/logout', undefined, { withCredentials: true })
  },

  /**
   * Адрес старта OAuth-входа на бэкенде. Браузер переходит сюда напрямую: бэкенд создаёт
   * server-side state, PKCE и HttpOnly cookie привязки, затем редиректит к провайдеру.
   */
  getOAuthAuthorizeUrl: (provider: OAuthProviderId): string => {
    const baseUrl: string = apiClient.getBaseUrl().replace(/\/+$/, '')
    return `${baseUrl}/api/auth/${provider}/authorize`
  },

  exchangeOAuthTicket: async (ticket: string): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>(
      '/api/auth/oauth/exchange',
      { ticket },
      // The backend binds the one-time ticket to the HttpOnly cookie set on authorize; the
      // exchange must send it even when the API lives on a different origin.
      { withCredentials: true },
    )

    return requireObject<LoginResponse>(response.data, 'вход через OAuth')
  },

  createTenant: async (tenantName: string): Promise<CreateTenantResponse> => {
    const response = await axiosInstance.post<CreateTenantResponse>(
      '/api/auth/create-tenant',
      { tenantName },
    )

    return requireObject<CreateTenantResponse>(response.data, 'создание пространства')
  },

  register: async (email: string, password: string): Promise<RegisterResponse> => {
    const response = await axiosInstance.post<RegisterResponse>(
      '/api/auth/register',
      {
        email,
        displayName: null,
        password,
      },
      { withCredentials: true },
    )

    return requireObject<RegisterResponse>(response.data, 'регистрация')
  },

  confirmEmail: async (token: string): Promise<void> => {
    await axiosInstance.post('/api/auth/confirm-email', { token })
  },

  resendConfirmation: async (email: string): Promise<void> => {
    await axiosInstance.post('/api/auth/confirm-email/resend', { email })
  },

  forgotPassword: async (email: string): Promise<void> => {
    await axiosInstance.post('/api/auth/forgot-password', { email })
  },

  resetPassword: async (token: string, newPassword: string): Promise<void> => {
    await axiosInstance.post('/api/auth/reset-password', { token, newPassword })
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await axiosInstance.post('/api/auth/change-password', {
      currentPassword,
      newPassword,
    } as ChangePasswordRequest)
  },
}
