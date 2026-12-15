import { Unit } from '@/services/api'
import type { ComponentCategory } from '@/types/bom'
import { COMPONENT_CATEGORY_LABELS } from '@/types/bom'

export interface ComponentSelectOption<T> {
  value: T
  label: string
}

export const UNIT_OPTIONS: readonly ComponentSelectOption<Unit>[] = [
  { value: Unit.Piece, label: 'шт.' },
  { value: Unit.Kg, label: 'кг' },
  { value: Unit.Meter, label: 'м' },
  { value: Unit.Liter, label: 'л' },
  { value: Unit.Ml, label: 'мл' },
  { value: Unit.Gram, label: 'г' },
]

export const CATEGORY_OPTIONS: readonly ComponentSelectOption<ComponentCategory>[] = [
  { value: 'Material', label: COMPONENT_CATEGORY_LABELS.Material },
  { value: 'Logistics', label: COMPONENT_CATEGORY_LABELS.Logistics },
  { value: 'Packaging', label: COMPONENT_CATEGORY_LABELS.Packaging },
]

export const COMPONENT_SELECT_CLASS = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/[var(--focus-ring-alpha)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 mt-1'

export const componentUnitLabel = (unit: Unit): string =>
  UNIT_OPTIONS.find(option => option.value === unit)?.label ?? 'шт.'

export const componentCategoryLabel = (category: ComponentCategory): string =>
  COMPONENT_CATEGORY_LABELS[category] ?? COMPONENT_CATEGORY_LABELS.Material
