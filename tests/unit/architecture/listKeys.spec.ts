import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Ключи списков должны быть стабильными: идентификатор сущности или локальный ключ строки.
 * Индекс массива в key допустим только у статических декоративных заглушек (`n in 3`).
 */
const SOURCE_ROOT = join(process.cwd(), 'src')
const KEY_ATTR = /:key="([^"]*)"/g
const V_FOR_ATTR = /v-for="([^"]*)"/g

const collectVueFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry)

    if (statSync(fullPath).isDirectory()) {
      return collectVueFiles(fullPath)
    }

    return /\.vue$/.test(entry) ? [fullPath] : []
  })

const toRelativePath = (file: string): string =>
  relative(SOURCE_ROOT, file).split(sep).join('/')

const scanTemplate = (file: string): string[] => {
  const relativePath: string = toRelativePath(file)
  const source: string = readFileSync(file, 'utf8')
  const violations: string[] = []

  for (const match of source.matchAll(KEY_ATTR)) {
    const keyExpression: string = match[1].trim()
    const index: number = match.index ?? 0
    const context: string = source.slice(Math.max(0, index - 500), index)
    const vForMatches = [...context.matchAll(V_FOR_ATTR)]
    const vFor: string = vForMatches[vForMatches.length - 1]?.[1]?.trim() ?? ''

    if (!vFor) {
      continue
    }

    // Скелетоны и прочие постоянные заглушки: v-for="n in 4", v-for="cell in 4".
    if (/^\w+\s+in\s+\d+$/.test(vFor)) {
      continue
    }

    const aliasMatch = vFor.match(/^\([^,]+,\s*([A-Za-z_$][\w$]*)\)\s+in\s+/)
    const lineNumber: number = source.slice(0, index).split(/\r?\n/).length

    if (aliasMatch) {
      const alias: string = aliasMatch[1]
      // Второй алиас в v-for может быть и ключом объекта (`(label, value) in LABELS`), поэтому
      // индексом считаем только имя, которое действительно обозначает позицию в массиве.
      const isIndexAlias: boolean = /^(?:index|idx|i|n|(?:.*Index|.*Idx))$/.test(alias)
      if (isIndexAlias && new RegExp(`\\b${alias}\\b`).test(keyExpression)) {
        violations.push(
          `${relativePath}:${lineNumber} — :key="${keyExpression}" использует индекс массива «${alias}»`,
        )
        continue
      }
    }

    if (/^(?:index|idx|i|n)$/.test(keyExpression)) {
      violations.push(`${relativePath}:${lineNumber} — :key="${keyExpression}" является индексом списка`)
      continue
    }

    if (/\bMath\.random\b|\bDate\.now\b/.test(keyExpression)) {
      violations.push(`${relativePath}:${lineNumber} — :key="${keyExpression}" генерируется заново при рендере`)
    }
  }

  return violations
}

describe('ключи списков', () => {
  it('не использует индексы массивов в :key динамических списков', () => {
    const violations: string[] = collectVueFiles(SOURCE_ROOT).flatMap(scanTemplate)

    expect(violations).toEqual([])
  })
})