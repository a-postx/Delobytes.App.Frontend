import type { CalendarDate } from '@internationalized/date'

export type DateRangePresetId = 'week' | 'month' | 'quarter' | 'year'

export interface DateRangePreset {
  id: DateRangePresetId
  label: string
}

export const DATE_RANGE_PRESETS: DateRangePreset[] = [
  { id: 'week', label: '7 дней' },
  { id: 'month', label: 'Месяц' },
  { id: 'quarter', label: 'Квартал' },
  { id: 'year', label: 'Год' },
]

export interface DateRangePresetRange {
  from: CalendarDate
  to: CalendarDate
}

export function resolvePreset(id: DateRangePresetId, today: CalendarDate): DateRangePresetRange {
  switch (id) {
    case 'week':
      return { from: today.subtract({ days: 6 }), to: today }
    case 'month':
      return { from: today.subtract({ days: 29 }), to: today }
    case 'quarter':
      return { from: today.subtract({ days: 89 }), to: today }
    case 'year':
      return { from: today.subtract({ years: 1 }).add({ days: 1 }), to: today }
  }
}

export function matchPreset(
  from: CalendarDate,
  to: CalendarDate,
  today: CalendarDate,
): DateRangePresetId | null {
  for (const preset of DATE_RANGE_PRESETS) {
    const resolved: DateRangePresetRange = resolvePreset(preset.id, today)
    if (resolved.from.compare(from) === 0 && resolved.to.compare(to) === 0) {
      return preset.id
    }
  }
  return null
}
