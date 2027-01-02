import type {
  PnlPeriodMatrixRow,
  PnlPeriodRowCell,
  PnlPeriodSeriesPoint,
  PnlPeriodsColumn,
  PnlPeriodsResponse,
  PnlStatementRowKind,
} from '@/types/finance'
import { formatMoney, formatNumber, formatPercent, formatRangeLabel } from '@/utils/financeFormat'

export type PnlPeriodsDisplay = 'amount' | 'share'

export interface PnlPeriodsDisplayColumn {
  key: string
  label: string
  fullLabel: string
  includedFrom: string
  includedTo: string
  isPartial: boolean
}

export interface PnlPeriodsCellDisplay {
  key: string
  amountText: string
  shareText: string
  amount: number | null
}

export interface PnlPeriodsDisplayRow {
  key: string
  kind: PnlStatementRowKind
  label: string
  cells: PnlPeriodsCellDisplay[]
  total: PnlPeriodsCellDisplay
}

export interface PnlPeriodsChartPoint {
  label: string
  fullLabel: string
  isPartial: boolean
  revenue: number | null
  netProfit: number | null
}

export interface PnlPeriodsViewModel {
  columns: PnlPeriodsDisplayColumn[]
  rows: PnlPeriodsDisplayRow[]
  chartPoints: PnlPeriodsChartPoint[]
  currency: string
  isEmpty: boolean
}

const ROW_LABELS: Record<string, string> = {
  revenue: 'Выручка',
  deductions: 'Удержания каналов',
  netRevenue: 'Чистая выручка',
  productionCost: 'Себестоимость',
  margin: 'Маржинальная прибыль',
  opex: 'Расходы периода',
  operatingProfit: 'Операционная прибыль',
  tax: 'Налоги (оценка)',
  netProfit: 'Чистая прибыль',
}

const MONTHS_SHORT: string[] = [
  'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
]

function isoParts(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

function shortDate(iso: string): string {
  const { month, day } = isoParts(iso)
  return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}`
}

function columnLabel(
  column: PnlPeriodsColumn,
  granularity: PnlPeriodsResponse['granularity'],
  spansYears: boolean,
): string {
  const start = isoParts(column.periodStart)

  if (granularity === 'Month') {
    const month = MONTHS_SHORT[start.month - 1] ?? column.periodStart
    return spansYears ? `${month} ${start.year}` : month
  }

  return `${shortDate(column.periodStart)}–${shortDate(column.periodEnd)}`
}

function cellDisplay(cell: PnlPeriodRowCell, key: string): PnlPeriodsCellDisplay {
  return {
    key,
    amountText: cell.amount === null ? '—' : formatNumber(cell.amount, 0),
    shareText: formatPercent(cell.shareOfRevenue, 1),
    amount: cell.amount,
  }
}

function rowLabel(row: PnlPeriodMatrixRow): string {
  return ROW_LABELS[row.key] ?? row.key
}

/**
 * Renders the matrix returned by the API: the backend owns the rows, their order and every figure;
 * this model only adds Russian labels, period captions and number formatting.
 */
export function buildPnlPeriodsView(
  response: PnlPeriodsResponse | null,
  currencyFallback = 'RUB',
): PnlPeriodsViewModel | null {
  if (response === null) {
    return null
  }

  const currency = response.currency || currencyFallback
  const years = new Set<number>()
  for (const column of response.periods) {
    years.add(isoParts(column.periodStart).year)
    years.add(isoParts(column.periodEnd).year)
  }
  const spansYears = years.size > 1

  const columns: PnlPeriodsDisplayColumn[] = response.periods.map(
    (column: PnlPeriodsColumn) => {
      const fullLabel = formatRangeLabel(column.periodStart, column.periodEnd)
      return {
        key: `${column.periodStart}-${column.periodEnd}`,
        label: columnLabel(column, response.granularity, spansYears),
        fullLabel: column.isPartial ? `${fullLabel} · неполный` : fullLabel,
        includedFrom: column.includedFrom,
        includedTo: column.includedTo,
        isPartial: column.isPartial,
      }
    },
  )

  const rows: PnlPeriodsDisplayRow[] = response.rows.map((row: PnlPeriodMatrixRow) => ({
    key: row.key,
    kind: row.kind,
    label: rowLabel(row),
    cells: row.cells.map((cell: PnlPeriodRowCell, index: number) => {
      const columnKey = columns[index]?.key ?? String(index)
      return cellDisplay(cell, `${row.key}-${columnKey}`)
    }),
    total: cellDisplay(row.total, `${row.key}-total`),
  }))

  const chartPoints: PnlPeriodsChartPoint[] = response.series.map(
    (point: PnlPeriodSeriesPoint, index: number) => ({
      label: columns[index]?.label ?? shortDate(point.periodStart),
      fullLabel: formatRangeLabel(point.periodStart, point.periodEnd),
      isPartial: point.isPartial,
      revenue: point.revenueAmount,
      netProfit: point.netProfitAmount,
    }),
  )

  const isEmpty = response.periods.length === 0
    || rows.every((row: PnlPeriodsDisplayRow) => row.cells.every((cell) => cell.amount === null))

  return { columns, rows, chartPoints, currency, isEmpty }
}

export function formatPeriodCell(
  cell: PnlPeriodsCellDisplay,
  display: PnlPeriodsDisplay,
  currency: string,
): string {
  if (display === 'share') {
    return cell.shareText
  }

  return cell.amount === null ? '—' : formatMoney(cell.amount, currency, 0)
}
