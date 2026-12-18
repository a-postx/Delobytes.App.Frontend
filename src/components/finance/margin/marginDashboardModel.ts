import type {
  MarginDashboardChannel,
  MarginDashboardMargin,
  MarginDashboardPoint,
  MarginDashboardSeries,
} from '@/types/financeMargin'
import type { ChannelBadgeVariant } from '@/utils/channelBadges'
import { channelDisplay } from '@/utils/channelBadges'
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatRangeLabel,
  formatSignedMoney,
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
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
]

const HORIZON_UNITS: Record<string, string> = {
  Month: 'месяцам',
  Week: 'неделям',
  Day: 'дням',
}

export interface MarginDeltaView {
  direction: 'up' | 'down' | 'flat'
  tone: 'positive' | 'negative' | 'neutral'
  percentText: string
  amountText: string
}

export interface MarginTaxView {
  amountText: string
  afterTaxText: string
  partial: boolean
  tooltip: string
}

export interface MarginSummaryView {
  periodLabel: string
  amount: number | null
  amountFormatted: string
  negative: boolean
  marginPercentText: string
  delta: MarginDeltaView | null
  previousText: string
  previousTooltip: string
  tax: MarginTaxView | null
  isPartial: boolean
}

/** Summary of the period: the figures come from the backend, this only formats and classifies them. */
export function buildMarginSummary(
  margin: MarginDashboardMargin,
  currency: string,
  rangeLabel: string,
  comparisonLabel: string,
): MarginSummaryView {
  const delta: MarginDeltaView | null =
    margin.deltaPercent === null
      ? null
      : {
          direction: margin.deltaPercent > 0 ? 'up' : margin.deltaPercent < 0 ? 'down' : 'flat',
          tone: margin.deltaPercent > 0 ? 'positive' : margin.deltaPercent < 0 ? 'negative' : 'neutral',
          percentText: formatPercent(Math.abs(margin.deltaPercent), 1),
          amountText: formatSignedMoney(margin.deltaAmount, currency),
        }

  const tax: MarginTaxView | null =
    margin.tax.hasTaxProfile && margin.tax.estimatedTaxAmount !== null
      ? {
          amountText: formatMoney(Math.abs(margin.tax.estimatedTaxAmount), currency),
          afterTaxText: formatMoney(margin.tax.taxAdjustedMarginAmount, currency),
          partial: !margin.tax.isComplete,
          tooltip: buildTaxTooltip(margin.tax.estimatedTaxAmount, margin.tax.taxAdjustedMarginAmount, currency, !margin.tax.isComplete),
        }
      : null

  return {
    periodLabel: margin.isPartial ? `${rangeLabel} · не завершён` : rangeLabel,
    amount: margin.amount,
    amountFormatted: formatMoney(margin.amount, currency),
    negative: margin.amount !== null && margin.amount < 0,
    marginPercentText: formatPercent(margin.contributionMarginPercent),
    delta,
    previousText: `пред. период · ${formatMoney(margin.previousAmount, currency)}`,
    previousTooltip: `Предыдущий период: ${comparisonLabel} · ${formatMoney(margin.previousAmount, currency)}`,
    tax,
    isPartial: margin.isPartial,
  }
}

function buildTaxTooltip(
  estimatedTax: number,
  afterTax: number | null,
  currency: string,
  partial: boolean,
): string {
  let text: string =
    'По налоговому профилю на дату продажи: ставка с выручки без НДС. Это не налоговая декларация.'

  if (partial) {
    text += ' Учтена только часть продаж: у остальных строк нет себестоимости или профиля на дату продажи.'
  }

  return `${text} Налог ${formatMoney(Math.abs(estimatedTax), currency)} · после налога ${formatMoney(afterTax, currency)}.`
}

export interface CoverageSegmentView {
  key: string
  label: string
  valueFormatted: string
  percentText: string
  share: number
  barClass: string
}

export interface CoverageView {
  badgeLabel: string
  warn: boolean
  badgeTooltip: string
  revenueFormatted: string
  segments: CoverageSegmentView[]
  ariaLabel: string
}

/** Coverage card: the badge, the revenue split and the tooltip texts. */
export function buildCoverageView(margin: MarginDashboardMargin, currency: string): CoverageView {
  const structure = margin.structure
  const coverage: number | null = margin.coveragePercent
  const warn: boolean = coverage !== null && coverage < 100

  const allSegments: CoverageSegmentView[] = [
    {
      key: 'deductions',
      label: 'Удержания',
      valueFormatted: formatMoney(structure.deductionsAmount, currency),
      percentText: formatPercent(structure.deductionsPercent),
      share: structure.deductionsPercent,
      barClass: 'bg-primary/[.45]',
    },
    {
      key: 'withoutCost',
      label: 'Без себестоимости',
      valueFormatted: formatMoney(structure.withoutCostAmount, currency),
      percentText: formatPercent(structure.withoutCostPercent),
      share: structure.withoutCostPercent,
      barClass: 'striped-untracked',
    },
    {
      key: 'cost',
      label: 'Себестоимость',
      valueFormatted: formatMoney(structure.costAmount, currency),
      percentText: formatPercent(structure.costPercent),
      share: structure.costPercent,
      barClass: 'bg-foreground/[.45]',
    },
    {
      key: 'margin',
      label: 'Маржа',
      valueFormatted: formatMoney(structure.marginAmount, currency),
      percentText: formatPercent(structure.marginPercent),
      share: structure.marginPercent,
      barClass: 'bg-success',
    },
  ]

  const segments: CoverageSegmentView[] = allSegments.filter(
    (segment: CoverageSegmentView) => segment.share > 0,
  )

  const revenueFormatted: string = formatMoney(structure.revenueAmount, currency)
  const ariaLabel: string =
    segments.length === 0
      ? `Структура выручки ${revenueFormatted}`
      : `Структура выручки ${revenueFormatted}: ${segments
          .map((segment: CoverageSegmentView) => `${segment.label} ${segment.valueFormatted} (${segment.percentText})`)
          .join(', ')}`

  return {
    badgeLabel: coverage === null ? 'Покрытие неизвестно' : `${formatNumber(coverage, 0)}% выручки`,
    warn,
    badgeTooltip: coverage === null
      ? 'Себестоимость не заполнена: маржа не рассчитана.'
      : coverage < 100
        ? `Маржа посчитана для ${formatPercent(coverage, 0)} выручки. Оставшиеся ${formatPercent(100 - coverage, 0)} не входят в маржу: не заполнена себестоимость.`
        : 'Себестоимость заполнена по всей выручке.',
    revenueFormatted,
    segments,
    ariaLabel,
  }
}

const CHANNEL_COLORS: Record<ChannelBadgeVariant, string> = {
  'marketplace-wb': 'hsl(var(--chart-wildberries))',
  'marketplace-oz': 'hsl(var(--info))',
  'marketplace-ym': 'hsl(var(--warning))',
  default: 'hsl(var(--muted-foreground))',
}

export function channelColor(variant: ChannelBadgeVariant): string {
  return CHANNEL_COLORS[variant]
}

export type ChannelInfoMap = Map<string, { name: string; code: string | null }>

function channelLabel(channelId: string, channels: ChannelInfoMap): string {
  return channels.get(channelId)?.name ?? `Канал ${channelId.slice(0, 8)}`
}

export interface ChannelMarginRow {
  channelId: string
  label: string
  variant: ChannelBadgeVariant
  color: string
  marginFormatted: string
  marginNegative: boolean
  marginPercentText: string
  coverageText: string
  coverageWarning: boolean
  shareText: string
  sparkline: number[]
}

export interface ChannelTotalRow {
  marginFormatted: string
  marginNegative: boolean
  marginPercentText: string
  coverageText: string
  coverageWarning: boolean
  shareText: string
  sparkline: number[]
}

function pointMarginForChannel(points: MarginDashboardPoint[], channelId: string): number[] {
  return points.map((point: MarginDashboardPoint) => {
    const found = point.channels.find((item) => item.channelId === channelId)
    return found?.margin ?? 0
  })
}

/** Channel rows of the table: names and colours are resolved locally, the figures are backend ones. */
export function buildChannelRows(
  channels: MarginDashboardChannel[],
  channelMap: ChannelInfoMap,
  series: MarginDashboardSeries,
  currency: string,
): ChannelMarginRow[] {
  return channels.map((channel: MarginDashboardChannel) => {
    const known = channelMap.get(channel.channelId)
    const variant: ChannelBadgeVariant = channelDisplay(known?.code).variant

    return {
      channelId: channel.channelId,
      label: channelLabel(channel.channelId, channelMap),
      variant,
      color: channelColor(variant),
      marginFormatted: formatMoney(channel.margin, currency),
      marginNegative: channel.margin !== null && channel.margin < 0,
      marginPercentText: formatPercent(channel.contributionMarginPercent),
      coverageText: channel.coveragePercent === null ? '—' : formatPercent(channel.coveragePercent, 0),
      coverageWarning: channel.coveragePercent !== null && channel.coveragePercent < 100,
      shareText: formatPercent(channel.sharePercent),
      sparkline: pointMarginForChannel(series.points, channel.channelId),
    }
  })
}

export function buildChannelTotalRow(
  margin: MarginDashboardMargin,
  series: MarginDashboardSeries,
  currency: string,
): ChannelTotalRow {
  return {
    marginFormatted: formatMoney(margin.amount, currency),
    marginNegative: margin.amount !== null && margin.amount < 0,
    marginPercentText: formatPercent(margin.contributionMarginPercent),
    coverageText: margin.coveragePercent === null ? '—' : formatPercent(margin.coveragePercent, 0),
    coverageWarning: margin.coveragePercent !== null && margin.coveragePercent < 100,
    shareText: formatPercent(100),
    sparkline: series.points.map((point: MarginDashboardPoint) => point.margin ?? 0),
  }
}

export interface MarginChartChannelValue {
  channelId: string
  label: string
  color: string
  valueFormatted: string
  negative: boolean
}

export interface MarginChartPoint {
  idx: number
  periodStart: string
  periodEnd: string
  shortLabel: string
  fullLabel: string
  partialNote: string
  isPartial: boolean
  margin: number
  marginValue: number | null
  marginFormatted: string
  marginNegative: boolean
  contributionPercentText: string
  coverage: number | null
  coverageText: string
  coverageWarning: boolean
  channels: MarginChartChannelValue[]
}

export interface MarginChartModel {
  points: MarginChartPoint[]
  ariaLabel: string
}

interface IsoParts {
  year: number
  month: number
  day: number
}

function splitIso(iso: string): IsoParts {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

function periodLabels(
  periodStart: string,
  periodEnd: string,
  horizon: string,
  seriesTo: string,
): { shortLabel: string; fullLabel: string; partialNote: string } {
  const start: IsoParts = splitIso(periodStart)
  const effectiveEnd: string = periodEnd > seriesTo ? seriesTo : periodEnd
  const end: IsoParts = splitIso(effectiveEnd)

  if (horizon === 'Month') {
    return {
      shortLabel: MONTHS_SHORT[start.month - 1],
      fullLabel: `${MONTHS_NOMINATIVE[start.month - 1]} ${start.year}`,
      partialNote: 'Месяц не завершён',
    }
  }

  if (horizon === 'Week') {
    return {
      shortLabel: `${start.day} ${MONTHS_SHORT[start.month - 1]}`,
      fullLabel: formatRangeLabel(periodStart, effectiveEnd),
      partialNote: 'Неделя не завершена',
    }
  }

  return {
    shortLabel: `${start.day} ${MONTHS_SHORT[start.month - 1]}`,
    fullLabel: `${start.day} ${MONTHS_GENITIVE[end.month - 1]} ${start.year}`,
    partialNote: 'День не завершён',
  }
}

/** Dynamics chart of the period: labels, partial notes and tooltip rows. */
export function buildChartModel(
  series: MarginDashboardSeries,
  channelMap: ChannelInfoMap,
  currency: string,
): MarginChartModel {
  const points: MarginChartPoint[] = series.points.map((point: MarginDashboardPoint, idx: number) => {
    const labels = periodLabels(point.periodStart, point.periodEnd, series.horizon, series.to)

    return {
      idx,
      periodStart: point.periodStart,
      periodEnd: point.periodEnd,
      shortLabel: labels.shortLabel,
      fullLabel: labels.fullLabel,
      partialNote: labels.partialNote,
      isPartial: point.isPartial,
      margin: point.margin ?? 0,
      marginValue: point.margin,
      marginFormatted: formatMoney(point.margin, currency),
      marginNegative: point.margin !== null && point.margin < 0,
      contributionPercentText: formatPercent(point.contributionMarginPercent),
      coverage: point.coveragePercent,
      coverageText: point.coveragePercent === null ? '—' : formatPercent(point.coveragePercent, 0),
      coverageWarning: point.coveragePercent !== null && point.coveragePercent < 100,
      channels: point.channels.map((channelPoint) => {
        const known = channelMap.get(channelPoint.channelId)
        const variant: ChannelBadgeVariant = channelDisplay(known?.code).variant

        return {
          channelId: channelPoint.channelId,
          label: channelLabel(channelPoint.channelId, channelMap),
          color: channelColor(variant),
          valueFormatted: formatMoney(channelPoint.margin, currency),
          negative: channelPoint.margin !== null && channelPoint.margin < 0,
        }
      }),
    }
  })

  return {
    points,
    ariaLabel: buildChartAria(points, currency, HORIZON_UNITS[series.horizon] ?? 'периодам'),
  }
}

function buildChartAria(points: MarginChartPoint[], currency: string, unit: string): string {
  if (points.length === 0) {
    return 'График маржи до налогов: данных нет'
  }

  let maxPoint: MarginChartPoint = points[0]
  let minPoint: MarginChartPoint = points[0]

  for (const point of points) {
    if (point.margin > maxPoint.margin) {
      maxPoint = point
    }
    if (point.margin < minPoint.margin) {
      minPoint = point
    }
  }

  const last: MarginChartPoint = points[points.length - 1]

  return `График маржи до налогов по ${unit}. Максимум ${formatMoney(maxPoint.marginValue, currency)} — ${maxPoint.fullLabel}, минимум ${formatMoney(minPoint.marginValue, currency)} — ${minPoint.fullLabel}, последнее значение ${last.marginFormatted}${last.isPartial ? ', период не завершён' : ''}.`
}
