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

export const authApi = {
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
