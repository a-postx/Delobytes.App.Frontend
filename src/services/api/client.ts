import axios, { type AxiosInstance, type AxiosError } from 'axios'
import { resolveApiBaseUrl } from '@/config/apiBackends'
import { REDIRECT_QUERY_KEY, rememberRedirect, isSafeRedirect } from '@/utils/redirect'

export const DEFAULT_API_TIMEOUT_MS: number = 30000
export const HEAVY_API_TIMEOUT_MS: number = 60000

class ApiClient {
  private client: AxiosInstance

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
   * `VITE_API_URL` имеет приоритет, но в сборке он пуст: адрес API определяется
   * по хосту страницы, чтобы один и тот же образ работал и на `app.delobytes.ru`,
   * и на техническом домене хостинга. Vite инлайнит `VITE_*` при сборке, поэтому
   * зашитое значение пришлось бы менять и пересобирать под каждый домен.
   */
  private getApiBaseUrl(): string {
    const configuredUrl: string = import.meta.env.VITE_API_URL ?? ''

    if (configuredUrl.trim().length > 0) {
      return configuredUrl.trim()
    }

    return resolveApiBaseUrl(window.location.hostname)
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
      (error: AxiosError) => {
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
          const url = error.config?.url ?? ''
          const isPublicAuthEndpoint = /\/api\/auth\/(login|register|yandex\/callback|google\/callback)$/.test(url)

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

  public getBaseUrl(): string {
    return this.client.defaults.baseURL || ''
  }

  public getClient(): AxiosInstance {
    return this.client
  }
}

export const apiClient = new ApiClient()
export const axiosInstance = apiClient.getClient()