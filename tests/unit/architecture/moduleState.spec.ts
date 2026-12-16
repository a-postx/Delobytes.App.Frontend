import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Контракт управления состоянием: изменяемое состояние уровня модуля живёт только
 * в Pinia-сторах (src/stores/**). Чистые memoize-кэши Intl-форматтеров — исключение.
 */
const SOURCE_ROOT = join(process.cwd(), 'src')
const STORES_DIR = 'stores'
const PURE_FORMAT_CACHE = 'utils/financeFormat.ts'

const collectTypeScriptFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry)

    if (statSync(fullPath).isDirectory()) {
      return collectTypeScriptFiles(fullPath)
    }

    return /\.ts$/.test(entry) ? [fullPath] : []
  })

const toRelativePath = (file: string): string =>
  relative(SOURCE_ROOT, file).split(sep).join('/')

const rules: readonly { pattern: RegExp; message: string }[] = [
  {
    pattern: /^(?:export\s+)?(?:let|var)\s/,
    message: 'изменяемая переменная уровня модуля; перенесите состояние в Pinia-store',
  },
  {
    pattern: /^(?:export\s+)?const\s+\w+.*=\s*(?:ref|shallowRef|reactive|shallowReactive)\s*\(/,
    message: 'реактивное состояние уровня модуля; перенесите его в Pinia-store',
  },
  {
    pattern: /^(?:export\s+)?const\s+\w+.*=\s*new\s+(?:Map|Set)\s*(?:<[^>]*>)?\s*\(/,
    message: 'модульный Map/Set с изменяемым состоянием; перенесите его в Pinia-store',
  },
]

describe('глобальное состояние: модули вне Pinia', () => {
  it('не содержат изменяемых переменных, ref и Map/Set на верхнем уровне', () => {
    const violations: string[] = []

    for (const file of collectTypeScriptFiles(SOURCE_ROOT)) {
      const relativePath: string = toRelativePath(file)

      if (
        relativePath.startsWith(`${STORES_DIR}/`) ||
        relativePath === PURE_FORMAT_CACHE
      ) {
        continue
      }

      const lines: string[] = readFileSync(file, 'utf8').split(/\r?\n/)

      lines.forEach((line, index) => {
        for (const rule of rules) {
          if (rule.pattern.test(line)) {
            violations.push(`${relativePath}:${index + 1} — ${rule.message}`)
          }
        }
      })
    }

    expect(violations).toEqual([])
  })

  it('сторы находятся в src/stores', () => {
    expect(existsSync(join(SOURCE_ROOT, STORES_DIR))).toBe(true)
  })
})