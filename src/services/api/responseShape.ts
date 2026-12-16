import { ErrorCodes } from '@/types/errors'
import type { ApiError } from '@/types/errors'

/**
 * Ошибка нарушения контракта ответа: сервер вернул 2xx, но тело не той формы.
 *
 * Тип ApiError выбран намеренно: такая ошибка проходит обычный путь обработки
 * (toast + встроенный блок ошибки), а не роняет шаблон на `undefined.length`.
 */
export function unexpectedShapeError(message: string): ApiError {
  return {
    code: ErrorCodes.Common.Unexpected,
    message,
    status: 0,
  }
}

function resourceLabel(resource: string): string {
  return `Сервер вернул неожиданный ответ при загрузке: ${resource}.`
}

function requireRecord(payload: unknown, resource: string): Record<string, unknown> {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw unexpectedShapeError(resourceLabel(resource))
  }

  return payload as Record<string, unknown>
}

/**
 * Проверяет, что тело ответа содержит массив `items`, и возвращает его типизированным.
 *
 * Без проверки `items.value = response.items` при теле `{}` присваивал undefined,
 * и страница падала уже на рендере — недоступность бэкенда выглядела как ошибка шаблона.
 */
export function requireItems<R extends { items: readonly unknown[] }>(payload: unknown, resource: string): R {
  return requireArrayField<R>(payload, 'items', resource)
}

/** Проверяет, что тело ответа — объект, и возвращает его типизированным. */
export function requireObject<R>(payload: unknown, resource: string): R {
  requireRecord(payload, resource)
  return payload as R
}

/** Проверяет, что ответ — объект с массивом в указанном поле. */
export function requireArrayField<R>(payload: unknown, field: string, resource: string): R {
  const record: Record<string, unknown> = requireRecord(payload, resource)

  if (!Array.isArray(record[field])) {
    throw unexpectedShapeError(resourceLabel(resource))
  }

  return payload as R
}

/** Проверяет, что ответ — объект со всеми перечисленными полями-массивами. */
export function requireArrayFields<R>(payload: unknown, fields: readonly string[], resource: string): R {
  const record: Record<string, unknown> = requireRecord(payload, resource)

  for (const field of fields) {
    if (!Array.isArray(record[field])) {
      throw unexpectedShapeError(resourceLabel(resource))
    }
  }

  return payload as R
}
