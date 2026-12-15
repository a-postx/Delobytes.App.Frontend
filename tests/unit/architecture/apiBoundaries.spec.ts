import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Границы API-слоя.
 *
 * Контракт, который проверяется здесь:
 * - HTTP-примитивы (axios, axiosInstance, fetch) доступны только внутри src/services/api/**;
 * - страницы, компоненты и composables импортируют API и типы через фасад @/services/api,
 *   а не из endpoint-модулей напрямую;
 * - ошибки сервера разбираются только модулем src/services/api/errors, а не через
 *   локальные `error.response?.data?.message` в каждом экране;
 * - endpoint-модули не зависят от Vue-слоя и не подключают фасад (нет циклических импортов).
 *
 * Тест ловит откат к параллельным API-слоям до код-ревью.
 */
const SOURCE_ROOT = join(process.cwd(), 'src')
const API_DIR = join('services', 'api')
const ENDPOINTS_DIR = join(API_DIR, 'endpoints')

interface ViolationRule {
  pattern: RegExp
  message: string
}

const collectSourceFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry)

    if (statSync(fullPath).isDirectory()) {
      return collectSourceFiles(fullPath)
    }

    return /\.(?:ts|vue)$/.test(entry) ? [fullPath] : []
  })

const toRelativePath = (file: string): string =>
  relative(SOURCE_ROOT, file).split(sep).join('/')

const scanLines = (file: string, rules: readonly ViolationRule[]): string[] => {
  const relativePath = toRelativePath(file)
  const source = readFileSync(file, 'utf8')
  const violations: string[] = []

  source.split(/\r?\n/).forEach((line, index) => {
    const trimmed = line.trim()

    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      return
    }

    for (const rule of rules) {
      if (rule.pattern.test(line)) {
        violations.push(`${relativePath}:${index + 1} — ${rule.message}`)
      }
    }
  })

  return violations
}

describe('границы API-слоя: прикладной код', () => {
  const rules: readonly ViolationRule[] = [
    {
      pattern: /\bfrom\s+['"]axios['"]/,
      message: 'прямой импорт axios; используйте endpoint в src/services/api',
    },
    {
      pattern: /\bfrom\s+['"]@\/services\/api\/client['"]/,
      message: 'импорт внутреннего HTTP-клиента; используйте фасад @/services/api',
    },
    {
      pattern: /\bfrom\s+['"]@\/services\/api\/endpoints\//,
      message: 'прямой импорт endpoint-модуля; импортируйте API через фасад @/services/api',
    },
    {
      pattern: /\bfrom\s+['"]@\/composables\/useApi['"]/,
      message: 'legacy useApi удалён; используйте useApiCall/useAsyncResource',
    },
    {
      pattern: /\baxiosInstance\b/,
      message: 'axiosInstance доступен только внутри src/services/api/**',
    },
    {
      pattern: /\bapiClient\s*\.\s*getClient\s*\(/,
      message: 'доступ к HTTP-клиенту запрещён вне src/services/api/**',
    },
    {
      pattern: /(^|[^.\w])fetch\s*\(/,
      message: 'прямой fetch запрещён вне src/services/api/**',
    },
    {
      pattern: /(?<!\.)\.response\b/,
      message: 'ручной разбор ответа/ошибки сервера; используйте @/services/api/errors',
    },
  ]

  it('не содержит нарушений в src вне services/api', () => {
    const violations: string[] = []

    for (const file of collectSourceFiles(SOURCE_ROOT)) {
      const relativePath = toRelativePath(file)

      if (relativePath.startsWith(`${toRelativePath(join(SOURCE_ROOT, API_DIR))}/`)) {
        continue
      }

      violations.push(...scanLines(file, rules))
    }

    expect(violations).toEqual([])
  })

  it('legacy composable useApi не восстановлен', () => {
    expect(existsSync(join(SOURCE_ROOT, 'composables', 'useApi.ts'))).toBe(false)
  })
})

describe('границы API-слоя: endpoint-модули', () => {
  const endpointFiles = collectSourceFiles(join(SOURCE_ROOT, ENDPOINTS_DIR))

  it('не зависят от Vue-слоя и не импортируют фасад (нет циклов)', () => {
    const forbiddenImports: readonly ViolationRule[] = [
      {
        pattern: /\bfrom\s+['"]vue['"]/,
        message: 'endpoint-модуль не должен импортировать Vue',
      },
      {
        pattern: /\bfrom\s+['"]@\/components(?:\/|['"])/,
        message: 'endpoint-модуль не должен импортировать компоненты',
      },
      {
        pattern: /\bfrom\s+['"]@\/views(?:\/|['"])/,
        message: 'endpoint-модуль не должен импортировать views',
      },
      {
        pattern: /\bfrom\s+['"]@\/composables(?:\/|['"])/,
        message: 'endpoint-модуль не должен импортировать composables',
      },
      {
        pattern: /\bfrom\s+['"]@\/services\/api['"]/,
        message: 'endpoint-модуль не должен импортировать фасад — иначе получится цикл',
      },
    ]

    const violations: string[] = []

    for (const file of endpointFiles) {
      violations.push(...scanLines(file, forbiddenImports))
    }

    expect(violations).toEqual([])
  })

  it('используют общий axiosInstance из client.ts', () => {
    const violations: string[] = []

    for (const file of endpointFiles) {
      const source = readFileSync(file, 'utf8')
      const usesSharedClient =
        /import\s*\{[^}]*\baxiosInstance\b[^}]*\}\s*from\s*['"]\.\.\/client['"]/s.test(source)

      if (!usesSharedClient) {
        violations.push(`${toRelativePath(file)} — endpoint должен импортировать axiosInstance из ../client`)
      }
    }

    expect(violations).toEqual([])
  })
})
