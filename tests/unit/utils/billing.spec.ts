import { describe, expect, it } from 'vitest'
import {
  formatAmount,
  formatBillingDate,
  formatBillingLimit,
  invoiceStatusLabel,
  invoiceStatusVariant,
  subscriptionStatusLabel,
  subscriptionStatusVariant,
} from '@/utils/billing'

describe('billing utils', () => {
  it('formats ruble amounts with two decimals', () => {
    expect(formatAmount(9900, 'RUB')).toContain('9')
    expect(formatAmount(9900, 'RUB')).toContain('900,00')
  })

  it('formats null limit as unlimited', () => {
    expect(formatBillingLimit(null)).toBe('без ограничений')
    expect(formatBillingLimit(100000)).toContain('100')
  })

  it('formats dates and handles null/invalid values', () => {
    expect(formatBillingDate('2026-12-27T10:00:00Z')).toBe('27.12.2026')
    expect(formatBillingDate(null)).toBe('—')
    expect(formatBillingDate('not-a-date')).toBe('—')
  })

  it('maps subscription statuses to labels and badge variants', () => {
    expect(subscriptionStatusLabel('Active')).toBe('Активна')
    expect(subscriptionStatusLabel('Suspended')).toBe('Приостановлена')
    expect(subscriptionStatusLabel('Expired')).toBe('Истекла')
    expect(subscriptionStatusVariant('Active')).toBe('success')
    expect(subscriptionStatusVariant('Suspended')).toBe('destructive')
  })

  it('maps invoice statuses to labels and badge variants', () => {
    expect(invoiceStatusLabel('Issued')).toBe('Ожидает оплаты')
    expect(invoiceStatusLabel('Paid')).toBe('Оплачен')
    expect(invoiceStatusLabel('Canceled')).toBe('Отменён')
    expect(invoiceStatusVariant('Paid')).toBe('success')
    expect(invoiceStatusVariant('Issued')).toBe('warning')
  })
})
