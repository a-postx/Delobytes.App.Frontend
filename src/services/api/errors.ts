import type { ApiError } from '@/types/errors'

export const DEFAULT_ERROR_MESSAGE = 'Произошла ошибка. Попробуйте ещё раз.'

function responseOf(error: unknown): { data?: unknown; status?: unknown } | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }

  const response: unknown = (error as { response?: unknown }).response
  if (typeof response !== 'object' || response === null) {
    return null
  }

  return response as { data?: unknown; status?: unknown }
}

function responseDataOf(error: unknown): Record<string, unknown> | null {
  const data: unknown = responseOf(error)?.data

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null
  }

  return data as Record<string, unknown>
}

/**
 * Extracts a user-facing error message from an API error.
 * Priority: server response body "message" field → fallback.
 */
export function extractErrorMessage(
  error: unknown,
  fallback: string = DEFAULT_ERROR_MESSAGE,
): string {
  const message: unknown = responseDataOf(error)?.message

  return typeof message === 'string' && message.length > 0 ? message : fallback
}

/**
 * Extracts the machine-readable error code from an API error.
 * Returns null when the response does not follow the error envelope contract.
 */
export function extractErrorCode(error: unknown): string | null {
  const code: unknown = responseDataOf(error)?.code

  return typeof code === 'string' ? code : null
}

/**
 * Extracts per-field validation errors from an API error response.
 * Only populated for 400/422 responses. Matches ASP.NET ValidationProblemDetails format.
 */
export function extractFieldErrors(error: unknown): Record<string, readonly string[]> | null {
  const errors: unknown = responseDataOf(error)?.errors

  if (typeof errors !== 'object' || errors === null || Array.isArray(errors)) {
    return null
  }

  return errors as Record<string, readonly string[]>
}

/**
 * Extracts the HTTP status from an API error; 0 means no response was received
 * (network, timeout, DNS, CORS).
 */
export function extractResponseStatus(error: unknown): number {
  const status: unknown = responseOf(error)?.status

  return typeof status === 'number' ? status : 0
}

/**
 * Normalizes an unknown API failure into the domain-shaped ApiError used by UI and notification layers.
 */
export function toApiError(
  error: unknown,
  fallbackMessage: string = DEFAULT_ERROR_MESSAGE,
): ApiError {
  return {
    code: extractErrorCode(error) ?? 'common.unexpected_error',
    message: extractErrorMessage(error, fallbackMessage),
    status: extractResponseStatus(error),
    errors: extractFieldErrors(error) ?? undefined,
  }
}
