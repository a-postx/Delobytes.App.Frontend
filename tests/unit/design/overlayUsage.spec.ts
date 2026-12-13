import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Фон модальных окон задаётся только компонентами `DialogOverlay` / `AlertDialogOverlay`
 * из `src/components/ui`. Литеральные цвета и размытие в местах вызова возвращают
 * разнобой, из-за которого затемнение отличалось на соседних страницах.
 *
 * Тест ловит это до код-ревью: новые модалки не могут принести собственный `bg-black/80`.
 */
const SOURCE_ROOT = join(process.cwd(), 'src')
const PRIMITIVES_DIR = join('components', 'ui')

const collectVueFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry)

    if (statSync(fullPath).isDirectory()) {
      return collectVueFiles(fullPath)
    }

    return fullPath.endsWith('.vue') ? [fullPath] : []
  })

const rules = [
  { pattern: /bg-black\//, message: 'литеральное затемнение: используйте variant у оверлея' },
  { pattern: /backdrop-blur/, message: 'размытие задаётся только в ui/overlay и main.css' },
]

const rawOverlayImport =
  /import\s*\{[^}]*\b(?:AlertDialogOverlay|DialogOverlay)\b[^}]*\}\s*from\s*['"]reka-ui['"]/s

describe('фон модальных окон', () => {
  it('не задаётся в местах вызова', () => {
    const violations: string[] = []

    for (const file of collectVueFiles(SOURCE_ROOT)) {
      const relativePath = relative(SOURCE_ROOT, file)

      if (relativePath.startsWith(`${PRIMITIVES_DIR}${sep}`)) {
        continue
      }

      const source = readFileSync(file, 'utf8')

      source.split(/\r?\n/).forEach((line, index) => {
        for (const rule of rules) {
          if (rule.pattern.test(line)) {
            violations.push(`${relativePath}:${index + 1} — ${rule.message}`)
          }
        }
      })

      if (rawOverlayImport.test(source)) {
        violations.push(`${relativePath} — оверлей импортирован из reka-ui в обход ui/`)
      }
    }

    expect(violations).toEqual([])
  })
})
