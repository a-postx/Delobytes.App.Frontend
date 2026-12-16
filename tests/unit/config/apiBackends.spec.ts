import { describe, expect, it } from 'vitest'
import {
  LOCAL_API_BASE_URL,
  PRODUCTION_API_BASE_URL,
  TEST_API_BASE_URL,
  parseConfiguredApiBaseUrl,
  resolveApiBaseUrl,
} from '@/config/apiBackends'

describe('resolveApiBaseUrl', () => {
  it('сопоставляет production-хосты с production API', () => {
    expect(resolveApiBaseUrl('app.delobytes.ru')).toBe(PRODUCTION_API_BASE_URL)
    expect(resolveApiBaseUrl('www.app.delobytes.ru')).toBe(PRODUCTION_API_BASE_URL)
  })

  it('сопоставляет test-хосты с test API', () => {
    expect(resolveApiBaseUrl('test.app.delobytes.ru')).toBe(TEST_API_BASE_URL)
    expect(resolveApiBaseUrl('app.test.delobytes.ru')).toBe(TEST_API_BASE_URL)
  })

  it('сопоставляет локальные хосты с локальным API', () => {
    expect(resolveApiBaseUrl('localhost')).toBe(LOCAL_API_BASE_URL)
    expect(resolveApiBaseUrl('127.0.0.1')).toBe(LOCAL_API_BASE_URL)
  })

  it('нормализует регистр, пробелы и завершающую точку хоста', () => {
    expect(resolveApiBaseUrl('  APP.Delobytes.RU.  ')).toBe(PRODUCTION_API_BASE_URL)
  })

  it('не откатывается на production для неизвестного хоста', () => {
    expect(() => resolveApiBaseUrl('preview.example.com')).toThrow(
      /Не удалось определить адрес API для хоста «preview\.example\.com»/,
    )
  })

  it('сообщает об ошибке конфигурации для неизвестного хоста', () => {
    expect(() => resolveApiBaseUrl('preview.example.com')).toThrow(/VITE_API_URL/)
  })

  it('использует явный VITE_API_URL для известного и неизвестного хоста', () => {
    expect(resolveApiBaseUrl('app.delobytes.ru', 'https://staging-api.example.com/'))
      .toBe('https://staging-api.example.com')
    expect(resolveApiBaseUrl('preview.example.com', 'https://staging-api.example.com'))
      .toBe('https://staging-api.example.com')
  })

  it('игнорирует пустой VITE_API_URL и падает на неизвестном хосте', () => {
    expect(resolveApiBaseUrl('localhost', '   ')).toBe(LOCAL_API_BASE_URL)
    expect(() => resolveApiBaseUrl('preview.example.com', '   ')).toThrow(/Не удалось определить адрес API/)
  })

  it('отклоняет некорректный VITE_API_URL вместо тихого отката', () => {
    expect(() => resolveApiBaseUrl('localhost', 'not-a-url')).toThrow(/Некорректный VITE_API_URL/)
    expect(() => resolveApiBaseUrl('localhost', 'ftp://api.example.com')).toThrow(/http и https/)
  })

  it('падает на пустом hostname без явного API', () => {
    expect(() => resolveApiBaseUrl('   ')).toThrow(/Не удалось определить адрес API/)
  })
})

describe('parseConfiguredApiBaseUrl', () => {
  it('возвращает null для отсутствующего или пустого значения', () => {
    expect(parseConfiguredApiBaseUrl(undefined)).toBeNull()
    expect(parseConfiguredApiBaseUrl('')).toBeNull()
    expect(parseConfiguredApiBaseUrl('  ')).toBeNull()
  })

  it('возвращает валидный адрес без завершающего слэша', () => {
    expect(parseConfiguredApiBaseUrl(' https://api.example.com/// ')).toBe('https://api.example.com')
    expect(parseConfiguredApiBaseUrl('http://localhost:5245')).toBe('http://localhost:5245')
  })

  it('отклоняет относительный и неподдерживаемый URL', () => {
    expect(() => parseConfiguredApiBaseUrl('/api')).toThrow(/Некорректный VITE_API_URL/)
    expect(() => parseConfiguredApiBaseUrl('ftp://api.example.com')).toThrow(/http и https/)
  })
})