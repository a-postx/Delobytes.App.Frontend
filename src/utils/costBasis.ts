import type {
  BomLineItem,
  CostBasis,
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
 * Состав, действовавший на дату: строки с интервалом [validFrom, validTo).
 * При пересечении интервалов одного компонента берётся версия с самой поздней
 * validFrom, как в расчёте на бэкенде. Порядок строк — по названию компонента,
 * чтобы исторический просмотр совпадал с редактором действующего состава.
 */
export function compositionAt(lines: readonly BomLineItem[], asOf: string): BomLineItem[] {
  const effective: BomLineItem[] = lines.filter(
    line => line.validFrom <= asOf && (line.validTo === null || asOf < line.validTo),
  )

  const byComponent: Map<string, BomLineItem> = new Map<string, BomLineItem>()
  for (const line of effective) {
    const current: BomLineItem | undefined = byComponent.get(line.componentId)
    const isNewer: boolean = current === undefined
      || line.validFrom > current.validFrom
      || (line.validFrom === current.validFrom && line.createdAt > current.createdAt)
    if (isNewer) {
      byComponent.set(line.componentId, line)
    }
  }

  return Array.from(byComponent.values()).sort((a: BomLineItem, b: BomLineItem): number => {
    const byName: number = (a.component?.name ?? '').localeCompare(b.component?.name ?? '', 'ru')
    return byName !== 0 ? byName : a.componentId.localeCompare(b.componentId)
  })
}

/**
 * Режим, в котором товар впервые получил себестоимость. Нужен для дат раньше первой записи:
 * там источника ещё не было, и отображение должно следовать первому заданному режиму,
 * а не переключаться самовольно. Пустые интервалы (validFrom === validTo) не считаются:
 * такая версия была закрыта в день создания и фактически никогда не действовала.
 */
export function firstAssignedBasis(
  versions: readonly ProductDirectCostVersionDto[],
  bomLines: readonly BomLineItem[],
): CostBasis | null {
  const earliestDirect: string | null = versions
    .filter(version => version.validTo === null || version.validFrom < version.validTo)
    .reduce<string | null>(
      (earliest, version) => (earliest === null || version.validFrom < earliest ? version.validFrom : earliest),
      null,
    )

  const earliestComposition: string | null = bomLines
    .filter(line => line.validTo === null || line.validFrom < line.validTo)
    .reduce<string | null>(
      (earliest, line) => (earliest === null || line.validFrom < earliest ? line.validFrom : earliest),
      null,
    )

  if (earliestDirect === null && earliestComposition === null) {
    return null
  }
  if (earliestComposition === null) {
    return 'DirectCost'
  }
  if (earliestDirect === null) {
    return 'Components'
  }
  return earliestDirect <= earliestComposition ? 'DirectCost' : 'Components'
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

