import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ERROR_MESSAGE,
  extractErrorCode,
  extractErrorMessage,
  extractFieldErrors,
  extractResponseStatus,
  toApiError,
} from '@/services/api/errors'

describe('extractErrorMessage', () => {
  it('returns server message from response body', () => {
    const error = { response: { data: { message: 'Invalid email or password.' } } }
    expect(extractErrorMessage(error)).toBe('Invalid email or password.')
  })

  it('returns server message over custom fallback', () => {
    const error = { response: { data: { message: 'User already exists.' } } }
    expect(extractErrorMessage(error, 'Fallback text')).toBe('User already exists.')
  })

  it('returns custom fallback when response has no message field', () => {
    const error = { response: { data: {} } }
    expect(extractErrorMessage(error, 'Custom fallback')).toBe('Custom fallback')
  })

  it('returns custom fallback when there is no response (network error)', () => {
    const error = { request: {}, message: 'Network Error' }
    expect(extractErrorMessage(error, 'Custom fallback')).toBe('Custom fallback')
  })

  it('returns default fallback when no fallback argument is provided', () => {
    const error = { response: { data: {} } }
    expect(extractErrorMessage(error)).toBe(DEFAULT_ERROR_MESSAGE)
  })

  it('returns default fallback for null error', () => {
    expect(extractErrorMessage(null)).toBe(DEFAULT_ERROR_MESSAGE)
  })

  it('returns default fallback for undefined error', () => {
    expect(extractErrorMessage(undefined)).toBe(DEFAULT_ERROR_MESSAGE)
  })
})

describe('extractErrorCode', () => {
  it('returns code from response body', () => {
    expect(extractErrorCode({ response: { data: { code: 'common.forbidden' } } })).toBe('common.forbidden')
  })

  it('returns null when code is missing or not a string', () => {
    expect(extractErrorCode({ response: { data: {} } })).toBeNull()
    expect(extractErrorCode({ response: { data: { code: 42 } } })).toBeNull()
    expect(extractErrorCode(new Error('Network Error'))).toBeNull()
  })
})

describe('extractFieldErrors', () => {
  it('returns validation errors map', () => {
    const errors = { Email: ['Required'] }
    expect(extractFieldErrors({ response: { data: { errors } } })).toEqual(errors)
  })

  it('returns null for missing or invalid errors payload', () => {
    expect(extractFieldErrors({ response: { data: {} } })).toBeNull()
    expect(extractFieldErrors({ response: { data: { errors: [] } } })).toBeNull()
    expect(extractFieldErrors(null)).toBeNull()
  })
})

describe('extractResponseStatus', () => {
  it('returns numeric HTTP status', () => {
    expect(extractResponseStatus({ response: { status: 404 } })).toBe(404)
  })

  it('returns 0 when no response is available', () => {
    expect(extractResponseStatus({ request: {} })).toBe(0)
    expect(extractResponseStatus(new Error('boom'))).toBe(0)
  })
})

describe('toApiError', () => {
  it('normalizes a response error', () => {
    const error = {
      response: {
        status: 422,
        data: {
          code: 'common.validation_failed',
          message: 'Проверьте данные',
          errors: { email: ['Некорректный адрес'] },
        },
      },
    }

    expect(toApiError(error, 'Fallback')).toEqual({
      code: 'common.validation_failed',
      message: 'Проверьте данные',
      status: 422,
      errors: { email: ['Некорректный адрес'] },
    })
  })

  it('uses fallback and status 0 for a network error', () => {
    expect(toApiError(new Error('Network Error'), 'Нет связи')).toEqual({
      code: 'common.unexpected_error',
      message: 'Нет связи',
      status: 0,
      errors: undefined,
    })
  })
})
