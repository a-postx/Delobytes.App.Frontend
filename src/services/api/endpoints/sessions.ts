import { axiosInstance } from '../client'

export interface UserSessionInfo {
  id: string
  createdAt: string
  lastUsedAt: string
  expiresAt: string
  userAgent: string | null
  ipAddress: string | null
  isCurrent: boolean
}

export interface UserSessionsResponse {
  items: UserSessionInfo[]
  totalCount: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface GetSessionsParams {
  page?: number
  pageSize?: number
}

export const sessionsApi = {
  getSessions: async (params: GetSessionsParams = {}): Promise<UserSessionsResponse> => {
    const response = await axiosInstance.get<UserSessionsResponse>('/api/me/sessions', { params })
    return response.data
  },

  revokeSession: async (sessionId: string): Promise<void> => {
    await axiosInstance.delete(`/api/me/sessions/${sessionId}`)
  },
}
