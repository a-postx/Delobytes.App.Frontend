import type {
  BomLineItem,
  CostWarningDto,
  ProductDirectCostVersionDto,
  SetProductCostBasisItem,
} from '@/types/bom'

/**
 * Разбор суммы, введённой пользователем вручную.
 *
 * Ввод приходит как есть: «232,00», «1 234,50», «232.5», иногда с пробелами
 * и знаком валюты. Разделитель дробной части — запятая или точка, всё
 * остальное отбрасывается, иначе parseFloat вернул бы 232 из «232,00 ₽».
 */
export function parseAmountInput(text: string): number {
  const cleaned: string = String(text ?? '').replace(/[^\d.,-]/g, '')
  if (cleaned === '') {
    return Number.NaN
  }

  const lastComma: number = cleaned.lastIndexOf(',')
  const lastDot: number = cleaned.lastIndexOf('.')
  let normalized: string

  if (lastComma !== -1 && lastDot !== -1) {
    // Оба разделителя: дробный — последний из них, тысячный отбрасывается.
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = cleaned.replace(/,/g, '')
    }
  } else {
    normalized = cleaned.replace(',', '.')
  }

  const value: number = Number.parseFloat(normalized)
  return Number.isFinite(value) ? value : Number.NaN
}

/** Округление до копеек: иначе float даст «+0,00 ₽» и лишнюю дельту. */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Сумма в виде для поля ввода: без валюты и разрядов пробелами. */
export function formatAmountInput(value: number): string {
  if (!Number.isFinite(value)) {
    return ''
  }
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export interface AmountValidation {
  ok: boolean
  /** Значение в копейках-точности; null, если ввод не принят. */
  value: number | null
  message: string
}

/** Верхняя граница — защита от опечатки с лишними нулями, а не бизнес-правило. */
const MAX_DIRECT_COST: number = 999_999_999

export function validateDirectCostAmount(text: string): AmountValidation {
  if (String(text ?? '').trim() === '') {
    return { ok: false, value: null, message: 'Введите сумму' }
  }

  const parsed: number = parseAmountInput(text)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, value: null, message: 'Сумма должна быть больше нуля' }
  }

  if (parsed > MAX_DIRECT_COST) {
    return { ok: false, value: null, message: 'Сумма слишком большая' }
  }

  return { ok: true, value: roundMoney(parsed), message: '' }
}

/**
 * Версия цифры, действующая на дату. Интервал полуоткрытый [validFrom, validTo):
 * validTo — первый день, когда версия уже не действует, поэтому строгое `<`.
 */
export function versionInForceAt(
  versions: readonly ProductDirectCostVersionDto[],
  asOf: string,
): ProductDirectCostVersionDto | null {
  let found: ProductDirectCostVersionDto | null = null

  for (const version of versions) {
    if (version.validFrom <= asOf && (version.validTo === null || asOf < version.validTo)) {
      found = version
    }
  }

  return found
}

/** Предыдущая версия относительно указанной даты начала — база для «было / стало». */
export function previousVersionBefore(
  versions: readonly ProductDirectCostVersionDto[],
  validFrom: string,
): ProductDirectCostVersionDto | null {
  let previous: ProductDirectCostVersionDto | null = null

  for (const version of versions) {
    if (version.validFrom >= validFrom) {
      continue
    }
    if (previous === null || version.validFrom > previous.validFrom) {
      previous = version
    }
  }

  return previous
}

/**
 * Одновременно действующие состав и цифра — дефект данных, который расчёт
 * помечает неполным. UI обязан показать это как ошибку, а не выбирать молча.
 */
export function hasBasisConflict(warnings: readonly CostWarningDto[]): boolean {
  return warnings.some(warning => warning.type === 'ConflictingCostBasis')
}

/**
 * Последняя версия состава из истории — то, что нужно вернуть при переходе
 * с цифры обратно на покомпонентный расчёт. Перезапись состава закрывает все
 * открытые строки одной датой и добавляет новые с той же validFrom, поэтому
 * версия — это группа строк с одинаковой датой начала действия.
 */
export function pickLatestCompositionLines(lines: readonly BomLineItem[]): SetProductCostBasisItem[] {
  if (lines.length === 0) {
    return []
  }

  let latestValidFrom: string = lines[0].validFrom
  for (const line of lines) {
    if (line.validFrom > latestValidFrom) {
      latestValidFrom = line.validFrom
    }
  }

  return lines
    .filter(line => line.validFrom === latestValidFrom)
    .map(line => ({ componentId: line.componentId, quantity: line.quantity }))
}

/** Причина фиксации снимка в истории себестоимости. */
const TRIGGER_LABELS: Record<string, string> = {
  BomChanged: 'Изменился состав',
  BomLineRemoved: 'Удалили строку состава',
  ComponentPriceChanged: 'Изменилась цена компонента',
  WorkRateChanged: 'Изменилась норма выработки',
  WorkRateRemoved: 'Удалили норму выработки',
  CostBasisChanged: 'Переключили источник себестоимости',
  DirectCostChanged: 'Изменилась цифра себестоимости',
  DirectCostRemoved: 'Цифра себестоимости отозвана',
}

export function triggerLabel(reason: string): string {
  return TRIGGER_LABELS[reason] ?? reason
}
