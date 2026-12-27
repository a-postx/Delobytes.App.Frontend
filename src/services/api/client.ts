import axios, { type AxiosInstance, type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { resolveApiBaseUrl } from '@/config/apiBackends'
import { REDIRECT_QUERY_KEY, rememberRedirect, isSafeRedirect } from '@/utils/redirect'

export const DEFAULT_API_TIMEOUT_MS: number = 30000
export const HEAVY_API_TIMEOUT_MS: number = 60000

const REFRESH_CONFLICT_CODE = 'identity.session.refresh_conflict'
const REFRESH_CONFLICT_MAX_RETRIES = 3
const REFRESH_CONFLICT_BASE_DELAY_MS = 100

interface RefreshResponse {
  accessToken: string
  userId: string
  tenantId: string | null
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

class ApiClient {
  private client: AxiosInstance
  private refreshPromise: Promise<string | null> | null = null

  constructor() {
    const baseURL = this.getApiBaseUrl()
    
    this.client = axios.create({
      baseURL,
      timeout: DEFAULT_API_TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json'
      }
    })

    this.setupInterceptors()
  }

  /**
   * Адрес API.
   *
   * `VITE_API_URL` имеет приоритет: он нужен техническому домену хостинга и другим
   * нестандартным адресам. Без него адрес выбирается только для известных хостов
   * приложения; неизвестный хост — ошибка конфигурации без отката на production.
   */
  private getApiBaseUrl(): string {
    return resolveApiBaseUrl(window.location.hostname, import.meta.env.VITE_API_URL)
  }

  /**
   * Адрес текущей страницы, чтобы вернуть пользователя после повторного входа.
   * Пусто, если мы уже на странице входа или адрес небезопасен.
   */
  private currentLocationAsRedirect(): string | null {
    const path: string = `${window.location.pathname}${window.location.search}`

    if (!isSafeRedirect(path)) {
      return null
    }

    return path
  }

  private setupInterceptors(): void {
    this.client.interceptors.request.use(
      (config) => {
        if (import.meta.env.DEV) {
          console.log(`API Request: ${config.method?.toUpperCase()} ${config.url}`)
        }

        // Add JWT token to Authorization header if available
        const token = localStorage.getItem('accessToken')
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
        
        return config
      },
      (error) => {
        return Promise.reject(error)
      }
    )

    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        if (error.response) {
          const errorData = error.response.data as any
          const correlationId = error.response.headers['x-correlation-id']
          
          // Расширенное логирование с correlation ID и машиночитаемым кодом
          if (import.meta.env.DEV) {
            console.error('API Error:', {
              status: error.response.status,
              code: errorData?.code,
              message: errorData?.message,
              correlationId,
              url: error.config?.url,
            })
          }

          // Обогащение ошибок понятным сообщением, если бэкенд не вернул его
          // или вернул пустое тело (например, при проблемах с middleware)
          if (error.response.status >= 400 && (!errorData || !errorData.message)) {
            const defaultMessages: Record<number, string> = {
              400: 'Неверный запрос. Проверьте введённые данные.',
              401: 'Требуется авторизация.',
              403: 'Недостаточно прав для выполнения операции.',
              404: 'Запрошенный ресурс не найден.',
              409: 'Конфликт данных. Возможно, ресурс уже существует.',
              422: 'Проверьте корректность отправленных данных.',
              429: 'Слишком много попыток. Попробуйте позже.',
              500: 'Внутренняя ошибка сервера. Попробуйте позже.',
              502: 'Сервис временно недоступен.',
              503: 'Сервис на обслуживании. Попробуйте позже.',
            }

            error.response.data = {
              ...errorData,
              message: errorData?.message || defaultMessages[error.response.status] || 'Произошла ошибка. Попробуйте ещё раз.',
              code: errorData?.code || 'common.unexpected_error',
            }
          }

          // Redirect to login on 401 only for authenticated requests. Public auth
          // endpoints must show their own error instead of wiping the session.
          const originalRequest = error.config as RetryableRequestConfig | undefined
          const url = originalRequest?.url ?? ''
          const isPublicAuthEndpoint = /\/api\/auth\/(login|register|oauth\/exchange|refresh|logout)$/.test(url)

          if (error.response.status === 401 && !isPublicAuthEndpoint && originalRequest && !originalRequest._retry) {
            originalRequest._retry = true
            const failedToken: string | null = this.getBearerToken(originalRequest)
            const newToken = await this.refreshAccessToken(failedToken)

            if (newToken) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`
              return this.client(originalRequest)
            }
          }

          if (error.response.status === 401 && !isPublicAuthEndpoint) {
            localStorage.removeItem('accessToken')
            localStorage.removeItem('userId')
            localStorage.removeItem('tenantId')

            // Перезагрузка через location.href стирает контекст, поэтому адрес
            // текущей страницы сохраняем: после входа вернёмся на него.
            const target: string | null = this.currentLocationAsRedirect()
            if (target) {
              rememberRedirect(target)
              window.location.href = `/login?${REDIRECT_QUERY_KEY}=${encodeURIComponent(target)}`
            } else {
              window.location.href = '/login'
            }
          }
        } else if (error.request) {
          if (import.meta.env.DEV) {
            console.error('Network Error: No response received')
          }
        } else if (import.meta.env.DEV) {
          console.error('Request Error:', error.message)
        }
        return Promise.reject(error)
      }
    )
  }

  /**
   * Обновляет access-токен по HttpOnly refresh-cookie. Одновременные 401 внутри вкладки
   * используют один запрос, чтобы ротация не отозвала сессию из-за гонки двух обновлений.
   */
  private async refreshAccessToken(failedToken: string | null): Promise<string | null> {
    if (this.refreshPromise === null) {
      this.refreshPromise = this.performRefresh(failedToken)
        .finally(() => {
          this.refreshPromise = null
        })
    }

    return this.refreshPromise
  }

  private async performRefresh(failedToken: string | null): Promise<string | null> {
    const initialToken: string | null = localStorage.getItem('accessToken')

    // Пока запрос с 401 обрабатывался, другая вкладка могла уже обновить токен.
    if (failedToken && initialToken && initialToken !== failedToken) {
      return initialToken
    }

    for (let attempt = 0; attempt <= REFRESH_CONFLICT_MAX_RETRIES; attempt += 1) {
      try {
        const response = await this.client.post<RefreshResponse>(
          '/api/auth/refresh',
          undefined,
          { withCredentials: true },
        )

        return this.applyRefreshResponse(response.data)
      } catch (error: unknown) {
        const canRetry: boolean = attempt < REFRESH_CONFLICT_MAX_RETRIES
          && this.isRefreshConflict(error)

        if (!canRetry) {
          return null
        }

        // Другая вкладка уже потребила старую cookie: ждём, пока её Set-Cookie
        // доедет до браузера, и повторяем обмен без разлогина.
        await this.delay(REFRESH_CONFLICT_BASE_DELAY_MS * (attempt + 1))

        const currentToken: string | null = localStorage.getItem('accessToken')
        if (currentToken && currentToken !== initialToken) {
          return currentToken
        }
      }
    }

    return null
  }

  private applyRefreshResponse(data: RefreshResponse): string | null {
    if (!data.accessToken) {
      return null
    }

    localStorage.setItem('accessToken', data.accessToken)
    if (data.userId) {
      localStorage.setItem('userId', data.userId)
    }
    if (data.tenantId) {
      localStorage.setItem('tenantId', data.tenantId)
    } else {
      localStorage.removeItem('tenantId')
    }

    return data.accessToken
  }

  private isRefreshConflict(error: unknown): boolean {
    if (!axios.isAxiosError(error) || error.response?.status !== 409) {
      return false
    }

    const data: unknown = error.response.data
    if (typeof data !== 'object' || data === null) {
      return false
    }

    return (data as { code?: unknown }).code === REFRESH_CONFLICT_CODE
  }

  private getBearerToken(config: RetryableRequestConfig): string | null {
    const authorization: unknown = config.headers?.Authorization
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
      return null
    }

    return authorization.slice('Bearer '.length)
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
  }

  public getBaseUrl(): string {
    return this.client.defaults.baseURL || ''
  }

  public getClient(): AxiosInstance {
    return this.client
  }
}

export const apiClient = new ApiClient()
export const axiosInstance = apiClient.getClient()