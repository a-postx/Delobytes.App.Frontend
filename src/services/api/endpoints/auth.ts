import { axiosInstance } from '../client'

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface RegisterResponse {
  userId: string | null
  accessToken: string | null
  tenantId: string | null
  requiresTenantSetup: boolean
  success: boolean
  emailConfirmationRequired: boolean
}

export interface LoginResponse {
  accessToken: string
  userId: string
  tenantId: string | null
  requiresTenantSetup: boolean
}

export interface OAuthCallbackRequest {
  code: string
  redirectUri: string
}

export interface CreateTenantResponse {
  accessToken: string
  tenantId: string
}

export type OAuthProviderId = 'google' | 'yandex'

export const authApi = {
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>('/api/auth/login', {
      email,
      password,
    })

    return response.data
  },

  completeOAuthCallback: async (
    provider: OAuthProviderId,
    request: OAuthCallbackRequest,
  ): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>(
      `/api/auth/${provider}/callback`,
      request,
    )

    return response.data
  },

  createTenant: async (tenantName: string): Promise<CreateTenantResponse> => {
    const response = await axiosInstance.post<CreateTenantResponse>(
      '/api/auth/create-tenant',
      { tenantName },
    )

    return response.data
  },

  register: async (email: string, password: string): Promise<RegisterResponse> => {
    const response = await axiosInstance.post<RegisterResponse>('/api/auth/register', {
      email,
      displayName: null,
      password,
    })

    return response.data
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
