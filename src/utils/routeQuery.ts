import type { LocationQueryValue } from 'vue-router'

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
