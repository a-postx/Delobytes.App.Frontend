import type {
  PnlCoverageResponse,
  PnlCurrencyExclusion,
  PnlFeedChannelFreshness,
  PnlFeedFreshnessResponse,
  PnlOverviewAttention,
  PnlOverviewChannel,
  PnlOverviewKpi,
  PnlOverviewKpiKey,
  PnlOverviewMargin,
  PnlOverviewNetProfit,
  PnlOverviewPeriodExpenses,
  PnlOverviewResponse,
  PnlOverviewTaxLine,
  PnlOverviewTaxes,
  PnlProductRankingResponse,
  PnlSummaryRow,
  PnlTaxKind,
} from '@/types/finance'
import type { PnlAxisTick, PnlBarKind, PnlStatementRow } from '@/components/finance/types'
import type { BreakdownSegment } from '@/components/ui/breakdown-bar'
import type { RankListItem } from '@/components/ui/rank-list'
import type { StatsDelta, StatsStripItem } from '@/components/ui/stats-strip'
import type { ChannelBadgeVariant } from '@/utils/channelBadges'
import { channelDisplay, normalizeChannel } from '@/utils/channelBadges'
import type { FinanceGranularity, FinanceRange } from '@/utils/financePeriod'
import { rangeLengthInDays } from '@/utils/financePeriod'
import {
  MINUS,
  currencySymbol,
  formatCompactMoney,
  formatMoney,
  formatNumber,
  formatPercentagePoints,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
  formatTenantDateTime,
  formatTenantShortDateTime,
  pluralRu,
} from '@/utils/financeFormat'

const MONTHS_SHORT: string[] = [
  'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
]

const MONTHS_GENITIVE: string[] = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
]

const MONTHS_NOMINATIVE: string[] = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
]

interface IsoParts {
  year: number
  month: number
  day: number
}

function splitIso(iso: string): IsoParts {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function share(part: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0
  }
  return clamp((part / total) * 100, 0, 100)
}

export function coverageOf(row: PnlSummaryRow | null | undefined): number | null {
  if (!row || !row.revenueAmount || row.revenueAmount <= 0) {
    return null
  }
  return row.revenueWithMarginAmount / row.revenueAmount
}

export function provisionalShare(row: PnlSummaryRow | null | undefined): number | null {
  if (!row || !row.revenueAmount || row.revenueAmount <= 0) {
    return null
  }
  return (row.provisionalRevenueAmount / row.revenueAmount) * 100
}

function deltaOf(value: number | null | undefined, unit: 'percent' | 'points'): StatsDelta | undefined {
  if (value === null || value === undefined) {
    return undefined
  }

  if (value === 0) {
    return {
      text: unit === 'points' ? formatPercentagePoints(0) : '0,0%',
      direction: 'flat',
      tone: 'neutral',
    }
  }

  return {
    text: unit === 'points' ? formatPercentagePoints(value) : `${formatNumber(Math.abs(value), 1)}%`,
    direction: value > 0 ? 'up' : 'down',
    tone: value > 0 ? 'positive' : 'negative',
  }
}

function formatKpiValue(value: number | null | undefined, fractionDigits = 0): string {
  return value === null || value === undefined ? '—' : formatNumber(value, fractionDigits)
}

/**
 * KPI strip of the overview. The metrics and their movement are computed by the backend, which
 * already knows which values may be compared; the strip only decides how to print them.
 */
export function mapKpis(
  overview: PnlOverviewResponse | null,
  currency: string,
  coverageHint = '',
): StatsStripItem[] {
  const symbol: string = currencySymbol(currency)
  const empty: boolean = overview === null || overview.totals === null
  const coverageIncomplete: boolean = overview?.coverage != null && !overview.coverage.isComplete
  const badge: string | undefined = coverageIncomplete && !empty ? 'неполно' : undefined
  const badgeHint: string | undefined =
    badge !== undefined && coverageHint !== '' ? coverageHint : undefined
  const kpis: PnlOverviewKpi[] = overview?.kpis ?? []

  function find(key: PnlOverviewKpiKey): PnlOverviewKpi | undefined {
    return kpis.find((item: PnlOverviewKpi) => item.key === key)
  }

  const revenue: PnlOverviewKpi | undefined = find('Revenue')
  const netRevenue: PnlOverviewKpi | undefined = find('NetRevenue')
  const sold: PnlOverviewKpi | undefined = find('Sold')
  const averageCheck: PnlOverviewKpi | undefined = find('AverageCheck')
  const buyout: PnlOverviewKpi | undefined = find('Buyout')

  const revenueValue: number | null = revenue?.value ?? null
  const netValue: number | null = netRevenue?.value ?? null
  const buyoutValue: number | null = buyout?.value ?? null

  // A caption restates the figure next to it: it is a share of the same money, not a new metric.
  const netCaption: string | undefined =
    !empty && revenueValue !== null && revenueValue > 0 && netValue !== null
      ? `${formatPercent((netValue / revenueValue) * 100)} выручки после удержаний`
      : undefined

  const buyoutCaption: string | undefined =
    buyoutValue !== null ? `невыкуп ${formatPercent(100 - buyoutValue)}` : undefined

  return [
    {
      key: 'revenue',
      label: 'Выручка',
      value: empty ? '—' : formatKpiValue(revenueValue),
      unit: empty ? undefined : symbol,
      delta: coverageIncomplete ? undefined : deltaOf(revenue?.deltaPercent, 'percent'),
      badge,
      badgeHint,
    },
    {
      key: 'netRevenue',
      label: 'Чистая выручка',
      value: empty ? '—' : formatKpiValue(netValue),
      unit: empty ? undefined : symbol,
      caption: netCaption,
      badge,
      badgeHint,
    },
    {
      key: 'sold',
      label: 'Продано',
      value: empty ? '—' : formatKpiValue(sold?.value ?? 0),
      unit: empty ? undefined : 'шт',
      caption: empty ? undefined : `заказов ${formatNumber(overview?.totals?.quantityOrdered ?? 0)}`,
      delta: coverageIncomplete ? undefined : deltaOf(sold?.deltaPercent, 'percent'),
      badge,
      badgeHint,
    },
    {
      key: 'averageCheck',
      label: 'Средний чек',
      value: empty ? '—' : formatKpiValue(averageCheck?.value),
      unit: empty ? undefined : symbol,
      delta: coverageIncomplete ? undefined : deltaOf(averageCheck?.deltaPercent, 'percent'),
      badge,
      badgeHint,
    },
    {
      key: 'buyout',
      label: 'Выкуп',
      value: empty ? '—' : formatKpiValue(buyoutValue, 1),
      unit: empty ? undefined : '%',
      caption: buyoutCaption,
      delta: coverageIncomplete ? undefined : deltaOf(buyout?.deltaPoints, 'points'),
      badge,
      badgeHint,
    },
  ]
}

/**
 * How much of the margin the figures can describe: no line has a margin, some do, all do. The
 * component branches on this instead of guessing from three separate flags.
 */
export type MarginState = 'unavailable' | 'partial' | 'complete'

export interface MarginSplit {
  salesAmount: number | null
  noSaleAmount: number | null
  salesFormatted: string
  noSaleFormatted: string
}

export interface MarginCallout {
  title: string
  description: string
}

export interface MarginSummary {
  state: MarginState
  margin: number | null
  marginFormatted: string
  currency: string
  /** Null when the margin covers the whole revenue: a badge would then restate «100%». */
  badgeLabel: string | null
  badgeVariant: 'warning' | 'muted'
  /** Share of the revenue with a known and complete cost, 0..1, as the backend measured it. */
  coverage: number | null
  coverageLabel: string
  split: MarginSplit | null
  callout: MarginCallout | null
  contributionPercent: string
  roiPercent: string
  delta?: StatsDelta
  partial: boolean
}

/**
 * Margin block of the card. The amount, its coverage and the comparison come from the backend,
 * which knows which populations may be compared; this function only formats them and derives the
 * state the template branches on.
 *
 * @param margin Margin of the period with its coverage figures.
 * @param currency Reporting currency of the card.
 * @param totals Totals of the period: only the margin split is read from them, so a caller that
 * shows the amount alone can omit them.
 */
export function buildMarginSummary(
  margin: PnlOverviewMargin | null,
  currency: string,
  totals: PnlSummaryRow | null = null,
): MarginSummary {
  const amount: number | null = margin?.amount ?? null
  const coverage: number | null = margin?.coveragePercent == null
    ? null
    : margin.coveragePercent / 100
  const state: MarginState = amount === null
    ? 'unavailable'
    : margin?.isComplete === true ? 'complete' : 'partial'

  // A sold line without a complete cost and a line that never sold are different populations:
  // the first has no margin at all, the second carries its net revenue as the result. The split
  // exists only when the second one does, otherwise there is nothing to explain.
  const split: MarginSplit | null =
    totals !== null
    && (totals.marginFromSalesAmount !== null || totals.marginWithoutSaleAmount !== null)
      ? {
          salesAmount: totals.marginFromSalesAmount,
          noSaleAmount: totals.marginWithoutSaleAmount,
          salesFormatted: formatMoney(totals.marginFromSalesAmount, currency),
          noSaleFormatted: formatMoney(totals.marginWithoutSaleAmount, currency),
        }
      : null

  const badgeLabel: string | null = state === 'complete'
    ? null
    : state === 'unavailable' || coverage === null
      ? 'нет данных'
      : `${formatNumber(coverage * 100, 0)}% выручки`

  const uncoveredPercent: number | null =
    coverage === null ? null : Math.max(0, Math.min(100, Math.round((1 - coverage) * 100)))

  const withoutCostAmount: number = totals?.netRevenueWithoutCostAmount ?? 0

  const callout: MarginCallout | null =
    state === 'complete'
      ? null
      : withoutCostAmount > 0 && uncoveredPercent !== null && uncoveredPercent > 0
        ? {
            title: `${formatNumber(uncoveredPercent, 0)}% выручки (чистая выручка ${formatMoney(withoutCostAmount, currency)}) не участвует в расчёте прибыли`,
            description:
              'У проданных товаров не указана себестоимость - они исключены из расчёта, чтобы не завышать маржу.',
          }
        : {
            title:
              uncoveredPercent !== null && uncoveredPercent > 0
                ? `${formatNumber(uncoveredPercent, 0)}% выручки не участвует в расчёте прибыли`
                : 'Себестоимость заполнена не для всех проданных товаров',
            description:
              'Укажите себестоимость товаров, чтобы увидеть полную маржинальную прибыль по всем продажам.',
          }

  return {
    state,
    margin: amount,
    marginFormatted: formatMoney(amount, currency),
    currency,
    badgeLabel,
    badgeVariant: state === 'unavailable' ? 'muted' : 'warning',
    coverage,
    coverageLabel: coverage === null
      ? 'покрытие неизвестно'
      : `${formatNumber(coverage * 100, 0)} из 100% выручки`,
    split,
    callout,
    contributionPercent: formatPercent(margin?.contributionMarginPercent),
    roiPercent: formatPercent(margin?.returnOnSoldCostPercent),
    delta: deltaOf(margin?.deltaPercent, 'percent'),
    partial: state === 'partial',
  }
}

const TAX_ROW_CLASS: Record<PnlTaxKind, string> = {
  UsnIncome: 'bg-primary',
  Vat: 'bg-info',
}

const TAX_SEGMENT_CLASS: Record<PnlTaxKind, string> = {
  UsnIncome: 'bg-primary/[.55]',
  Vat: 'bg-info/[.55]',
}

const EXPENSE_SEGMENT_CLASSES: string[] = [
  'bg-primary/[.45]',
  'bg-chart-3/[.55]',
  'bg-info/[.45]',
  'bg-warning/[.45]',
  'bg-destructive/[.35]',
]

function formatTaxRate(ratePercent: number): string {
  return formatPercent(ratePercent, Number.isInteger(ratePercent) ? 0 : 1)
}

function uniqueRateLabels(lines: PnlOverviewTaxLine[]): string[] {
  const labels: string[] = []
  for (const line of lines) {
    const label: string = formatTaxRate(line.ratePercent)
    if (!labels.includes(label)) {
      labels.push(label)
    }
  }
  return labels
}

export function taxProfileLabel(lines: PnlOverviewTaxLine[]): string | null {
  const usnRates: string[] = uniqueRateLabels(lines.filter((line) => line.kind === 'UsnIncome'))
  const vatRates: string[] = uniqueRateLabels(lines.filter((line) => line.kind === 'Vat'))

  if (usnRates.length === 0 && vatRates.length === 0) {
    return null
  }

  const parts: string[] = []
  if (usnRates.length > 0) {
    parts.push(`УСН «Доходы» ${usnRates.join(', ')}`)
  }
  parts.push(vatRates.length > 0 ? `НДС ${vatRates.join(', ')}` : 'без НДС')

  return parts.join(' · ')
}

function taxLineName(kind: PnlTaxKind): string {
  return kind === 'UsnIncome' ? 'УСН «Доходы»' : 'НДС'
}

export interface NetProfitTaxRow {
  key: string
  name: string
  rateLabel: string
  baseNote: string
  amountFormatted: string
  dotClass: string
}

export interface NetProfitBreakdown {
  caption: string
  segments: BreakdownSegment[]
  ariaLabel: string
  lossLine: string | null
}

export interface NetProfitSummary {
  state: 'unavailable' | 'partial' | 'complete'
  emptyTitle: string
  emptyText: string
  showSettingsLink: boolean
  net: number | null
  negative: boolean
  netFormatted: string
  marginPercentFormatted: string
  profileLabel: string | null
  partial: boolean
  operatingFormatted: string
  marginFormatted: string
  opexFormatted: string
  totalTaxFormatted: string
  totalShareLabel: string | null
  taxRows: NetProfitTaxRow[]
  breakdown: NetProfitBreakdown | null
  callout: string | null
}

function buildNetBreakdown(
  lines: PnlOverviewTaxLine[],
  operating: number | null,
  net: number,
  currency: string,
): NetProfitBreakdown | null {
  if (operating === null || operating <= 0 || lines.length === 0) {
    return null
  }

  const caption: string = `Из операционной прибыли ${formatMoney(operating, currency)}`
  const negative: boolean = net < 0
  const taxTotal: number = lines.reduce(
    (sum: number, line: PnlOverviewTaxLine) => sum + Math.abs(line.amount ?? 0),
    0,
  )
  const pool: number = negative ? taxTotal : operating
  const segments: BreakdownSegment[] = lines.map((line, index: number) => {
    const amount: number = Math.abs(line.amount ?? 0)
    return {
      key: `tax-${line.kind}-${index}`,
      label: taxLineName(line.kind),
      value: formatMoney(amount, currency),
      share: share(amount, pool),
      class: TAX_SEGMENT_CLASS[line.kind],
    }
  })

  if (negative) {
    segments.push({
      key: 'net',
      label: 'Чистая прибыль',
      value: formatMoney(net, currency),
      share: 0,
      class: 'bg-destructive',
    })
  } else {
    segments.push({
      key: 'net',
      label: 'Чистая прибыль',
      value: formatMoney(net, currency),
      share: share(net, operating),
      class: 'bg-success',
    })
  }

  const ariaLabel: string = `${caption}: ${segments
    .map((segment: BreakdownSegment) => `${segment.label} ${segment.value}`)
    .join(', ')}`

  return {
    caption,
    segments,
    ariaLabel,
    lossLine: negative
      ? `Налоги больше операционной прибыли на ${formatMoney(-net, currency)}`
      : null,
  }
}

/**
 * Net profit block of the card. Operating profit, taxes and the result come from the backend; the
 * function splits the taxes into rows, builds the composition bar and resolves the state the
 * template branches on.
 */
export function buildNetProfitSummary(
  taxes: PnlOverviewTaxes | null,
  netProfit: PnlOverviewNetProfit | null,
  margin: number | null,
  expenses: PnlOverviewPeriodExpenses | null,
  revenueAmount: number | null,
  currency: string,
): NetProfitSummary {
  const operating: number | null = expenses?.operatingProfitAmount ?? null
  const net: number | null = netProfit?.amount ?? null
  const hasProfile: boolean = taxes?.hasTaxProfile === true
  const lines: PnlOverviewTaxLine[] = taxes?.lines ?? []
  const totalTax: number | null = taxes?.totalTaxAmount ?? null

  const unavailable: NetProfitSummary = {
    state: 'unavailable',
    emptyTitle: 'Налоговый профиль не задан',
    emptyText:
      'Без профиля налоги не рассчитаны, поэтому чистая прибыль неизвестна. Профиль действует на дату продажи: ставка УСН и режим НДС.',
    showSettingsLink: true,
    net: null,
    negative: false,
    netFormatted: '—',
    marginPercentFormatted: '—',
    profileLabel: null,
    partial: false,
    operatingFormatted: formatMoney(operating, currency),
    marginFormatted: formatMoney(margin, currency),
    opexFormatted: formatMoney(expenses?.totalAmount, currency),
    totalTaxFormatted: '—',
    totalShareLabel: null,
    taxRows: [],
    breakdown: null,
    callout: null,
  }

  if (!hasProfile) {
    return unavailable
  }

  if (net === null || netProfit === null) {
    return {
      ...unavailable,
      emptyTitle: 'Чистая прибыль не рассчитана',
      emptyText:
        'Не хватает данных периода: маржинальной прибыли, периодических расходов или налогового профиля.',
      showSettingsLink: false,
      profileLabel: taxProfileLabel(lines),
      totalTaxFormatted:
        totalTax === null ? '—' : `${MINUS}${formatMoney(Math.abs(totalTax), currency)}`,
    }
  }

  const taxRows: NetProfitTaxRow[] = lines.map((line: PnlOverviewTaxLine, index: number) => {
    const rateLabel: string = formatTaxRate(line.ratePercent)
    const baseNote: string = line.kind === 'UsnIncome'
      ? `выручка без НДС ${formatMoney(line.baseAmount, currency)} × ${rateLabel}`
      : `включён в выручку ${formatMoney(line.baseAmount, currency)}`
    const amount: number = Math.abs(line.amount ?? 0)

    return {
      key: `${line.kind}-${line.ratePercent}-${index}`,
      name: taxLineName(line.kind),
      rateLabel,
      baseNote,
      amountFormatted: `${MINUS}${formatMoney(amount, currency)}`,
      dotClass: TAX_ROW_CLASS[line.kind],
    }
  })

  const partial: boolean = taxes?.isComplete === false || netProfit.isComplete === false
  const coveragePercent: number | null = taxes?.coveragePercent ?? null
  const callout: string | null = partial
    ? coveragePercent !== null && coveragePercent < 100
      ? `Расчёт по ${formatNumber(coveragePercent, Number.isInteger(coveragePercent) ? 0 : 1)}% выручки: у остальных строк нет себестоимости или налогового профиля на дату продажи.`
      : 'Расчёт по части продаж: у остальных строк нет себестоимости или налогового профиля на дату продажи.'
    : null

  const totalShareLabel: string | null =
    totalTax !== null && revenueAmount !== null && revenueAmount > 0
      ? `${formatPercent((totalTax / revenueAmount) * 100)} выручки`
      : null

  return {
    state: partial ? 'partial' : 'complete',
    emptyTitle: unavailable.emptyTitle,
    emptyText: unavailable.emptyText,
    showSettingsLink: true,
    net,
    negative: net < 0,
    netFormatted: formatMoney(net, currency),
    marginPercentFormatted: formatPercent(netProfit.marginPercent),
    profileLabel: taxProfileLabel(lines),
    partial,
    operatingFormatted: formatMoney(operating, currency),
    marginFormatted: formatMoney(margin, currency),
    opexFormatted: formatMoney(expenses?.totalAmount, currency),
    totalTaxFormatted:
      totalTax === null ? '—' : `${MINUS}${formatMoney(Math.abs(totalTax), currency)}`,
    totalShareLabel,
    taxRows,
    breakdown: buildNetBreakdown(lines, operating, net, currency),
    callout,
  }
}

export interface OperatingProfitBreakdown {
  caption: string
  segments: BreakdownSegment[]
  ariaLabel: string
  lossLine: string | null
}

/**
 * Composition of the operating profit: the periodic expense categories that reduce the marginal
 * profit and the operating profit that remains. Categories beyond the palette share the «Прочие»
 * segment so the bar stays readable.
 */
export function buildOperatingProfitBreakdown(
  expenses: PnlOverviewPeriodExpenses | null,
  margin: number | null,
  currency: string,
): OperatingProfitBreakdown | null {
  if (!expenses || margin === null || margin <= 0) {
    return null
  }

  const categories: PnlOverviewPeriodExpenses['categories'] = expenses.categories
    .filter((category) => category.amount > 0)
    .slice()
    .sort((left, right) => right.amount - left.amount)

  if (categories.length === 0) {
    return null
  }

  const leading: PnlOverviewPeriodExpenses['categories'] = categories.slice(0, EXPENSE_SEGMENT_CLASSES.length)
  const rest: PnlOverviewPeriodExpenses['categories'] = categories.slice(EXPENSE_SEGMENT_CLASSES.length)
  const parts: { label: string; amount: number; className: string }[] = leading.map((category, index: number) => ({
    label: category.name,
    amount: category.amount,
    className: EXPENSE_SEGMENT_CLASSES[index],
  }))

  if (rest.length > 0) {
    parts.push({
      label: 'Прочие',
      amount: rest.reduce((sum: number, category) => sum + category.amount, 0),
      className: 'bg-foreground/[.34]',
    })
  }

  const operating: number = expenses.operatingProfitAmount ?? margin - expenses.totalAmount
  const negative: boolean = operating < 0
  const pool: number = negative
    ? parts.reduce((sum: number, part) => sum + part.amount, 0)
    : margin

  const segments: BreakdownSegment[] = parts.map((part, index: number) => ({
    key: `expense-${index}`,
    label: part.label,
    value: formatMoney(part.amount, currency),
    share: share(part.amount, pool),
    class: part.className,
  }))

  if (negative) {
    segments.push({
      key: 'operating',
      label: 'Операционная прибыль',
      value: formatMoney(operating, currency),
      share: 0,
      class: 'bg-destructive',
    })
  } else {
    segments.push({
      key: 'operating',
      label: 'Операционная прибыль',
      value: formatMoney(operating, currency),
      share: share(operating, margin),
      class: 'bg-success',
    })
  }

  const caption: string = `Из маржинальной прибыли ${formatMoney(margin, currency)}`
  const ariaLabel: string = `${caption}: ${segments
    .map((segment: BreakdownSegment) => `${segment.label} ${segment.value}`)
    .join(', ')}`

  return {
    caption,
    segments,
    ariaLabel,
    lossLine: negative
      ? `Периодические расходы больше маржинальной прибыли на ${formatMoney(-operating, currency)}`
      : null,
  }
}

export interface MarginBreakdowns {
  revenue: { caption: string; segments: BreakdownSegment[]; ariaLabel: string }
  net: { caption: string; segments: BreakdownSegment[]; ariaLabel: string; loss: boolean }
  unified: {
    revenueFormatted: string
    netFormatted: string
    netPercentFormatted: string
    segments: BreakdownSegment[]
    ariaLabel: string
  }
}

export function buildMarginBreakdowns(
  totals: PnlSummaryRow | null,
  currency: string,
): MarginBreakdowns {
  const revenue: number = totals?.revenueAmount ?? 0
  const net: number = totals?.netRevenueAmount ?? 0
  const deductions: number = revenue - net
  const cost: number = totals?.productionCostWithMarginAmount ?? 0
  const withoutCost: number = totals?.netRevenueWithoutCostAmount ?? 0
  const margin: number = totals?.margin ?? 0
  const netPercent: number = revenue > 0 ? clamp((net / revenue) * 100, 0, 100) : 0

  const segments: BreakdownSegment[] = [
    {
      key: 'cost',
      label: 'себестоимость',
      value: formatNumber(cost),
      share: share(cost, net),
      class: 'bg-foreground/[.34]',
    },
    {
      key: 'withoutCost',
      label: 'без себестоимости',
      value: formatNumber(withoutCost),
      share: share(withoutCost, net),
      class: 'bg-chart-3/[.55]',
    },
  ]

  if (margin >= 0) {
    segments.push({
      key: 'margin',
      label: 'маржа',
      value: formatNumber(margin),
      share: share(margin, net),
      class: 'bg-success',
    })
  }

  const unifiedPool: number =
    Math.max(0, deductions)
    + Math.max(0, withoutCost)
    + Math.max(0, cost)
    + (margin > 0 ? margin : 0)

  const unifiedSegments: BreakdownSegment[] = [
    {
      key: 'deductions',
      label: 'Удержания',
      value: formatMoney(deductions, currency),
      share: share(Math.max(0, deductions), unifiedPool),
      class: 'bg-primary/[.45]',
    },
  ]

  if (withoutCost > 0) {
    unifiedSegments.push({
      key: 'withoutCost',
      label: 'Без себестоимости',
      value: formatMoney(withoutCost, currency),
      share: share(withoutCost, unifiedPool),
      class: 'striped-untracked',
    })
  }

  if (cost > 0 || withoutCost === 0) {
    unifiedSegments.push({
      key: 'cost',
      label: 'Себестоимость',
      value: formatMoney(cost, currency),
      share: share(Math.max(0, cost), unifiedPool),
      class: 'bg-foreground/[.45]',
    })
  }

  if (margin > 0) {
    unifiedSegments.push({
      key: 'margin',
      label: 'Маржа',
      value: formatMoney(margin, currency),
      share: share(margin, unifiedPool),
      class: 'bg-success',
    })
  }

  return {
    revenue: {
      caption: `Выручка ${formatNumber(revenue)} ${currencySymbol(currency)}`,
      ariaLabel: `Из выручки ${formatNumber(revenue)} ${currencySymbol(currency)} удержаниями списано ${formatNumber(deductions)} ${currencySymbol(currency)}, чистая выручка ${formatNumber(net)} ${currencySymbol(currency)}`,
      segments: [
        {
          key: 'net',
          label: 'чистая выручка',
          value: formatNumber(net),
          share: share(net, revenue),
          class: 'bg-foreground/[.78]',
        },
        {
          key: 'deductions',
          label: 'удержания',
          value: formatNumber(deductions),
          share: share(deductions, revenue),
          class: 'bg-primary/[.45]',
        },
      ],
    },
    net: {
      caption: `Чистая выручка ${formatNumber(net)} ${currencySymbol(currency)}`,
      ariaLabel: `Из чистой выручки ${formatNumber(net)} ${currencySymbol(currency)} себестоимость ${formatNumber(cost)} ${currencySymbol(currency)}, без себестоимости ${formatNumber(withoutCost)} ${currencySymbol(currency)}, маржа ${formatNumber(margin)} ${currencySymbol(currency)}`,
      segments,
      loss: margin < 0,
    },
    unified: {
      revenueFormatted: formatMoney(revenue, currency),
      netFormatted: formatMoney(net, currency),
      netPercentFormatted: formatPercent(netPercent),
      segments: unifiedSegments,
      ariaLabel: `Структура выручки ${formatNumber(revenue)} ${currencySymbol(currency)}: чистая выручка ${formatNumber(net)} ${currencySymbol(currency)} (${formatPercent(netPercent)})`,
    },
  }
}

export interface WaterfallModel {
  rows: PnlStatementRow[]
  axisTicks: PnlAxisTick[]
  /** End of the shared scale: a round number that covers every running total. */
  max: number
}

interface WaterfallStep {
  key: string
  label: string
  chip?: string
  amount: number | null
  kind: 'total' | 'sub' | 'result'
}

function niceStep(max: number): number {
  if (max <= 0) {
    return 1
  }

  const raw: number = max / 5
  const magnitude: number = 10 ** Math.floor(Math.log10(raw))
  const normalized: number = raw / magnitude
  const nice: number = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  return nice * magnitude
}

/** P&L waterfall of the whole range with its running-total bars and value axis. */
export function buildWaterfall(totals: PnlSummaryRow | null, currency: string): WaterfallModel {
  const revenue: number = totals?.revenueAmount ?? 0
  const netRevenue: number = totals?.netRevenueAmount ?? 0
  const margin: number = totals?.margin ?? 0
  const marginKnown: boolean = totals !== null && totals.margin !== null

  const allSteps: WaterfallStep[] = [
    { key: 'revenue', label: 'Выручка', amount: revenue, kind: 'total' },
    {
      key: 'compensation',
      label: 'Компенсация скидок (СПП)',
      amount: totals?.compensationAmount ?? null,
      kind: 'sub',
    },
    {
      key: 'commission',
      label: 'Комиссия маркетплейса',
      amount: totals?.commissionAmount ?? null,
      kind: 'sub',
    },
    {
      key: 'delivery',
      label: 'Логистика',
      amount: totals?.deliveryFeeAmount ?? null,
      kind: 'sub',
    },
    { key: 'refund', label: 'Возвраты', amount: totals?.refundAmount ?? null, kind: 'sub' },
    { key: 'acquiring', label: 'Эквайринг', amount: totals?.acquiringAmount ?? null, kind: 'sub' },
    { key: 'penalty', label: 'Штрафы', amount: totals?.penaltyAmount ?? null, kind: 'sub' },
    { key: 'netRevenue', label: 'Чистая выручка', amount: netRevenue, kind: 'total' },
    {
      key: 'withoutCost',
      label: 'Без себестоимости',
      amount: (totals?.netRevenueWithoutCostAmount ?? 0) * -1,
      kind: 'sub',
    },
    {
      key: 'cost',
      label: 'Себестоимость проданного',
      amount: (totals?.productionCostWithMarginAmount ?? 0) * -1,
      kind: 'sub',
    },
    { key: 'margin', label: 'Маржинальная прибыль', amount: margin, kind: 'result' },
  ]

  const steps: WaterfallStep[] = allSteps.filter(
    (step: WaterfallStep): boolean =>
      step.amount !== null && (step.kind !== 'sub' || step.amount !== 0),
  )

  let cursor = 0
  const geometry: { start: number; end: number }[] = steps.map((step: WaterfallStep) => {
    const amount: number = step.amount ?? 0
    const start: number = step.kind === 'sub' ? cursor : 0
    const end: number = step.kind === 'sub' ? cursor + amount : amount
    cursor = end
    return { start, end }
  })

  // The scale must cover every running total, not just the step amounts: a positive component
  // pushes the running total above the revenue, and a bar measured against the step maximum
  // would paint past its own column and over the figures on the right.
  const reach: number = Math.max(
    ...geometry.map((item) => Math.max(Math.abs(item.start), Math.abs(item.end))),
    1,
  )

  // The axis ends on a round number rather than on the running total, so its last tick sits on the
  // right edge of the plot. Otherwise the scale stops at the last round tick and the unlabelled
  // tail makes every bar read as a fraction of its real value.
  const tickStep: number = niceStep(reach)
  const max: number = Math.ceil(reach / tickStep) * tickStep

  const toPercent = (value: number): number => clamp((value / max) * 100, 0, 100)

  const rows: PnlStatementRow[] = steps.map((step: WaterfallStep, index: number): PnlStatementRow => {
    const amount: number = step.amount ?? 0
    const { start, end } = geometry[index]
    const percent: string | undefined =
      revenue > 0
        ? step.kind === 'sub'
          ? formatSignedPercent((amount / revenue) * 100)
          : step.kind === 'total'
            ? formatPercent((amount / revenue) * 100, step.key === 'revenue' ? 0 : 1)
            : marginKnown && totals?.isMarginComplete
              ? formatPercent((amount / revenue) * 100)
              : undefined
        : undefined

    const formatted: string =
      step.kind === 'result' && !marginKnown
        ? '—'
        : step.kind === 'sub'
          ? formatSignedMoney(amount, currency)
          : formatMoney(amount, currency)

    let bar: { offset: number; width: number; kind: PnlBarKind }

    if (step.kind === 'result' && (!marginKnown || amount < 0)) {
      bar = { offset: 0, width: 0, kind: amount < 0 ? 'loss' : 'result' }
    } else {
      bar = {
        offset: toPercent(Math.min(start, end)),
        width: toPercent(Math.abs(end - start)),
        kind:
          step.key === 'withoutCost'
            ? 'untracked'
            : step.kind === 'sub'
              ? amount >= 0
                ? 'increase'
                : 'decrease'
              : step.kind === 'total'
                ? 'total'
                : 'result',
      }
    }

    return {
      key: step.key,
      label: step.label,
      chip: step.chip,
      amount: formatted,
      percent,
      // A negative result is a loss, not a success row: the tone follows the sign, while the bar
      // kind of a sub step keeps following its own direction.
      tone: step.kind === 'result'
        ? (marginKnown && margin < 0 ? 'loss' : 'result')
        : step.kind === 'total' ? 'total' : 'sub',
      bar,
    }
  })

  const axisTicks: PnlAxisTick[] = []
  for (let value = 0; value <= max + tickStep * 0.001; value += tickStep) {
    axisTicks.push({ position: (value / max) * 100, label: formatCompactMoney(value) })
  }

  return { rows, axisTicks, max }
}

export interface ChannelRow {
  channelId: string
  label: string
  variant: ChannelBadgeVariant
  revenue: number
  revenueFormatted: string
  deductionsFormatted: string
  deductionsShare: string
  marginFormatted: string
  marginPercent: string
  marginPartial: boolean
  sharePercent: number
}

const CHANNEL_BAR_CLASS: Record<ChannelBadgeVariant, string> = {
  'marketplace-wb': 'bg-chart-wildberries',
  'marketplace-oz': 'bg-info',
  'marketplace-ym': 'bg-warning',
  default: 'bg-muted-foreground',
}

/**
 * Channel rows of the overview. The figures and their shares come from the backend, which folded
 * the period once; the row only resolves the channel name and decides how to print the money.
 */
export function mapChannelRows(
  channels: PnlOverviewChannel[],
  names: Map<string, { name: string; code: string | null }>,
  currency: string,
): ChannelRow[] {
  return channels
    .filter(
      (channel: PnlOverviewChannel): channel is PnlOverviewChannel & { channelId: string } =>
        channel.channelId !== null,
    )
    .map((channel: PnlOverviewChannel & { channelId: string }) => {
      const known = names.get(channel.channelId)

      return {
        channelId: channel.channelId,
        label: known?.name ?? `Канал ${channel.channelId.slice(0, 8)}`,
        variant: channelDisplay(known?.code).variant,
        revenue: channel.revenueAmount ?? 0,
        revenueFormatted: formatNumber(channel.revenueAmount ?? 0),
        deductionsFormatted: formatMoney(
          channel.deductionsAmount === null ? null : channel.deductionsAmount * -1,
          currency,
        ),
        deductionsShare: formatPercent(channel.deductionsPercent),
        marginFormatted: formatMoney(channel.margin, currency),
        marginPercent: formatPercent(channel.contributionMarginPercent),
        marginPartial: !channel.isMarginComplete,
        sharePercent: channel.sharePercent,
      }
    })
}

export function channelBarClass(variant: ChannelBadgeVariant): string {
  return CHANNEL_BAR_CLASS[variant]
}

export interface AttentionItem {
  key: string
  tone: 'danger' | 'warning' | 'info'
  title: string
  subtitle: string
  to: string
  /** Extra URL parameters of a product-table link, on top of the page's period and channel. */
  query?: Record<string, string>
}

/**
 * Remarks of the overview. Which populations are worth a remark is decided by the backend, so the
 * counts here always describe the same lines as the totals next to them; the wording is local.
 */
export function mapAttentionItems(
  attention: PnlOverviewAttention[],
  excludedCurrencies: PnlCurrencyExclusion[],
  currency: string,
): AttentionItem[] {
  return attention.map((item: PnlOverviewAttention): AttentionItem => {
    switch (item.code) {
      case 'Overdue':
        return {
          key: 'overdue',
          tone: 'danger',
          title: `Просрочены документы по ${item.count} ${pluralRu(item.count, ['строке', 'строкам', 'строкам'])}`,
          subtitle: `${formatMoney(item.amount, currency)} выручки ждут подтверждения`,
          to: 'integrations-sync',
        }
      case 'WithoutCost':
        return {
          key: 'withoutCost',
          tone: 'warning',
          title: `${item.count} SKU без себестоимости`,
          subtitle: `${formatMoney(item.amount, currency)} чистой выручки не попали в маржу`,
          to: 'finance-products',
          query: { segment: 'withoutCost' },
        }
      case 'Unlinked':
        return {
          key: 'unlinked',
          tone: 'warning',
          title: 'Продажи без привязки к каталогу',
          subtitle: `${formatMoney(item.amount, currency)} выручки`,
          to: 'finance-products',
        }
      case 'Loss':
        return {
          key: 'loss',
          tone: 'warning',
          title: `${item.count} ${pluralRu(item.count, ['убыточный SKU', 'убыточных SKU', 'убыточных SKU'])}`,
          subtitle: `суммарно ${formatSignedMoney(item.amount, currency)} маржинальной прибыли`,
          to: 'finance-products',
          query: { segment: 'loss' },
        }
      case 'Currency':
        return {
          key: 'currency',
          tone: 'info',
          title: `${item.count} ${pluralRu(item.count, ['строка', 'строки', 'строк'])} в других валютах`,
          subtitle: `${excludedCurrencies
            .map((excluded: PnlCurrencyExclusion) => `${excluded.currency} — ${excluded.lines}`)
            .join(', ')}. В итоги в ${currency} не вошли`,
          to: 'integrations-sync',
        }
    }
  })
}

export interface SkuRankings {
  leaders: RankListItem[]
  losers: RankListItem[]
  leadersOnly: boolean
  empty: boolean
}

function rankItem(row: PnlSummaryRow, currency: string, index: number): RankListItem {
  return {
    id: row.productId ?? `${row.sku ?? 'row'}-${index}`,
    label: row.sku ?? 'Без SKU',
    value: formatMoney(row.margin, currency),
    percent: formatPercent(row.contributionMarginPercent),
    tone: (row.margin ?? 0) < 0 ? 'negative' : 'default',
  }
}

/**
 * Two ranking columns. A short population yields one column: a "losers" list drawn from the
 * same products would repeat the leaders instead of showing a different side.
 */
export function buildSkuRankings(
  top: PnlProductRankingResponse | null,
  bottom: PnlProductRankingResponse | null,
  currency: string,
): SkuRankings {
  const leaders: RankListItem[] = (top?.rows ?? []).map((row: PnlSummaryRow, index: number) =>
    rankItem(row, currency, index),
  )
  const rankedRows: number = top?.rankedRows ?? 0

  if (rankedRows === 0) {
    return { leaders: [], losers: [], leadersOnly: true, empty: true }
  }

  if (rankedRows <= 5) {
    return { leaders, losers: [], leadersOnly: true, empty: false }
  }

  const known: Set<string> = new Set(leaders.map((item: RankListItem) => item.id))
  const losers: RankListItem[] = (bottom?.rows ?? [])
    .map((row: PnlSummaryRow, index: number) => rankItem(row, currency, index))
    .filter((item: RankListItem) => !known.has(item.id))

  return { leaders, losers, leadersOnly: false, empty: false }
}

export interface DynamicsPoint {
  idx: number
  periodStart: string
  revenue: number
  margin: number | null
  cost: number
  noCost: number
  deductions: number
  provisional: number
  isPartial: boolean
  days: number
  label: string
  fullLabel: string
  partialNote: string
  /** The bucket contains days whose channel reports have not arrived yet. */
  uncovered: boolean
  /**
   * Height of the hatched marker above the bar: the difference between the average revenue of
   * the covered periods of the same step and this bucket, so the marker marks the expected level
   * instead of the chart maximum.
   */
  coverageMark: number
  coverageNote: string
}

export interface DynamicsTableRow {
  key: string
  label: string
  revenue: string
  margin: string
  partialNote: string
}

function clippedRange(row: PnlSummaryRow, range: FinanceRange): FinanceRange {
  return {
    from: row.periodStart < range.from ? range.from : row.periodStart,
    to: row.periodEnd > range.to ? range.to : row.periodEnd,
  }
}

function periodLabel(
  startIso: string,
  endIso: string,
  step: FinanceGranularity,
  previousMonth: number | null,
): string {
  const start: IsoParts = splitIso(startIso)
  const end: IsoParts = splitIso(endIso)

  if (step === 'Day') {
    return `${start.day} ${MONTHS_SHORT[start.month - 1]}`
  }

  if (step === 'Month') {
    return `${MONTHS_SHORT[start.month - 1]} ${start.year}`
  }

  if (start.month === end.month) {
    const month: string = start.month !== previousMonth ? ` ${MONTHS_SHORT[end.month - 1]}` : ''
    return `${start.day}–${end.day}${month}`
  }

  return `${start.day} ${MONTHS_SHORT[start.month - 1]}–${end.day} ${MONTHS_SHORT[end.month - 1]}`
}

function periodFullLabel(startIso: string, endIso: string, step: FinanceGranularity): string {
  const start: IsoParts = splitIso(startIso)
  const end: IsoParts = splitIso(endIso)

  if (step === 'Day') {
    return `${start.day} ${MONTHS_GENITIVE[start.month - 1]} ${start.year}`
  }

  if (step === 'Month') {
    return `${MONTHS_NOMINATIVE[start.month - 1]} ${start.year}`
  }

  if (start.month === end.month) {
    return `${start.day} – ${end.day} ${MONTHS_GENITIVE[end.month - 1]} ${end.year}` 
  }

  return `${start.day} ${MONTHS_GENITIVE[start.month - 1]} – ${end.day} ${MONTHS_GENITIVE[end.month - 1]} ${end.year}`
}

/** Bars of the dynamics chart clipped to the requested range, with their axis labels. */
export function buildDynamicsSeries(
  rows: PnlSummaryRow[],
  range: FinanceRange,
  step: FinanceGranularity,
  uncoveredDates: string[] = [],
): DynamicsPoint[] {
  const ordered: PnlSummaryRow[] = [...rows].sort((left: PnlSummaryRow, right: PnlSummaryRow) =>
    left.periodStart.localeCompare(right.periodStart),
  )
  const uncovered: Set<string> = new Set(uncoveredDates)

  let previousMonth: number | null = null
  const points: DynamicsPoint[] = ordered.map((row: PnlSummaryRow, idx: number) => {
    const clipped: FinanceRange = clippedRange(row, range)
    const start: IsoParts = splitIso(clipped.from)
    const revenue: number = row.revenueAmount ?? 0
    const isPartial: boolean =
      row.isPartial || clipped.from !== row.periodStart || clipped.to !== row.periodEnd
    const days: number = Math.max(0, rangeLengthInDays(clipped.from, clipped.to))
    const hasUncovered: boolean = clippedDates(clipped).some((iso: string) => uncovered.has(iso))

    const point: DynamicsPoint = {
      idx,
      periodStart: row.periodStart,
      revenue,
      margin: row.margin,
      cost: row.productionCostWithMarginAmount,
      noCost: row.netRevenueWithoutCostAmount,
      deductions: revenue - (row.netRevenueAmount ?? 0),
      provisional: row.provisionalRevenueAmount,
      isPartial,
      days,
      label: periodLabel(clipped.from, clipped.to, step, previousMonth),
      fullLabel: periodFullLabel(clipped.from, clipped.to, step),
      partialNote:
        isPartial && step === 'Week'
          ? 'неполная неделя'
          : isPartial && step === 'Month'
            ? 'неполный месяц'
            : '',
      uncovered: hasUncovered,
      coverageMark: 0,
      coverageNote: hasUncovered ? 'данные неполные' : '',
    }

    previousMonth = start.month
    return point
  })

  const covered: DynamicsPoint[] = points.filter((point: DynamicsPoint) => !point.uncovered && point.revenue > 0)

  if (covered.length > 0) {
    const average: number = covered.reduce(
      (sum: number, point: DynamicsPoint) => sum + point.revenue,
      0,
    ) / covered.length

    for (const point of points) {
      if (point.uncovered) {
        point.coverageMark = Math.max(0, average - point.revenue)
      }
    }
  }

  return points
}

function clippedDates(range: FinanceRange): string[] {
  const dates: string[] = []
  const end: number = Date.parse(`${range.to}T00:00:00Z`)

  for (let time = Date.parse(`${range.from}T00:00:00Z`); time <= end; time += 86_400_000) {
    dates.push(new Date(time).toISOString().slice(0, 10))
  }

  return dates
}

export function buildDynamicsTable(points: DynamicsPoint[], currency: string): DynamicsTableRow[] {
  return points.map((point: DynamicsPoint) => ({
    key: `period-${point.periodStart}`,
    label: point.label,
    revenue: formatMoney(point.revenue, currency),
    margin: point.margin === null ? '—' : formatMoney(point.margin, currency),
    partialNote: point.isPartial ? `${point.days} дн.` : '',
  }))
}

export interface FreshnessChannelView {
  channelId: string
  name: string
  label: string
  warning: boolean
  warningText: string
}

export interface FreshnessView {
  asOf: string
  updatedLabel: string
  channels: FreshnessChannelView[]
  dataThroughLabel: string
}

function daysBetweenInstants(from: string, to: string): number {
  return Math.floor((new Date(from).getTime() - new Date(to).getTime()) / 86_400_000)
}

/**
 * Header freshness: when each channel last delivered a batch, and which of them is stale or
 * failed. Ages come from the server instant, never from the browser clock.
 */
export function buildFreshnessView(
  freshness: PnlFeedFreshnessResponse | null,
  names: Map<string, { name: string; code: string | null }>,
  timeZone: string,
  dataThroughLabel = '',
): FreshnessView {
  const channels: PnlFeedChannelFreshness[] = freshness?.channels ?? []
  const sorted: PnlFeedChannelFreshness[] = [...channels].sort((left, right) =>
    right.lastBatchAt.localeCompare(left.lastBatchAt),
  )
  const latest: PnlFeedChannelFreshness | undefined = sorted[0]

  const views: FreshnessChannelView[] = [...channels]
    .sort((left, right) => left.lastBatchAt.localeCompare(right.lastBatchAt))
    .map((channel: PnlFeedChannelFreshness) => {
      const known = names.get(channel.channelId)
      const name: string = known?.name ?? `Канал ${channel.channelId.slice(0, 8)}`
      const ageDays: number = daysBetweenInstants(freshness?.asOf ?? channel.lastBatchAt, channel.lastBatchAt)
      const stale: boolean = ageDays > 2
      const failed: boolean = channel.lastBatchFailed > 0

      let warningText = ''
      if (failed) {
        warningText = `Последняя загрузка: ${channel.lastBatchFailed} ${pluralRu(channel.lastBatchFailed, ['ошибка', 'ошибки', 'ошибок'])}`
      } else if (stale) {
        warningText = `Данные не обновлялись ${ageDays} ${pluralRu(ageDays, ['день', 'дня', 'дней'])}`
      }

      return {
        channelId: channel.channelId,
        name,
        label: `${name} ${formatTenantShortDateTime(channel.lastBatchAt, timeZone)}`,
        warning: stale || failed,
        warningText,
      }
    })

  return {
    asOf: freshness?.asOf ?? '',
    updatedLabel: latest ? formatTenantDateTime(latest.lastBatchAt, timeZone) : '',
    channels: views,
    dataThroughLabel,
  }
}

export interface CoverageView {
  isComplete: boolean
  periodDays: number
  uncoveredDays: number
  uncoveredPercent: number
  coveredThrough: string | null
  coveredThroughLabel: string
  title: string
  badgeHint: string
  sentences: string[]
  uncoveredDates: string[]
  dataThroughLabel: string
}

function isoDayNumber(iso: string): number {
  const parts: IsoParts = splitIso(iso)
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000)
}

function formatDayMonth(iso: string): string {
  const parts: IsoParts = splitIso(iso)
  return `${parts.day} ${MONTHS_SHORT[parts.month - 1]}`
}

/** `29–31 декабря`, `29 декабря` or `29 декабря – 2 января` from a sorted list of dates. */
function formatDayRangesRu(dates: string[]): string {
  const sorted: string[] = [...new Set(dates)].sort()

  if (sorted.length === 0) {
    return ''
  }

  const runs: string[][] = []
  let current: string[] = [sorted[0]]

  for (let index = 1; index < sorted.length; index++) {
    if (isoDayNumber(sorted[index]) === isoDayNumber(sorted[index - 1]) + 1) {
      current.push(sorted[index])
    } else {
      runs.push(current)
      current = [sorted[index]]
    }
  }

  runs.push(current)

  return runs
    .map((run: string[]) => {
      const start: IsoParts = splitIso(run[0])
      const end: IsoParts = splitIso(run[run.length - 1])

      if (run.length === 1) {
        return `${start.day} ${MONTHS_GENITIVE[start.month - 1]}`
      }

      if (start.month === end.month && start.year === end.year) {
        return `${start.day}–${end.day} ${MONTHS_GENITIVE[end.month - 1]}`
      }

      return `${start.day} ${MONTHS_GENITIVE[start.month - 1]} – ${end.day} ${MONTHS_GENITIVE[end.month - 1]}`
    })
    .join(', ')
}

function formatShortRangeRu(from: string, to: string): string {
  const start: IsoParts = splitIso(from)
  const end: IsoParts = splitIso(to)

  if (from === to) {
    return formatDayMonth(to)
  }

  if (start.month === end.month && start.year === end.year) {
    return `${start.day} – ${end.day} ${MONTHS_SHORT[end.month - 1]}`
  }

  return `${start.day} ${MONTHS_SHORT[start.month - 1]} – ${end.day} ${MONTHS_SHORT[end.month - 1]}`
}

function coverageCadence(code: string | null): string {
  const normalized: string | null = normalizeChannel(code)

  if (normalized === 'wildberries') {
    return 'раз в неделю'
  }

  if (normalized === 'ozon') {
    return 'каждый день'
  }

  return 'не каждый день'
}

/**
 * Completeness of the period: only the channels whose reports have not arrived yet are named,
 * so the banner and the chart warn about a gap without listing the channels already accounted for.
 * The backend does the math: the service only phrases it.
 */
export function buildCoverageView(
  coverage: PnlCoverageResponse | null | undefined,
  names: Map<string, { name: string; code: string | null }>,
): CoverageView | null {
  if (!coverage || coverage.periodDays <= 0) {
    return null
  }

  const uncoveredDates: string[] = coverage.days.map(day => day.date)

  const channels: Array<{ channelId: string; dates: string[] }> = []
  for (const day of coverage.days) {
    for (const channelId of day.channelIds) {
      let entry = channels.find(item => item.channelId === channelId)
      if (!entry) {
        entry = { channelId, dates: [] }
        channels.push(entry)
      }
      entry.dates.push(day.date)
    }
  }

  const gaps = channels.map(entry => {
    const known = names.get(entry.channelId)
    return {
      channelId: entry.channelId,
      name: known?.name ?? `Канал ${entry.channelId.slice(0, 8)}`,
      code: known?.code ?? null,
      dates: entry.dates.sort(),
    }
  })

  const datesLabel: string = formatDayRangesRu(uncoveredDates)
  const namesLabel: string = gaps.map(gap => gap.name).join(' и ')
  const sentences: string[] = gaps.map(gap => {
    const days: number = gap.dates.length
    const percent: number = Math.round((days / coverage.periodDays) * 100)
    const dayWord: string = pluralRu(days, ['день', 'дня', 'дней'])
    const verb: string = days === 1 ? 'не покрыт' : 'не покрыты'
    return `${gap.name} отдаёт финансовый отчёт ${coverageCadence(gap.code)}. ${days} ${dayWord} из ${coverage.periodDays} (${percent}% периода) ${verb} его данными. Выручка и прибыль вырастут после загрузки отчёта.`
  })

  const dataThrough: string[] = coverage.channels
    .map(channel => {
      const known = names.get(channel.channelId)
      const name: string = known?.name ?? `Канал ${channel.channelId.slice(0, 8)}`
      return { name, label: `${name} — по ${formatDayMonth(channel.coveredThrough)}` }
    })
    .sort((left, right) => left.name.localeCompare(right.name))
    .map(item => item.label)

  return {
    isComplete: coverage.isComplete,
    periodDays: coverage.periodDays,
    uncoveredDays: coverage.uncoveredDays,
    uncoveredPercent: Math.round((coverage.uncoveredDays / coverage.periodDays) * 100),
    coveredThrough: coverage.coveredThrough,
    coveredThroughLabel:
      coverage.coveredThrough === null
        ? ''
        : formatShortRangeRu(coverage.from, coverage.coveredThrough),
    title:
      gaps.length === 0
        ? ''
        : `Итоги за период неполные: нет отчёта ${namesLabel} за ${datesLabel}`,
    badgeHint:
      gaps.length === 0
        ? ''
        : `Данные за период неполные: нет отчёта ${namesLabel} за ${datesLabel}`,
    sentences,
    uncoveredDates,
    dataThroughLabel: dataThrough.join(', '),
  }
}

