import type { Component } from 'vue'
import { Minus, TrendingDown, TrendingUp } from 'lucide-vue-next'
import type { ComponentCategory } from '@/types/bom'
import type { ComponentItem } from '@/services/api'

/** Цвет бейджа категории в таблице состава и в детализации расчёта. */
export const categoryBadgeVariant: Record<ComponentCategory, 'secondary' | 'warning' | 'success'> = {
  Material: 'secondary',
  Logistics: 'warning',
  Packaging: 'success',
}

/** Округление до копеек: без него погрешность float даст «+0,00 ₽» с жёлтым бейджем. */
export const roundMoney = (value: number): number => Math.round(value * 100) / 100

export interface DeltaPresentation {
  variant: 'success' | 'warning' | 'secondary'
  icon: Component
}

/** Рост себестоимости — предупреждение, снижение — успех, без изменений — нейтральный. */
export const deltaPresentation = (value: number): DeltaPresentation => {
  const rounded: number = roundMoney(value)
  if (rounded < 0) {
    return { variant: 'success', icon: TrendingDown }
  }
  if (rounded > 0) {
    return { variant: 'warning', icon: TrendingUp }
  }
  return { variant: 'secondary', icon: Minus }
}

export type ComponentDisplayInfo = { name: string; unit: ComponentItem['unit']; category: ComponentCategory | null }