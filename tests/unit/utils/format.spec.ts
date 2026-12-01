import { describe, expect, it } from 'vitest'
import { formatDateTime, formatIsoDateOnly } from '@/utils/format'

describe('formatDateTime', () => {
  it('печатает дату и время по-русски, а не в en-US', () => {
    const result: string = formatDateTime('2026-12-01T05:14:00Z', 'UTC')

    expect(result).toBe('01.12.2026, 05:14')
    expect(result).not.toContain('AM')
  })

  it('переводит время в часовой пояс тенанта', () => {
    // Самара — UTC+4: снимок, записанный в 05:14 UTC, для пользователя сделан в 09:14.
    expect(formatDateTime('2026-12-01T05:14:00Z', 'Europe/Samara')).toBe('01.12.2026, 09:14')
  })
})

describe('formatIsoDateOnly', () => {
  it('печатает календарную дату без сдвига по часовому поясу', () => {
    expect(formatIsoDateOnly('2026-12-01')).toBe('01.12.2026')
    expect(formatIsoDateOnly('2026-12-01T23:00:00Z')).toBe('01.12.2026')
  })
})
