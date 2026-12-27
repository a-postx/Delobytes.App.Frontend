import type {
  BillingInvoiceStatus,
  BillingSubscriptionStatus,
} from '@/services/api'
import { formatMoneyWithDecimals, formatNumber } from '@/utils/financeFormat'

export type BillingBadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'destructive'

const subscriptionStatusLabels: Record<BillingSubscriptionStatus, string> = {
  Active: 'Активна',
  Suspended: 'Приостановлена',
  Expired: 'Истекла',
}

const subscriptionStatusVariants: Record<BillingSubscriptionStatus, BillingBadgeVariant> = {
  Active: 'success',
  Suspended: 'destructive',
  Expired: 'warning',
}

const invoiceStatusLabels: Record<BillingInvoiceStatus, string> = {
  Issued: 'Ожидает оплаты',
  Paid: 'Оплачен',
  Canceled: 'Отменён',
}

const invoiceStatusVariants: Record<BillingInvoiceStatus, BillingBadgeVariant> = {
  Issued: 'warning',
  Paid: 'success',
  Canceled: 'secondary',
}

export function formatAmount(amount: number, currency: string): string {
  return formatMoneyWithDecimals(amount, currency)
}

export function formatUsageNumber(value: number): string {
  return formatNumber(value)
}

export function formatBillingLimit(value: number | null): string {
  return value === null ? 'без ограничений' : formatUsageNumber(value)
}

export function formatBillingDate(value: string | null): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function subscriptionStatusLabel(status: BillingSubscriptionStatus): string {
  return subscriptionStatusLabels[status] ?? status
}

export function subscriptionStatusVariant(status: BillingSubscriptionStatus): BillingBadgeVariant {
  return subscriptionStatusVariants[status] ?? 'secondary'
}

export function invoiceStatusLabel(status: BillingInvoiceStatus): string {
  return invoiceStatusLabels[status] ?? status
}

export function invoiceStatusVariant(status: BillingInvoiceStatus): BillingBadgeVariant {
  return invoiceStatusVariants[status] ?? 'secondary'
}
