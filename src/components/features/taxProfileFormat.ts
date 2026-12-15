import { TAX_REGIME_OPTIONS, TaxRegime } from '@/services/api'
import { VatType } from '@/types'

export const VAT_TYPE_OPTIONS: readonly { value: VatType; label: string }[] = [
  { value: VatType.None, label: 'Без НДС' },
  { value: VatType.Five, label: '5%' },
  { value: VatType.Seven, label: '7%' },
]

export function vatLabel(vat: VatType): string {
  return VAT_TYPE_OPTIONS.find((option) => option.value === vat)?.label ?? '—'
}

export function vatMeta(vat: VatType): string {
  return vat === VatType.None ? 'Без НДС' : `ННДС ${vatLabel(vat)}`
}

export function regimeLabel(regime: TaxRegime): string {
  return TAX_REGIME_OPTIONS.find((option) => option.value === regime)?.label ?? '—'
}

export function parseIsoDate(value: string): Date | null {
  const [year, month, day] = value.split('-')

  if (!year || !month || !day) {
    return null
  }

  const date = new Date(Number(year), Number(month) - 1, Number(day))

  return Number.isNaN(date.getTime()) ? null : date
}

export function formatValidFrom(value: string): string {
  const date: Date | null = parseIsoDate(value)

  return date ? date.toLocaleDateString('ru-RU') : value
}

/**
 * День перед датой из ISO-строки: версия действует до начала следующей,
 * поэтому конец периода в истории — это день перед её `validFrom`.
 */
export function dayBefore(value: string): string {
  const date: Date | null = parseIsoDate(value)

  if (!date) {
    return value
  }

  date.setDate(date.getDate() - 1)

  const year: number = date.getFullYear()
  const month: string = String(date.getMonth() + 1).padStart(2, '0')
  const day: string = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}
