import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

interface Violation {
  file: string
  line: number
  message: string
}

const SOURCE_ROOT = join(process.cwd(), 'src')
const PRIMITIVES_DIR = join('components', 'ui')
const DEFAULT_SELECT_Z_INDEX = 50
const RECOMMENDED_OFFSET = 10

const collectVueFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const fullPath = join(directory, entry)

    if (statSync(fullPath).isDirectory()) {
      return collectVueFiles(fullPath)
    }

    return fullPath.endsWith('.vue') ? [fullPath] : []
  })

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const resolveClassExpression = (expression: string, script: string): string => {
  const trimmed: string = expression.trim()

  if (!/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
    return trimmed
  }

  const constant = new RegExp(
    `const\\s+${escapeRegExp(trimmed)}\\s*=\\s*['"\`]([^'"\`]+)['"\`]`,
  ).exec(script)

  return constant ? constant[1] : trimmed
}

const extractClasses = (attrs: string, script: string): string => {
  const bound: RegExpExecArray | null = /(?::class|v-bind:class)\s*=\s*"([^"]+)"/.exec(attrs)

  if (bound) {
    return resolveClassExpression(bound[1], script)
  }

  const literal: RegExpExecArray | null = /(?:^|\s)class\s*=\s*"([^"]*)"/.exec(attrs)
  return literal ? literal[1] : ''
}

const maxZIndex = (classes: string): number | null => {
  let result: number | null = null

  for (const match of classes.matchAll(/\bz-\[(\d+)\]|\bz-(\d+)\b/g)) {
    const value: number = Number(match[1] ?? match[2])

    if (Number.isFinite(value) && (result === null || value > result)) {
      result = value
    }
  }

  return result
}

const lineAt = (source: string, index: number): number =>
  source.slice(0, index).split(/\r?\n/).length

const findViolations = (relativePath: string, source: string): Violation[] => {
  const violations: Violation[] = []
  const templateStart: number = source.indexOf('<template>')
  const templateEnd: number = source.lastIndexOf('</template>')

  if (templateStart < 0 || templateEnd < templateStart) {
    return violations
  }

  const template: string = source
    .slice(templateStart + '<template>'.length, templateEnd)
    .replace(/<!--[\s\S]*?-->/g, '')
  const script: string = source.slice(0, templateStart)
  const dialogPattern = /<(?:DialogContent|dialog-content)\b([^>]*)>([\s\S]*?)<\/(?:DialogContent|dialog-content)>/g

  for (const dialogMatch of template.matchAll(dialogPattern)) {
    const dialogAttrs: string = dialogMatch[1]
    const dialogBody: string = dialogMatch[2]
    const dialogZIndex: number = maxZIndex(extractClasses(dialogAttrs, script)) ?? 0
    const selectPattern = /<(?:SelectContent|select-content)\b([^>]*)>/g

    for (const selectMatch of dialogBody.matchAll(selectPattern)) {
      const selectClasses: string = extractClasses(selectMatch[1], script)
      const selectZIndex: number = maxZIndex(selectClasses) ?? DEFAULT_SELECT_Z_INDEX

      if (selectZIndex <= dialogZIndex) {
        const indexInTemplate: number = (dialogMatch.index ?? 0) + (selectMatch.index ?? 0)
        const recommended: number = dialogZIndex + RECOMMENDED_OFFSET
        violations.push({
          file: relativePath,
          line: lineAt(source, templateStart + '<template>'.length + indexInTemplate),
          message:
            `${relativePath}: строка ${lineAt(source, templateStart + '<template>'.length + indexInTemplate)} — ` +
            `<SelectContent> внутри <DialogContent> имеет z-index ${selectZIndex}, ` +
            `а диалог — ${dialogZIndex}. Меню окажется под диалогом. ` +
            `Добавьте SelectContent :class="selectContentClass" со значением ` +
            `'z-[${recommended}] pointer-events-auto' (для z-[${dialogZIndex}] диалога).`,
        })
      }
    }
  }

  return violations
}

describe('z-index выпадающих меню внутри диалогов', () => {
  it('ловит SelectContent ниже DialogContent и подсказывает правильный индекс', () => {
    const fixture = `
      <script setup lang="ts">
      const dialogContentClass = 'fixed z-[100]'
      </script>
      <template>
        <DialogRoot>
          <DialogContent :class="dialogContentClass">
            <Select>
              <SelectContent>
                <SelectItem value="one">One</SelectItem>
              </SelectContent>
            </Select>
          </DialogContent>
        </DialogRoot>
      </template>
    `

    const violations: Violation[] = findViolations('FixtureDialog.vue', fixture)

    expect(violations).toHaveLength(1)
    expect(violations[0].message).toContain('z-[110]')
    expect(violations[0].message).toContain('z-index 50')
  })

  it('не пропускает SelectContent с z-index не выше DialogContent', () => {
    const violations: Violation[] = []

    for (const file of collectVueFiles(SOURCE_ROOT)) {
      const relativePath: string = relative(SOURCE_ROOT, file)

      if (relativePath.startsWith(`${PRIMITIVES_DIR}${sep}`)) {
        continue
      }

      violations.push(...findViolations(relativePath, readFileSync(file, 'utf8')))
    }

    expect(violations.map((violation: Violation) => violation.message)).toEqual([])
  })
})
