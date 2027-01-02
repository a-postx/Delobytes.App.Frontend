import type {
  PnlOverviewMargin,
  PnlOverviewResponse,
  PnlOverviewTaxes,
  PnlStatementRow,
  PnlStatementRowEffect,
  PnlStatementRowKind,
} from '@/types/finance'
import { taxProfileLabel } from '@/components/finance/overview/overviewModel'
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
} from '@/utils/financeFormat'

const ROW_LABELS: Record<string, string> = {
  revenue: 'Выручка',
  compensation: 'Компенсация скидок (СПП)',
  commission: 'Комиссия маркетплейса',
  acquiring: 'Эквайринг',
  deliveryFee: 'Логистика',
  refund: 'Возвраты',
  penalty: 'Штрафы',
  netRevenue: 'Чистая выручка',
  productionCost: 'Себестоимость продаж',
  margin: 'Маржинальная прибыль',
  opex: 'Расходы периода',
  operatingProfit: 'Операционная прибыль',
  tax: 'Налоги (оценка)',
  netProfit: 'Чистая прибыль',
}

export type PnlSummaryTone = 'positive' | 'negative' | 'neutral'

export interface PnlStatementDisplayRow {
  key: string
  kind: PnlStatementRowKind
  parentKey: string | null
  label: string
  note: string | null
  amountText: string
  shareText: string
  previousAmountText: string
  deltaText: string
  deltaPercentText: string
  effect: PnlStatementRowEffect
  isNegative: boolean
  hasChildren: boolean
  /** Set for the key totals when the period misses a channel's report. */
  badge: string | null
  /** Tooltip of the badge: what exactly is missing from the period. */
  badgeHint: string | null
}

export interface PnlStatementSummaryItem {
  key: string
  label: string
  valueText: string
  captionText: string | null
  captionTone: PnlSummaryTone
  valueNegative: boolean
  badge: string | null
  /** Tooltip of the badge: what exactly is missing from the period. */
  badgeHint: string | null
}

export interface PnlStatementDataLineItem {
  key: 'coverage' | 'overdue'
  text: string
  ok: boolean
}

export interface PnlStatementViewModel {
  rows: PnlStatementDisplayRow[]
  summary: PnlStatementSummaryItem[]
  dataLine: PnlStatementDataLineItem[]
  incomplete: boolean
}

const INCOMPLETE_BADGE = 'неполно'

const INCOMPLETE_ROW_KEYS: ReadonlySet<string> = new Set([
  'revenue',
  'netRevenue',
  'margin',
  'operatingProfit',
  'netProfit',
])

function rowLabel(row: PnlStatementRow): string {
  if (row.name !== null && row.name.trim() !== '') {
    return row.name
  }
  return ROW_LABELS[row.key] ?? row.key
}

function buildMarginNote(margin: PnlOverviewMargin): string | null {
  const parts: string[] = []

  if (margin.contributionMarginPercent !== null) {
    parts.push(`маржа ${formatPercent(margin.contributionMarginPercent, 1)} от чистой выручки`)
  }

  if (margin.returnOnSoldCostPercent !== null) {
    parts.push(`ROI ${formatPercent(margin.returnOnSoldCostPercent, 1)}`)
  }

  return parts.length > 0 ? parts.join(' · ') : null
}

function buildTaxNote(taxes: PnlOverviewTaxes): string | null {
  if (!taxes.hasTaxProfile) {
    return 'Налоговый профиль не задан'
  }

  return taxProfileLabel(taxes.lines)
}

function rowNote(row: PnlStatementRow, overview: PnlOverviewResponse): string | null {
  if (row.key === 'margin') {
    return buildMarginNote(overview.margin)
  }

  if (row.key === 'tax') {
    return buildTaxNote(overview.taxes)
  }

  return null
}

function formatRowAmount(
  row: PnlStatementRow,
  value: number | null,
  currency: string,
): string {
  // Components of the revenue and the periodic expenses are signed flows: the plus marks income.
  if (row.parentKey !== null) {
    return formatSignedMoney(value, currency)
  }

  return formatMoney(value, currency)
}

function buildDisplayRow(
  row: PnlStatementRow,
  overview: PnlOverviewResponse,
  currency: string,
  parentKeys: ReadonlySet<string>,
  incomplete: boolean,
  coverageHint: string,
): PnlStatementDisplayRow {
  const hasBadge: boolean = incomplete && INCOMPLETE_ROW_KEYS.has(row.key)
  return {
    key: row.key,
    kind: row.kind,
    parentKey: row.parentKey,
    label: rowLabel(row),
    note: rowNote(row, overview),
    amountText: formatRowAmount(row, row.amount, currency),
    shareText: formatPercent(row.shareOfRevenue, 1),
    previousAmountText: formatRowAmount(row, row.previousAmount, currency),
    deltaText: formatSignedMoney(row.deltaAmount, currency),
    deltaPercentText: formatSignedPercent(row.deltaPercent, 1),
    effect: row.effect,
    isNegative: row.amount !== null && row.amount < 0,
    hasChildren: parentKeys.has(row.key),
    badge: hasBadge ? INCOMPLETE_BADGE : null,
    badgeHint: hasBadge && coverageHint !== '' ? coverageHint : null,
  }
}

function deltaCaption(row: PnlStatementRow | undefined): string | null {
  if (!row || row.deltaPercent === null) {
    return null
  }

  return `${formatSignedPercent(row.deltaPercent, 1)} к пред. периоду`
}

function shareAndDeltaCaption(row: PnlStatementRow | undefined): string | null {
  if (!row) {
    return null
  }

  const parts: string[] = []

  if (row.shareOfRevenue !== null) {
    parts.push(`${formatPercent(row.shareOfRevenue, 1)} выручки`)
  }

  if (row.deltaPercent !== null) {
    parts.push(formatSignedPercent(row.deltaPercent, 1))
  }

  return parts.length > 0 ? parts.join(' · ') : null
}

function effectTone(effect: PnlStatementRowEffect | undefined): PnlSummaryTone {
  if (effect === 'Favourable') {
    return 'positive'
  }

  if (effect === 'Unfavourable') {
    return 'negative'
  }

  return 'neutral'
}

function buildSummary(
  rowsByKey: ReadonlyMap<string, PnlStatementRow>,
  overview: PnlOverviewResponse,
  currency: string,
  incomplete: boolean,
  coverageHint: string,
): PnlStatementSummaryItem[] {
  const badge: string | null = incomplete ? INCOMPLETE_BADGE : null;
  const badgeHint: string | null = incomplete && coverageHint !== '' ? coverageHint : null;
  const revenue: PnlStatementRow | undefined = rowsByKey.get('revenue')
  const margin: PnlStatementRow | undefined = rowsByKey.get('margin')
  const operatingProfit: PnlStatementRow | undefined = rowsByKey.get('operatingProfit')
  const netProfit: PnlStatementRow | undefined = rowsByKey.get('netProfit')

  const marginParts: string[] = []

  if (overview.margin.contributionMarginPercent !== null) {
    marginParts.push(`${formatPercent(overview.margin.contributionMarginPercent, 1)} от чистой выручки`)
  }

  if (margin?.deltaPercent !== null && margin?.deltaPercent !== undefined) {
    marginParts.push(formatSignedPercent(margin.deltaPercent, 1))
  }

  return [
    {
      key: 'revenue',
      label: 'Выручка',
      valueText: formatMoney(revenue?.amount ?? null, currency),
      captionText: deltaCaption(revenue),
      captionTone: effectTone(revenue?.effect),
      valueNegative: (revenue?.amount ?? 0) < 0,
      badge,
      badgeHint,
    },
    {
      key: 'margin',
      label: 'Маржинальная прибыль',
      valueText: formatMoney(margin?.amount ?? null, currency),
      captionText: marginParts.length > 0 ? marginParts.join(' · ') : null,
      captionTone: effectTone(margin?.effect),
      valueNegative: (margin?.amount ?? 0) < 0,
      badge,
      badgeHint,
    },
    {
      key: 'operatingProfit',
      label: 'Операционная прибыль',
      valueText: formatMoney(operatingProfit?.amount ?? null, currency),
      captionText: shareAndDeltaCaption(operatingProfit),
      captionTone: effectTone(operatingProfit?.effect),
      valueNegative: (operatingProfit?.amount ?? 0) < 0,
      badge,
      badgeHint,
    },
    {
      key: 'netProfit',
      label: 'Чистая прибыль',
      valueText: formatMoney(netProfit?.amount ?? null, currency),
      captionText: shareAndDeltaCaption(netProfit),
      captionTone: effectTone(netProfit?.effect),
      valueNegative: (netProfit?.amount ?? 0) < 0,
      badge,
      badgeHint,
    },
  ]
}

function buildDataLine(overview: PnlOverviewResponse): PnlStatementDataLineItem[] {
  const items: PnlStatementDataLineItem[] = []
  const coverage: number | null = overview.margin.coveragePercent

  if (coverage !== null) {
    const complete: boolean = overview.margin.isComplete || coverage >= 100
    const percentText: string = formatNumber(coverage, Number.isInteger(coverage) ? 0 : 1)
    items.push({
      key: 'coverage',
      ok: complete,
      text: complete
        ? 'Себестоимость известна для 100% выручки'
        : `Себестоимость известна для ${percentText}% выручки`,
    })
  }

  if (overview.totals !== null) {
    const overdueLines: number = overview.totals.overdueLines
    items.push({
      key: 'overdue',
      ok: overdueLines === 0,
      text: overdueLines === 0
        ? 'Просроченных документов нет'
        : `Просрочено документов: ${formatNumber(overdueLines)}`,
    })
  }

  return items
}

/**
 * Renders the statement rows the backend returns: the order, the sign and the totals come from the
 * API; the model only adds the Russian labels, notes and number formatting.
 */
export function buildPnlStatementView(
  overview: PnlOverviewResponse | null,
  currency: string,
  coverageHint = '',
): PnlStatementViewModel | null {
  if (overview === null || overview.statement === null) {
    return null
  }

  const parentKeys = new Set<string>()
  for (const row of overview.statement.rows) {
    if (row.parentKey !== null) {
      parentKeys.add(row.parentKey)
    }
  }

  const incomplete: boolean = overview.coverage != null && !overview.coverage.isComplete

  const rows: PnlStatementDisplayRow[] = overview.statement.rows.map((row: PnlStatementRow) =>
    buildDisplayRow(row, overview, currency, parentKeys, incomplete, coverageHint),
  )
  const rowsByKey = new Map<string, PnlStatementRow>(
    overview.statement.rows.map((row: PnlStatementRow) => [row.key, row]),
  )

  return {
    rows,
    summary: buildSummary(rowsByKey, overview, currency, incomplete, coverageHint),
    dataLine: buildDataLine(overview),
    incomplete,
  }
}
