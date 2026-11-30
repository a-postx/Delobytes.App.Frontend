import type { ProductDirectCostVersionDto } from '@/types/bom'

/** Точка на графике: дата начала версии и её сумма в координатах процентов. */
export interface VersionChartPoint {
  id: string
  date: string
  amount: number
  xPercent: number
  yPercent: number
  /** Черновая точка — то, что появится после сохранения, а не сохранённая версия. */
  pending: boolean
}

export interface VersionChartLayout {
  /** Ступени сохранённых версий. */
  linePath: string
  /** Пунктирная ступень от сегодняшней даты до правого края: только при вводе. */
  pendingPath: string | null
  areaPath: string
  points: VersionChartPoint[]
  todayPercent: number
  axisStartLabel: string
  axisEndLabel: string
}

export interface VersionChartOptions {
  today: string
  pendingAmount?: number | null
  /** Сколько дней после сегодня показывать, чтобы ступень не упиралась в край. */
  horizonDays?: number
  width?: number
  height?: number
}

const DEFAULT_WIDTH = 560
const DEFAULT_HEIGHT = 104
const DEFAULT_HORIZON_DAYS = 40
/** Доля диапазона сумм, добавленная сверху и снизу, чтобы ступени не липли к рамке. */
const VALUE_PADDING_SHARE = 0.15

const START_LABEL_FORMAT = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

function parseIsoDate(value: string): Date {
  const parts: string[] = value.split('-')
  return new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])))
}

function addDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days))
}

function shortLabel(date: Date): string {
  return START_LABEL_FORMAT.format(date).replace('.', '').trim()
}

function roundPercent(value: number): number {
  return Math.round(value * 1000) / 1000
}

/**
 * Раскладка ступенчатого графика версий единой цифры.
 *
 * Шаг строится по датам начала версий: сумма держится постоянной до следующей
 * версии, поэтому график читается как «сколько стоила единица в такой-то период».
 * Функция чистая и не зависит от DOM — её проверяют отдельно от компонента.
 */
export function buildVersionChart(
  versions: readonly ProductDirectCostVersionDto[],
  options: VersionChartOptions,
): VersionChartLayout | null {
  if (versions.length === 0) {
    return null
  }

  const width: number = options.width ?? DEFAULT_WIDTH
  const height: number = options.height ?? DEFAULT_HEIGHT
  const horizonDays: number = options.horizonDays ?? DEFAULT_HORIZON_DAYS
  const pendingAmount: number | null =
    typeof options.pendingAmount === 'number' && Number.isFinite(options.pendingAmount)
      ? options.pendingAmount
      : null

  const sorted: ProductDirectCostVersionDto[] = [...versions].sort((left, right) =>
    left.validFrom < right.validFrom ? -1 : left.validFrom > right.validFrom ? 1 : 0,
  )

  const startMs: number = parseIsoDate(sorted[0].validFrom).getTime()

  // Горизонт считается от сегодняшнего дня, но не раньше последней версии:
  // иначе точка будущей версии вышла бы за правый край.
  const lastValidFrom: string = sorted[sorted.length - 1].validFrom
  const endDate: Date = addDays(
    parseIsoDate(lastValidFrom > options.today ? lastValidFrom : options.today),
    horizonDays,
  )
  const endMs: number = endDate.getTime()

  const amounts: number[] = sorted.map(version => version.amountPerUnit)
  if (pendingAmount !== null) {
    amounts.push(pendingAmount)
  }

  const minValue: number = Math.min(...amounts)
  const maxValue: number = Math.max(...amounts)

  const span: number = maxValue - minValue || 1
  const lowValue: number = minValue - span * VALUE_PADDING_SHARE
  const highValue: number = maxValue + span * VALUE_PADDING_SHARE

  const xOf = (dateValue: string): number => {
    const clamped: number = Math.min(Math.max(parseIsoDate(dateValue).getTime(), startMs), endMs)
    return ((clamped - startMs) / (endMs - startMs)) * width
  }

  const yOf = (value: number): number => height - ((value - lowValue) / (highValue - lowValue)) * height

  let linePath = `M 0 ${yOf(sorted[0].amountPerUnit).toFixed(1)}`
  let current: number = sorted[0].amountPerUnit

  for (let index = 1; index < sorted.length; index++) {
    const version: ProductDirectCostVersionDto = sorted[index]
    const x: string = xOf(version.validFrom).toFixed(1)
    linePath += ` L ${x} ${yOf(current).toFixed(1)}`
    linePath += ` L ${x} ${yOf(version.amountPerUnit).toFixed(1)}`
    current = version.amountPerUnit
  }

  const solidEndX: number = pendingAmount === null ? width : xOf(options.today)
  linePath += ` L ${solidEndX.toFixed(1)} ${yOf(current).toFixed(1)}`

  const areaPath: string = `${linePath} L ${solidEndX.toFixed(1)} ${height} L 0 ${height} Z`

  let pendingPath: string | null = null
  if (pendingAmount !== null) {
    pendingPath =
      `M ${solidEndX.toFixed(1)} ${yOf(current).toFixed(1)}` +
      ` L ${solidEndX.toFixed(1)} ${yOf(pendingAmount).toFixed(1)}` +
      ` L ${width} ${yOf(pendingAmount).toFixed(1)}`
  }

  const points: VersionChartPoint[] = sorted.map(version => ({
    id: version.id,
    date: version.validFrom,
    amount: version.amountPerUnit,
    xPercent: roundPercent((xOf(version.validFrom) / width) * 100),
    yPercent: roundPercent((yOf(version.amountPerUnit) / height) * 100),
    pending: false,
  }))

  if (pendingAmount !== null) {
    points.push({
      id: 'pending',
      date: options.today,
      amount: pendingAmount,
      xPercent: roundPercent((xOf(options.today) / width) * 100),
      yPercent: roundPercent((yOf(pendingAmount) / height) * 100),
      pending: true,
    })
  }

  return {
    linePath,
    pendingPath,
    areaPath,
    points,
    todayPercent: roundPercent((xOf(options.today) / width) * 100),
    axisStartLabel: shortLabel(parseIsoDate(sorted[0].validFrom)),
    axisEndLabel: shortLabel(endDate),
  }
}
