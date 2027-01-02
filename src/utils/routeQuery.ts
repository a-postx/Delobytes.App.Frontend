import type { LocationQuery, LocationQueryValue } from 'vue-router'

/**
 * Первое строковое значение параметра запроса. Повторы (`?search=a&search=b`) и пустые строки
 * отбрасываются: страницы принимают один параметр одного типа.
 */
export function queryValue(value: LocationQueryValue | LocationQueryValue[] | undefined): string | null {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : null
  }

  return typeof value === 'string' && value.length > 0 ? value : null
}

export interface QueryKeysOptions {
  /** Оставить только перечисленные ключи. */
  only?: readonly string[]
  /** Убрать перечисленные ключи. */
  exclude?: readonly string[]
}

/**
 * Строковые параметры запроса для записи обратно в URL. Позволяет сохранить чужие ключи
 * страницы (`only`) либо снять ключи, которые перезаписывает конкретный фильтр (`exclude`).
 */
export function pickQuery(query: LocationQuery, options: QueryKeysOptions = {}): Record<string, string> {
  const result: Record<string, string> = {}

  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string' || value.length === 0) {
      continue
    }
    if (options.only !== undefined && !options.only.includes(key)) {
      continue
    }
    if (options.exclude !== undefined && options.exclude.includes(key)) {
      continue
    }
    result[key] = value
  }

  return result
}
