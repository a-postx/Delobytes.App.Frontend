import { describe, expect, it } from 'vitest'
import type { BomLineItem, ProductDirectCostVersionDto } from '@/types/bom'
import {
  compositionAt,
  firstAssignedBasis,
  formatAmountInput,
  hasBasisConflict,
  parseAmountInput,
  pickLatestCompositionLines,
  previousVersionBefore,
  validateDirectCostAmount,
  versionInForceAt,
} from '@/utils/costBasis'

const version = (
  id: string,
  amountPerUnit: number,
  validFrom: string,
  validTo: string | null,
): ProductDirectCostVersionDto => ({
  id,
  amountPerUnit,
  validFrom,
  validTo,
  createdAt: `${validFrom}T00:00:00Z`,
})

const bomLine = (
  id: string,
  componentId: string,
  quantity: number,
  validFrom: string,
  validTo: string | null,
): BomLineItem => ({
  id,
  productId: 'p1',
  componentId,
  quantity,
  validFrom,
  validTo,
  createdAt: `${validFrom}T00:00:00Z`,
})

describe('parseAmountInput', () => {
  it('принимает сумму с запятой как разделителем', () => {
    expect(parseAmountInput('232,00')).toBe(232)
    expect(parseAmountInput('232,5')).toBe(232.5)
  })

  it('принимает точку и пробелы между разрядами', () => {
    expect(parseAmountInput('1 234,50')).toBe(1234.5)
    expect(parseAmountInput('232.50')).toBe(232.5)
  })

  it('отбрасывает знак валюты и текст вокруг числа', () => {
    expect(parseAmountInput('232,00 ₽')).toBe(232)
    expect(parseAmountInput('итого: 15')).toBe(15)
  })

  it('различает дробный и тысячный разделитель, когда есть оба', () => {
    expect(parseAmountInput('1.234,50')).toBe(1234.5)
    expect(parseAmountInput('1,234.50')).toBe(1234.5)
  })

  it('возвращает NaN для пустого и нечислового ввода', () => {
    expect(parseAmountInput('')).toBeNaN()
    expect(parseAmountInput('   ')).toBeNaN()
    expect(parseAmountInput('abc')).toBeNaN()
  })
})

describe('validateDirectCostAmount', () => {
  it('принимает положительную сумму и округляет до копеек', () => {
    expect(validateDirectCostAmount('232,456')).toEqual({ ok: true, value: 232.46, message: '' })
  })

  it('требует ввести сумму', () => {
    expect(validateDirectCostAmount('')).toEqual({ ok: false, value: null, message: 'Введите сумму' })
  })

  it('отклоняет ноль и отрицательные значения', () => {
    expect(validateDirectCostAmount('0').message).toBe('Сумма должна быть больше нуля')
    expect(validateDirectCostAmount('-5').ok).toBe(false)
  })

  it('отклоняет слишком большую сумму как опечатку', () => {
    expect(validateDirectCostAmount('1000000000').message).toBe('Сумма слишком большая')
  })
})

describe('formatAmountInput', () => {
  it('показывает сумму с двумя знаками и без валюты', () => {
    expect(formatAmountInput(232)).toBe('232,00')
    expect(formatAmountInput(1234.5)).toBe('1\u00A0234,50')
  })

  it('возвращает пустую строку для нечисла', () => {
    expect(formatAmountInput(Number.NaN)).toBe('')
  })
})

describe('versionInForceAt', () => {
  const versions = [
    version('v1', 198.4, '2026-02-01', '2026-04-01'),
    version('v2', 226, '2026-04-01', '2026-05-14'),
    version('v3', 232, '2026-05-14', null),
  ]

  it('находит версию, действующую на дату', () => {
    expect(versionInForceAt(versions, '2026-03-10')?.id).toBe('v1')
    expect(versionInForceAt(versions, '2026-05-14')?.id).toBe('v3')
  })

  it('трактует validTo как первый день, когда версия уже не действует', () => {
    expect(versionInForceAt(versions, '2026-04-01')?.id).toBe('v2')
    expect(versionInForceAt(versions, '2026-03-31')?.id).toBe('v1')
  })

  it('возвращает null, если версий нет', () => {
    expect(versionInForceAt([], '2026-05-14')).toBeNull()
  })
})

describe('previousVersionBefore', () => {
  const versions = [
    version('v1', 198.4, '2026-02-01', '2026-04-01'),
    version('v2', 226, '2026-04-01', '2026-05-14'),
    version('v3', 232, '2026-05-14', null),
  ]

  it('берёт версию с наибольшей датой начала, которая старше указанной', () => {
    expect(previousVersionBefore(versions, '2026-05-14')?.id).toBe('v2')
  })

  it('возвращает null для самой первой версии', () => {
    expect(previousVersionBefore(versions, '2026-02-01')).toBeNull()
  })
})

describe('hasBasisConflict', () => {
  it('видит предупреждение о двух действующих источниках', () => {
    expect(hasBasisConflict([{ type: 'ConflictingCostBasis', message: '' }])).toBe(true)
  })

  it('не реагирует на прочие предупреждения', () => {
    expect(hasBasisConflict([{ type: 'MissingComponentPrice', message: '' }])).toBe(false)
    expect(hasBasisConflict([])).toBe(false)
  })
})

describe('firstAssignedBasis', () => {
  it('возвращает режим самой ранней записи, а не последующий', () => {
    expect(firstAssignedBasis(
      [version('v1', 900, '2026-06-01', null)],
      [bomLine('a', 'c1', 2, '2026-05-01', '2026-06-01')],
    )).toBe('Components')
    expect(firstAssignedBasis(
      [version('v1', 900, '2026-05-01', '2026-06-01')],
      [bomLine('a', 'c1', 2, '2026-06-01', null)],
    )).toBe('DirectCost')
  })

  it('возвращает null, если источников не было никогда', () => {
    expect(firstAssignedBasis([], [])).toBeNull()
  })

  it('не считает пустой интервал записи заданным режимом', () => {
    expect(firstAssignedBasis(
      [version('v-empty', 900, '2026-05-01', '2026-05-01')],
      [bomLine('a', 'c1', 2, '2026-06-01', null)],
    )).toBe('Components')
  })
})

describe('compositionAt', () => {
  const withComponent = (line: BomLineItem, name: string): BomLineItem => ({
    ...line,
    component: { id: line.componentId, name, unit: 'Piece', category: 'Material' },
  })

  it('возвращает строки, действовавшие на дату, с учётом полуоткрытого интервала', () => {
    const lines = [
      withComponent(bomLine('a', 'c1', 2, '2026-02-01', '2026-05-14'), 'Ткань'),
      withComponent(bomLine('b', 'c2', 1, '2026-02-01', '2026-05-14'), 'Нить'),
    ]

    expect(compositionAt(lines, '2026-03-10').map(line => line.componentId)).toEqual(['c2', 'c1'])
    expect(compositionAt(lines, '2026-05-14')).toEqual([])
  })

  it('не показывает состав до даты его начала', () => {
    const lines = [withComponent(bomLine('a', 'c1', 2, '2026-05-12', null), 'Ткань')]

    expect(compositionAt(lines, '2026-05-11')).toEqual([])
  })

  it('при пересечении интервалов оставляет более позднюю версию компонента', () => {
    const lines = [
      withComponent(bomLine('a', 'c1', 2, '2026-02-01', null), 'Ткань'),
      withComponent(bomLine('b', 'c1', 5, '2026-03-01', null), 'Ткань'),
    ]

    const result = compositionAt(lines, '2026-03-10')
    expect(result).toHaveLength(1)
    expect(result[0].quantity).toBe(5)
  })
})

describe('pickLatestCompositionLines', () => {
  it('возвращает строки последней версии состава', () => {
    const lines = [
      bomLine('a', 'c1', 2, '2026-02-01', '2026-05-14'),
      bomLine('b', 'c2', 1, '2026-02-01', '2026-05-14'),
      bomLine('c', 'c2', 3, '2026-05-14', '2026-05-14'),
    ]

    expect(pickLatestCompositionLines(lines)).toEqual([{ componentId: 'c2', quantity: 3 }])
  })

  it('возвращает пустой список без истории', () => {
    expect(pickLatestCompositionLines([])).toEqual([])
  })
})
