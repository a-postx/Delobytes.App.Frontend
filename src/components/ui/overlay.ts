/**
 * Уровни фона модальных окон. Значение выбирается по смыслу действия, а не по вкусу:
 * form — ввод данных, confirm — изменение данных, critical — необратимое действие.
 */
export type OverlayVariant = 'form' | 'confirm' | 'critical'

export const overlayVariantClass: Record<OverlayVariant, string> = {
  form: 'overlay-form',
  confirm: 'overlay-confirm',
  critical: 'overlay-critical',
}
