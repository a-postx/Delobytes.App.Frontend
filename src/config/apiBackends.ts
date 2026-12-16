export const PRODUCTION_API_BASE_URL = 'https://api.delobytes.ru'
export const TEST_API_BASE_URL = 'https://api.test.delobytes.ru'
export const LOCAL_API_BASE_URL = 'http://localhost:5245'

export interface ApiBackendRule {
  readonly hostname: string
  readonly apiBaseUrl: string
}

export const API_BACKEND_RULES: readonly ApiBackendRule[] = [
  { hostname: 'app.delobytes.ru', apiBaseUrl: PRODUCTION_API_BASE_URL },
  { hostname: 'www.app.delobytes.ru', apiBaseUrl: PRODUCTION_API_BASE_URL },
  { hostname: 'test.app.delobytes.ru', apiBaseUrl: TEST_API_BASE_URL },
  { hostname: 'app.test.delobytes.ru', apiBaseUrl: TEST_API_BASE_URL },
  { hostname: 'localhost', apiBaseUrl: LOCAL_API_BASE_URL },
  { hostname: '127.0.0.1', apiBaseUrl: LOCAL_API_BASE_URL },
]

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '')
}

/**
 * Явный адрес API из окружения. Пустое значение — не задан; невалидный URL — ошибка
 * конфигурации, а не тихий откат на другой стенд.
 */
export function parseConfiguredApiBaseUrl(rawValue: string | undefined): string | null {
  if (typeof rawValue !== 'string') {
    return null
  }

  const trimmed: string = rawValue.trim()
  if (trimmed === '') {
    return null
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(
      `Некорректный VITE_API_URL: «${trimmed}». Ожидается абсолютный http(s)-адрес API.`,
    )
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Некорректный VITE_API_URL: «${trimmed}». Поддерживаются только протоколы http и https.`,
    )
  }

  return trimmed.replace(/\/+$/, '')
}

/**
 * Адрес API для текущего окружения.
 *
 * Приоритет: явный `VITE_API_URL` (например, для технического домена хостинга), затем
 * известные хосты приложения. Для неизвестного хоста адрес не угадывается и тем более
 * не подставляется production: это ошибка конфигурации, а не повод отправить запросы
 * и токены на боевой API.
 */
export function resolveApiBaseUrl(hostname: string, configuredUrl?: string): string {
  const configured: string | null = parseConfiguredApiBaseUrl(configuredUrl)
  if (configured !== null) {
    return configured
  }

  const normalized: string = normalizeHostname(hostname)
  const rule: ApiBackendRule | undefined = API_BACKEND_RULES.find(
    (candidate) => candidate.hostname === normalized,
  )

  if (rule) {
    return rule.apiBaseUrl
  }

  throw new Error(
    `Не удалось определить адрес API для хоста «${hostname}». ` +
    'Добавьте правило в src/config/apiBackends.ts или задайте VITE_API_URL при сборке.',
  )
}