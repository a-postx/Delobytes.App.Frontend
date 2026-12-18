import { describe, expect, it } from 'vitest'
import type {
  MarginDashboardChannel,
  MarginDashboardMargin,
  MarginDashboardSeries,
} from '@/types/financeMargin'
import {
  buildChannelRows,
  buildChannelTotalRow,
  buildChartModel,
  buildCoverageView,
  buildMarginSummary,
} from '@/components/finance/margin/marginDashboardModel'
import type { ChannelInfoMap } from '@/components/finance/margin/marginDashboardModel'

/** Intl inserts non-breaking spaces: assertions compare the readable form. */
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

const CHANNEL_WB = '11111111-1111-1111-1111-111111111111'
const CHANNEL_OZ = '22222222-2222-2222-2222-222222222222'

const CHANNELS: ChannelInfoMap = new Map([
  [CHANNEL_WB, { name: 'Wildberries', code: 'wildberries' }],
  [CHANNEL_OZ, { name: 'Ozon', code: 'ozon' }],
])

const MARGIN: MarginDashboardMargin = {
  amount: 1284600,
  previousAmount: 1118400,
  deltaPercent: 14.9,
  deltaAmount: 166200,
  contributionMarginPercent: 24.8,
  coveragePercent: 96,
  isComplete: false,
  isPartial: false,
  tax: {
    hasTaxProfile: true,
    estimatedTaxAmount: 74200,
    taxAdjustedMarginAmount: 1210400,
    isComplete: false,
  },
  structure: {
    revenueAmount: 6240000,
    deductionsAmount: 900000,
    deductionsPercent: 14.4,
    withoutCostAmount: 245400,
    withoutCostPercent: 3.9,
    costAmount: 3810000,
    costPercent: 61.1,
    marginAmount: 1284600,
    marginPercent: 20.6,
  },
}

const CHANNELS_DATA: MarginDashboardChannel[] = [
  {
    channelId: CHANNEL_WB,
    margin: 690400,
    contributionMarginPercent: 26.1,
    coveragePercent: 100,
    isComplete: true,
    sharePercent: 53.7,
  },
  {
    channelId: CHANNEL_OZ,
    margin: 412300,
    contributionMarginPercent: 23.9,
    coveragePercent: 96,
    isComplete: false,
    sharePercent: 32.1,
  },
]

const SERIES: MarginDashboardSeries = {
  horizon: 'Month',
  from: '2026-01-01',
  to: '2026-12-17',
  points: [
    {
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      isPartial: false,
      margin: 500000,
      contributionMarginPercent: 24,
      coveragePercent: 100,
      isComplete: true,
      channels: [
        { channelId: CHANNEL_WB, margin: 310000 },
        { channelId: CHANNEL_OZ, margin: 190000 },
      ],
    },
    {
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      isPartial: true,
      margin: 780000,
      contributionMarginPercent: 23.9,
      coveragePercent: 92,
      isComplete: false,
      channels: [
        { channelId: CHANNEL_WB, margin: 420000 },
        { channelId: CHANNEL_OZ, margin: null },
      ],
    },
  ],
}

describe('marginDashboardModel', () => {
  it('formats the period summary with the backend delta and tax', () => {
    const view = buildMarginSummary(
      MARGIN,
      'RUB',
      '18 ноя – 17 дек 2026',
      '18 окт – 17 ноя 2026',
    )

    expect(view.periodLabel).toBe('18 ноя – 17 дек 2026')
    expect(plain(view.amountFormatted)).toBe('1 284 600 ₽')
    expect(view.marginPercentText).toBe('24,8%')
    expect(view.delta).toMatchObject({
      direction: 'up',
      tone: 'positive',
      percentText: '14,9%',
    })
    expect(plain(view.delta?.amountText ?? '')).toBe('+166 200 ₽')
    expect(plain(view.previousText)).toBe('пред. период · 1 118 400 ₽')
    expect(plain(view.tax?.amountText ?? '')).toBe('74 200 ₽')
    expect(plain(view.tax?.afterTaxText ?? '')).toBe('1 210 400 ₽')
    expect(view.tax?.partial).toBe(true)
  })

  it('marks an unfinished period and hides a missing delta', () => {
    const view = buildMarginSummary(
      { ...MARGIN, previousAmount: null, deltaPercent: null, deltaAmount: null, isPartial: true },
      'RUB',
      '1 – 17 дек 2026',
      '1 – 17 ноя 2026',
    )

    expect(view.periodLabel).toBe('1 – 17 дек 2026 · не завершён')
    expect(view.delta).toBeNull()
  })

  it('builds the coverage segments from the backend shares and omits zero parts', () => {
    const view = buildCoverageView(MARGIN, 'RUB')

    expect(view.badgeLabel).toBe('96% выручки')
    expect(view.warn).toBe(true)
    expect(plain(view.revenueFormatted)).toBe('6 240 000 ₽')
    expect(view.segments.map((segment) => segment.key)).toEqual([
      'deductions',
      'withoutCost',
      'cost',
      'margin',
    ])
    expect(view.segments[1]?.percentText).toBe('3,9%')
    expect(view.segments[1]?.barClass).toBe('striped-untracked')
    expect(view.ariaLabel).toContain('Без себестоимости')
  })

  it('marks complete coverage as not warning', () => {
    const view = buildCoverageView(
      {
        ...MARGIN,
        coveragePercent: 100,
        isComplete: true,
        structure: {
          ...MARGIN.structure,
          withoutCostAmount: 0,
          withoutCostPercent: 0,
          costAmount: 4055400,
          costPercent: 65,
        },
      },
      'RUB',
    )

    expect(view.badgeLabel).toBe('100% выручки')
    expect(view.warn).toBe(false)
    expect(view.segments.map((segment) => segment.key)).toEqual(['deductions', 'cost', 'margin'])
  })

  it('maps channel rows with coverage warnings and sparklines from the series', () => {
    const rows = buildChannelRows(CHANNELS_DATA, CHANNELS, SERIES, 'RUB')

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      channelId: CHANNEL_WB,
      label: 'Wildberries',
      variant: 'marketplace-wb',
      coverageText: '100%',
      coverageWarning: false,
      shareText: '53,7%',
      sparkline: [310000, 420000],
    })
    expect(plain(rows[0]?.marginFormatted ?? '')).toBe('690 400 ₽')
    expect(rows[1]).toMatchObject({
      label: 'Ozon',
      coverageText: '96%',
      coverageWarning: true,
      sparkline: [190000, 0],
    })
  })

  it('builds the total channel row from the period margin', () => {
    const row = buildChannelTotalRow(MARGIN, SERIES, 'RUB')

    expect(plain(row.marginFormatted)).toBe('1 284 600 ₽')
    expect(row.coverageText).toBe('96%')
    expect(row.coverageWarning).toBe(true)
    expect(row.shareText).toBe('100,0%')
    expect(row.sparkline).toEqual([500000, 780000])
  })

  it('labels the dynamics points and marks the unfinished bucket', () => {
    const chart = buildChartModel(SERIES, CHANNELS, 'RUB')

    expect(chart.points[0]).toMatchObject({
      shortLabel: 'янв',
      fullLabel: 'Январь 2026',
      isPartial: false,
      coverageWarning: false,
    })
    expect(plain(chart.points[0]?.marginFormatted ?? '')).toBe('500 000 ₽')
    expect(chart.points[1]).toMatchObject({
      shortLabel: 'дек',
      fullLabel: 'Декабрь 2026',
      isPartial: true,
      partialNote: 'Месяц не завершён',
      coverageText: '92%',
      coverageWarning: true,
    })
    expect(chart.points[1]?.channels[0]).toMatchObject({
      label: 'Wildberries',
      color: 'hsl(var(--chart-wildberries))',
    })
    expect(plain(chart.points[1]?.channels[1]?.valueFormatted ?? '')).toBe('—')
    expect(chart.ariaLabel).toContain('График маржи до налогов по месяцам')
    expect(chart.ariaLabel).toContain('период не завершён')
  })

  it('labels week and day points by their clipped range', () => {
    const week = buildChartModel(
      {
        horizon: 'Week',
        from: '2026-12-14',
        to: '2026-12-17',
        points: [
          {
            ...SERIES.points[1]!,
            periodStart: '2026-12-14',
            periodEnd: '2026-12-20',
          },
        ],
      },
      CHANNELS,
      'RUB',
    )

    expect(week.points[0]?.shortLabel).toBe('14 дек')
    expect(plain(week.points[0]?.fullLabel ?? '')).toBe('14 – 17 дек 2026')
    expect(week.points[0]?.partialNote).toBe('Неделя не завершена')

    const day = buildChartModel(
      {
        horizon: 'Day',
        from: '2026-12-15',
        to: '2026-12-17',
        points: [
          {
            ...SERIES.points[1]!,
            periodStart: '2026-12-17',
            periodEnd: '2026-12-17',
          },
        ],
      },
      CHANNELS,
      'RUB',
    )

    expect(day.points[0]?.shortLabel).toBe('17 дек')
    expect(day.points[0]?.fullLabel).toBe('17 декабря 2026')
    expect(day.points[0]?.partialNote).toBe('День не завершён')
  })
})
