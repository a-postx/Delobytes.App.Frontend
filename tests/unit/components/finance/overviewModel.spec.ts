import { describe, expect, it } from 'vitest'
import type {
  PnlOverviewAttention,
  PnlOverviewMargin,
  PnlOverviewNetProfit,
  PnlOverviewPeriodExpenses,
  PnlOverviewResponse,
  PnlOverviewTaxes,
  PnlProductRankingResponse,
  PnlSummaryRow,
} from '@/types/finance'
import type { PnlStatementRow } from '@/components/finance/types'
import {
  buildCoverageView,
  buildDynamicsSeries,
  buildDynamicsTable,
  buildMarginBreakdowns,
  buildMarginSummary,
  buildNetProfitSummary,
  buildOperatingProfitBreakdown,
  buildSkuRankings,
  buildWaterfall,
  coverageOf,
  mapAttentionItems,
  mapKpis,
  provisionalShare,
} from '@/components/finance/overview/overviewModel'
import type { StatsStripItem } from '@/components/ui/stats-strip'

/** Intl inserts non-breaking spaces: assertions compare the readable form. */
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function makeRow(overrides: Partial<PnlSummaryRow> = {}): PnlSummaryRow {
  return {
    productId: null,
    sku: null,
    rank: null,
    channelId: null,
    isUnlinkedProduct: false,
    periodStart: '2025-12-01',
    periodEnd: '2025-12-31',
    isPartial: false,
    lines: 0,
    revenueAmount: null,
    commissionAmount: null,
    acquiringAmount: null,
    deliveryFeeAmount: null,
    refundAmount: null,
    compensationAmount: null,
    netRevenueAmount: null,
    productionCostAmount: null,
    estimatedTax: null,
    margin: null,
    marginFromSalesAmount: null,
    marginWithoutSaleAmount: null,
    taxAdjustedMargin: null,
    contributionMarginPercent: null,
    returnOnSoldCostPercent: null,
    quantityOrdered: 0,
    quantitySold: 0,
    revenueWithMarginAmount: 0,
    productionCostWithMarginAmount: 0,
    netRevenueWithMarginAmount: 0,
    netRevenueWithoutCostAmount: 0,
    revenueWithoutCostAmount: 0,
    isMarginComplete: true,
    isTaxAdjustedMarginComplete: true,
    provisionalRevenueAmount: 0,
    overdueRevenueAmount: 0,
    closedWithExceptionRevenueAmount: 0,
    completenessState: 'Complete',
    ...overrides,
  }
}

const DECEMBER: PnlSummaryRow = makeRow({
  revenueAmount: 4812400,
  compensationAmount: 186300,
  commissionAmount: -612900,
  deliveryFeeAmount: -214700,
  refundAmount: -97400,
  acquiringAmount: -38500,
  netRevenueAmount: 4035200,
  netRevenueWithoutCostAmount: 131800,
  netRevenueWithMarginAmount: 3903400,
  productionCostWithMarginAmount: 2381100,
  margin: 1522300,
  contributionMarginPercent: 39.0,
  returnOnSoldCostPercent: 63.93,
  roiPercent: 58.2,
  estimatedTax: 98400,
  taxAdjustedMargin: 1423900,
  isTaxAdjustedMarginComplete: true,
  quantitySold: 3412,
  quantityOrdered: 3786,
  provisionalRevenueAmount: 567000,
  revenueWithMarginAmount: 4660000,
  isMarginComplete: false,
})

const MARGIN: PnlOverviewMargin = {
  amount: 1522300,
  previousAmount: null,
  deltaPercent: null,
  contributionMarginPercent: 39.0,
  returnOnSoldCostPercent: 63.93,
  coveragePercent: 96.8,
  previousCoveragePercent: null,
  isComplete: false,
  hasTaxProfile: true,
  estimatedTaxAmount: 98400,
  taxAdjustedMarginAmount: 1423900,
  isTaxAdjustedComplete: true,
}

function makeOverview(overrides: Partial<PnlOverviewResponse> = {}): PnlOverviewResponse {
  return {
    from: '2025-12-01',
    to: '2025-12-31',
    comparisonFrom: null,
    comparisonTo: null,
    currency: 'RUB',
    totals: DECEMBER,
    previousTotals: null,
    kpis: [
      { key: 'Revenue', value: 4812400, previousValue: null, deltaPercent: null, deltaPoints: null },
      { key: 'NetRevenue', value: 4035200, previousValue: null, deltaPercent: null, deltaPoints: null },
      { key: 'Sold', value: 3412, previousValue: null, deltaPercent: null, deltaPoints: null },
      { key: 'AverageCheck', value: 1410.5, previousValue: null, deltaPercent: null, deltaPoints: null },
      { key: 'Buyout', value: 90.1, previousValue: null, deltaPercent: null, deltaPoints: null },
    ],
    margin: MARGIN,
    taxes: { hasTaxProfile: false, isComplete: false, coveragePercent: null, lines: [], totalTaxAmount: null },
    netProfit: null,
    channels: [],
    attention: [],
    statement: null,
    productCount: 0,
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

function rowOf(model: { rows: PnlStatementRow[] }, key: string): PnlStatementRow {
  const row: PnlStatementRow | undefined = model.rows.find(
    (item: PnlStatementRow) => item.key === key,
  )
  if (!row) {
    throw new Error(`No waterfall row ${key}`)
  }
  return row
}

describe('buildWaterfall', () => {
  const model = buildWaterfall(DECEMBER, 'RUB')

  it('renders the ten lines of the statement', () => {
    expect(model.rows.map((row: PnlStatementRow) => row.key)).toEqual([
      'revenue',
      'compensation',
      'commission',
      'delivery',
      'refund',
      'acquiring',
      'netRevenue',
      'withoutCost',
      'cost',
      'margin',
    ])
  })

  it('signs the components and their percent of revenue', () => {
    expect(plain(rowOf(model, 'compensation').percent ?? '')).toBe('+3,9%')
    expect(plain(rowOf(model, 'commission').percent ?? '')).toBe('−12,7%')
    expect(plain(rowOf(model, 'delivery').percent ?? '')).toBe('−4,5%')
    expect(plain(rowOf(model, 'refund').percent ?? '')).toBe('−2,0%')
    expect(plain(rowOf(model, 'acquiring').percent ?? '')).toBe('−0,8%')
    expect(plain(rowOf(model, 'withoutCost').percent ?? '')).toBe('−2,7%')
    expect(plain(rowOf(model, 'cost').percent ?? '')).toBe('−49,5%')

    expect(plain(rowOf(model, 'compensation').amount).startsWith('+')).toBe(true)
    expect(plain(rowOf(model, 'commission').amount).startsWith('−')).toBe(true)
  })

  it('ends with the margin of the period', () => {
    expect(plain(rowOf(model, 'margin').amount)).toContain('1 522 300')
    expect(rowOf(model, 'margin').tone).toBe('result')
    expect(model.axisTicks.length).toBeGreaterThanOrEqual(4)
    expect(model.axisTicks[0]).toEqual({ position: 0, label: '0' })
  })

  it('hides a component the channel never reported', () => {
    const withoutRefunds = buildWaterfall({ ...DECEMBER, refundAmount: null }, 'RUB')

    expect(withoutRefunds.rows.some((row: PnlStatementRow) => row.key === 'refund')).toBe(false)
  })

  it('keeps every bar inside the shared scale', () => {
    const model = buildWaterfall(DECEMBER, 'RUB')

    for (const row of model.rows) {
      expect(row.bar?.offset ?? 0).toBeGreaterThanOrEqual(0)
      expect((row.bar?.offset ?? 0) + (row.bar?.width ?? 0)).toBeLessThanOrEqual(100.001)
    }

    // A positive compensation lifts the running total above the revenue: the scale follows it.
    expect(model.max).toBeGreaterThan(DECEMBER.revenueAmount ?? 0)
  })

  it('ends the scale on a round number the last tick reaches', () => {
    const model = buildWaterfall(DECEMBER, 'RUB')

    // The running total tops out at 4 998 700, so the axis stops on the next round step and its
    // last label sits on the right edge instead of leaving an unlabelled tail.
    expect(model.max).toBe(5_000_000)
    expect(model.axisTicks[model.axisTicks.length - 1]).toEqual({ position: 100, label: '5 млн' })
  })

  it('measures the bars against that same round scale', () => {
    const model = buildWaterfall(DECEMBER, 'RUB')

    expect(((rowOf(model, 'revenue').bar?.width ?? 0) / 100) * model.max).toBeCloseTo(
      DECEMBER.revenueAmount ?? 0,
      1,
    )
    expect(((rowOf(model, 'netRevenue').bar?.width ?? 0) / 100) * model.max).toBeCloseTo(
      DECEMBER.netRevenueAmount ?? 0,
      1,
    )
  })


  it('shows an unknown margin as a dash instead of zero', () => {
    const model = buildWaterfall({ ...DECEMBER, margin: null }, 'RUB')
    const result = rowOf(model, 'margin')

    expect(plain(result.amount)).toBe('—')
    expect(result.bar?.width).toBe(0)
    expect(result.tone).toBe('result')
  })

  it('marks a negative result as a loss and calls the uncovered revenue what it is', () => {
    const model = buildWaterfall({ ...DECEMBER, margin: -33317 }, 'RUB')
    const withoutCost = rowOf(model, 'withoutCost')

    expect(rowOf(model, 'margin').tone).toBe('loss')
    expect(withoutCost.label).toBe('Без себестоимости')
    expect(withoutCost.tone).toBe('sub')
  })
})

describe('buildMarginSummary', () => {
  it('names the coverage in the badge instead of saying «частично»', () => {
    const summary = buildMarginSummary(MARGIN, 'RUB')

    expect(summary.state).toBe('partial')
    expect(summary.badgeVariant).toBe('warning')
    expect(plain(summary.badgeLabel ?? '')).toBe('97% выручки')
    expect(plain(summary.coverageLabel)).toBe('97 из 100% выручки')
  })

  it('reports a margin nobody could compute as unavailable', () => {
    const summary = buildMarginSummary(
      { ...MARGIN, amount: null, coveragePercent: 0, isComplete: false },
      'RUB',
    )

    expect(summary.state).toBe('unavailable')
    expect(summary.badgeVariant).toBe('muted')
    expect(summary.badgeLabel).toBe('нет данных')
    expect(plain(summary.marginFormatted)).toBe('—')
  })

  it('hides the badge when the margin covers the whole revenue', () => {
    const summary = buildMarginSummary({ ...MARGIN, coveragePercent: 100, isComplete: true }, 'RUB')

    expect(summary.state).toBe('complete')
    expect(summary.badgeLabel).toBeNull()
  })

  it('splits the total into the sales and the lines that never sold', () => {
    const totals = makeRow({ marginFromSalesAmount: null, marginWithoutSaleAmount: -50 })
    const summary = buildMarginSummary({ ...MARGIN, amount: -50 }, 'RUB', totals)

    expect(summary.split).not.toBeNull()
    expect(plain(summary.split?.salesFormatted ?? '')).toBe('—')
    expect(plain(summary.split?.noSaleFormatted ?? '')).toContain('50')
  })

  it('omits the split when only the sales carry a margin', () => {
    expect(buildMarginSummary(MARGIN, 'RUB', DECEMBER).split).toBeNull()
  })

  it('takes ROI from the sold-cost base, not from the invested one', () => {
    const summary = buildMarginSummary(MARGIN, 'RUB')

    expect(summary.roiPercent).toBe('63,9%')
    expect(summary.contributionPercent).toBe('39,0%')
    expect(summary.partial).toBe(true)
  })

  it('renders an unknown ROI as an em dash', () => {
    const summary = buildMarginSummary({ ...MARGIN, returnOnSoldCostPercent: null }, 'RUB')

    expect(summary.roiPercent).toBe('—')
  })

  it('prints the delta the backend dared to compare and hides its absence', () => {
    expect(buildMarginSummary({ ...MARGIN, deltaPercent: 8.4 }, 'RUB').delta?.text).toBe('8,4%')
    expect(buildMarginSummary(MARGIN, 'RUB').delta).toBeUndefined()
  })
})

const NET_TAXES: PnlOverviewTaxes = {
  hasTaxProfile: true,
  isComplete: true,
  coveragePercent: 100,
  lines: [
    { kind: 'UsnIncome', ratePercent: 6, baseAmount: 6000, amount: 360 },
    { kind: 'Vat', ratePercent: 5, baseAmount: 6300, amount: 300 },
  ],
  totalTaxAmount: 660,
}

const NET_PROFIT: PnlOverviewNetProfit = {
  amount: 1340,
  marginPercent: 21.3,
  isComplete: true,
}

const PERIOD_EXPENSES: PnlOverviewPeriodExpenses = {
  totalAmount: 600,
  previousTotalAmount: null,
  deltaPercent: null,
  categories: [
    { categoryId: 'c1', name: 'Хранение', amount: 400, previousAmount: null },
    { categoryId: 'c2', name: 'Реклама', amount: 200, previousAmount: null },
  ],
  operatingProfitAmount: 2000,
  previousOperatingProfitAmount: null,
  operatingProfitDeltaPercent: null,
}

describe('buildNetProfitSummary', () => {
  it('splits the taxes into USN and VAT rows and builds the composition bar', () => {
    const summary = buildNetProfitSummary(NET_TAXES, NET_PROFIT, 2600, PERIOD_EXPENSES, 6300, 'RUB')

    expect(summary.state).toBe('complete')
    expect(summary.partial).toBe(false)
    expect(plain(summary.netFormatted)).toBe('1 340 ₽')
    expect(summary.marginPercentFormatted).toBe('21,3%')
    expect(summary.profileLabel).toBe('УСН «Доходы» 6% · НДС 5%')
    expect(plain(summary.totalTaxFormatted)).toBe('−660 ₽')
    expect(plain(summary.totalShareLabel ?? '')).toBe('10,5% выручки')

    expect(summary.taxRows.map((row) => row.name)).toEqual(['УСН «Доходы»', 'НДС'])
    expect(summary.taxRows[0].rateLabel).toBe('6%')
    expect(plain(summary.taxRows[0].baseNote)).toBe('выручка без НДС 6 000 ₽ × 6%')
    expect(plain(summary.taxRows[0].amountFormatted)).toBe('−360 ₽')
    expect(summary.taxRows[0].dotClass).toBe('bg-primary')
    expect(summary.taxRows[1].rateLabel).toBe('5%')
    expect(plain(summary.taxRows[1].baseNote)).toBe('включён в выручку 6 300 ₽')
    expect(plain(summary.taxRows[1].amountFormatted)).toBe('−300 ₽')
    expect(summary.taxRows[1].dotClass).toBe('bg-info')

    expect(plain(summary.breakdown?.caption ?? '')).toBe('Из операционной прибыли 2 000 ₽')
    expect(summary.breakdown?.segments.map((segment) => segment.label)).toEqual([
      'УСН «Доходы»',
      'НДС',
      'Чистая прибыль',
    ])
    expect(summary.breakdown?.segments[0].share).toBeCloseTo(18, 1)
    expect(summary.breakdown?.segments[1].share).toBeCloseTo(15, 1)
    expect(summary.breakdown?.segments[2].share).toBeCloseTo(67, 1)
    expect(summary.breakdown?.segments[2].class).toBe('bg-success')
    expect(summary.breakdown?.lossLine).toBeNull()
  })

  it('marks a partial calculation with the coverage callout', () => {
    const summary = buildNetProfitSummary(
      { ...NET_TAXES, isComplete: false, coveragePercent: 94 },
      { ...NET_PROFIT, isComplete: false },
      2600,
      PERIOD_EXPENSES,
      6300,
      'RUB',
    )

    expect(summary.state).toBe('partial')
    expect(summary.partial).toBe(true)
    expect(summary.callout).toContain('94% выручки')
    expect(summary.taxRows).toHaveLength(2)
  })

  it('returns the empty state without a tax profile', () => {
    const summary = buildNetProfitSummary(
      { hasTaxProfile: false, isComplete: false, coveragePercent: null, lines: [], totalTaxAmount: null },
      null,
      2600,
      PERIOD_EXPENSES,
      6300,
      'RUB',
    )

    expect(summary.state).toBe('unavailable')
    expect(summary.emptyTitle).toBe('Налоговый профиль не задан')
    expect(summary.showSettingsLink).toBe(true)
    expect(summary.taxRows).toEqual([])
    expect(summary.breakdown).toBeNull()
    expect(plain(summary.netFormatted)).toBe('—')
  })

  it('shows a loss after taxes with an empty profit segment', () => {
    const summary = buildNetProfitSummary(
      NET_TAXES,
      { amount: -100, marginPercent: -1.6, isComplete: true },
      2600,
      PERIOD_EXPENSES,
      6300,
      'RUB',
    )

    expect(summary.negative).toBe(true)
    expect(summary.state).toBe('complete')
    expect(plain(summary.netFormatted)).toContain('−')
    expect(summary.breakdown?.segments[2].share).toBe(0)
    expect(summary.breakdown?.segments[2].class).toBe('bg-destructive')
    expect(plain(summary.breakdown?.lossLine ?? '')).toBe(
      'Налоги больше операционной прибыли на 100 ₽',
    )
  })

  it('omits the VAT row and names the profile without VAT', () => {
    const summary = buildNetProfitSummary(
      {
        hasTaxProfile: true,
        isComplete: true,
        coveragePercent: 100,
        lines: [{ kind: 'UsnIncome', ratePercent: 6, baseAmount: 6000, amount: 360 }],
        totalTaxAmount: 360,
      },
      NET_PROFIT,
      2600,
      PERIOD_EXPENSES,
      6300,
      'RUB',
    )

    expect(summary.profileLabel).toBe('УСН «Доходы» 6% · без НДС')
    expect(summary.taxRows).toHaveLength(1)
    expect(summary.breakdown?.segments).toHaveLength(2)
  })
})

describe('buildOperatingProfitBreakdown', () => {
  it('shows every expense category next to what is left of the margin', () => {
    const breakdown = buildOperatingProfitBreakdown(PERIOD_EXPENSES, 2600, 'RUB')

    expect(breakdown).not.toBeNull()
    expect(plain(breakdown?.caption ?? '')).toBe('Из маржинальной прибыли 2 600 ₽')
    expect(breakdown?.segments.map((segment) => segment.label)).toEqual([
      'Хранение',
      'Реклама',
      'Операционная прибыль',
    ])
    expect(breakdown?.segments[0].share).toBeCloseTo(15.38, 1)
    expect(breakdown?.segments[1].share).toBeCloseTo(7.69, 1)
    expect(breakdown?.segments[2].share).toBeCloseTo(76.92, 1)
    expect(breakdown?.segments[0].class).toBe('bg-primary/[.45]')
    expect(breakdown?.segments[1].class).toBe('bg-chart-3/[.55]')
    expect(breakdown?.segments[2].class).toBe('bg-success')
    expect(breakdown?.lossLine).toBeNull()
  })

  it('groups the categories beyond the palette into «Прочие»', () => {
    const categories = [700, 600, 500, 400, 300, 200, 100].map((amount, index) => ({
      categoryId: `c${index}`,
      name: `Статья ${index + 1}`,
      amount,
    }))
    const breakdown = buildOperatingProfitBreakdown(
      { ...PERIOD_EXPENSES, totalAmount: 2800, categories, operatingProfitAmount: 2200 },
      5000,
      'RUB',
    )

    expect(breakdown?.segments).toHaveLength(7)
    expect(breakdown?.segments[5].label).toBe('Прочие')
    expect(breakdown?.segments[5].class).toBe('bg-foreground/[.34]')
    expect(plain(breakdown?.segments[5].value ?? '')).toBe('300 ₽')
    expect(breakdown?.segments[6].label).toBe('Операционная прибыль')
  })

  it('shows an operating loss instead of a negative segment', () => {
    const breakdown = buildOperatingProfitBreakdown(
      { ...PERIOD_EXPENSES, operatingProfitAmount: -100 },
      500,
      'RUB',
    )

    expect(breakdown?.segments[2].label).toBe('Операционная прибыль')
    expect(breakdown?.segments[2].share).toBe(0)
    expect(breakdown?.segments[2].class).toBe('bg-destructive')
    expect(plain(breakdown?.lossLine ?? '')).toBe(
      'Периодические расходы больше маржинальной прибыли на 100 ₽',
    )
    expect(breakdown?.segments[0].share).toBeCloseTo(400 / 600 * 100, 1)
  })

  it('is hidden without expenses or with an unknown margin', () => {
    const empty: PnlOverviewPeriodExpenses = { ...PERIOD_EXPENSES, categories: [], totalAmount: 0 }

    expect(buildOperatingProfitBreakdown(empty, 2600, 'RUB')).toBeNull()
    expect(buildOperatingProfitBreakdown(PERIOD_EXPENSES, 0, 'RUB')).toBeNull()
    expect(buildOperatingProfitBreakdown(PERIOD_EXPENSES, null, 'RUB')).toBeNull()
    expect(buildOperatingProfitBreakdown(null, 2600, 'RUB')).toBeNull()
  })
})

describe('coverage', () => {
  it('computes the share of revenue with a known cost', () => {
    expect(coverageOf(DECEMBER)).toBeCloseTo(0.968, 3)
  })
})

describe('mapKpis', () => {
  const items: StatsStripItem[] = mapKpis(makeOverview(), 'RUB')
  const itemOf = (key: string): StatsStripItem => {
    const item: StatsStripItem | undefined = items.find((entry: StatsStripItem) => entry.key === key)
    if (!item) {
      throw new Error(`No KPI ${key}`)
    }
    return item
  }

  it('keeps the five metrics of the mock', () => {
    expect(items).toHaveLength(5)
    expect(plain(itemOf('revenue').value)).toBe('4 812 400')
    expect(itemOf('revenue').unit).toBe('₽')
  })

  it('prints the average check, buyout and provisional share the backend measured', () => {
    expect(plain(itemOf('averageCheck').value)).toBe('1 411')
    expect(plain(itemOf('buyout').value)).toBe('90,1')
    expect(plain(itemOf('buyout').caption ?? '')).toBe('невыкуп 9,9%')
    expect(plain(itemOf('sold').caption ?? '')).toBe('заказов 3 786')
    expect(plain(itemOf('netRevenue').caption ?? '')).toContain('83,9%')
    expect(Math.round((provisionalShare(DECEMBER) ?? 0) * 10) / 10).toBe(11.8)
  })

  it('prints a delta in percent and a share movement in points', () => {
    const moved: PnlOverviewResponse = makeOverview({
      kpis: [
        { key: 'Revenue', value: 110, previousValue: 100, deltaPercent: 10, deltaPoints: null },
        { key: 'Buyout', value: 90, previousValue: 89.3, deltaPercent: null, deltaPoints: 0.7 },
      ],
    })

    const metrics: StatsStripItem[] = mapKpis(moved, 'RUB')

    expect(metrics.find((item: StatsStripItem) => item.key === 'revenue')?.delta?.text).toBe('10,0%')
    expect(metrics.find((item: StatsStripItem) => item.key === 'buyout')?.delta?.text).toBe('+0,7 п.п.')
  })

  it('renders dashes for an empty period', () => {
    const empty: StatsStripItem[] = mapKpis(null, 'RUB')

    expect(empty.every((item: StatsStripItem) => item.value === '—')).toBe(true)
  })

  it('marks every metric incomplete and hides its delta when the period misses reports', () => {
    const incomplete: PnlOverviewResponse = makeOverview({
      kpis: [
        { key: 'Revenue', value: 110, previousValue: 100, deltaPercent: 10, deltaPoints: null },
      ],
      coverage: {
        from: '2025-12-01',
        to: '2025-12-31',
        periodDays: 31,
        uncoveredDays: 3,
        isComplete: false,
        coveredThrough: '2025-12-28',
        channels: [{ channelId: 'wb', coveredThrough: '2025-12-28' }],
        days: [
          { date: '2025-12-29', channelIds: ['wb'] },
          { date: '2025-12-30', channelIds: ['wb'] },
          { date: '2025-12-31', channelIds: ['wb'] },
        ],
      },
    })

    const metrics: StatsStripItem[] = mapKpis(
      incomplete,
      'RUB',
      'Данные за период неполные: нет отчёта Wildberries за 29–31 декабря',
    )

    expect(metrics.every((item: StatsStripItem) => item.badge === 'неполно')).toBe(true)
    expect(
      metrics.every(
        (item: StatsStripItem) =>
          item.badgeHint === 'Данные за период неполные: нет отчёта Wildberries за 29–31 декабря',
      ),
    ).toBe(true)
    expect(metrics.find((item: StatsStripItem) => item.key === 'revenue')?.delta).toBeUndefined()
  })

  it('leaves the badge without a hint when no coverage hint was given', () => {
    const incomplete: PnlOverviewResponse = makeOverview({
      coverage: {
        from: '2025-12-01',
        to: '2025-12-31',
        periodDays: 31,
        uncoveredDays: 3,
        isComplete: false,
        coveredThrough: '2025-12-28',
        channels: [{ channelId: 'wb', coveredThrough: '2025-12-28' }],
        days: [{ date: '2025-12-29', channelIds: ['wb'] }],
      },
    })

    const metrics: StatsStripItem[] = mapKpis(incomplete, 'RUB')

    expect(metrics.every((item: StatsStripItem) => item.badgeHint === undefined)).toBe(true)
  })
})

describe('buildCoverageView', () => {
  const names = new Map<string, { name: string; code: string | null }>([
    ['wb', { name: 'Wildberries', code: 'wildberries' }],
    ['oz', { name: 'Ozon', code: 'ozon' }],
  ])

  it('names only the channels that have not delivered data and their uncovered days', () => {
    const view = buildCoverageView(
      {
        from: '2026-12-01',
        to: '2026-12-31',
        periodDays: 31,
        uncoveredDays: 3,
        isComplete: false,
        coveredThrough: '2026-12-28',
        channels: [
          { channelId: 'oz', coveredThrough: '2027-01-01' },
          { channelId: 'wb', coveredThrough: '2026-12-28' },
        ],
        days: [
          { date: '2026-12-29', channelIds: ['wb'] },
          { date: '2026-12-30', channelIds: ['wb'] },
          { date: '2026-12-31', channelIds: ['wb'] },
        ],
      },
      names,
    )

    expect(view?.isComplete).toBe(false)
    expect(view?.title).toBe('Итоги за период неполные: нет отчёта Wildberries за 29–31 декабря')
    expect(view?.badgeHint).toBe('Данные за период неполные: нет отчёта Wildberries за 29–31 декабря')
    expect(view?.sentences).toEqual([
      'Wildberries отдаёт финансовый отчёт раз в неделю. 3 дня из 31 (10% периода) не покрыты его данными. Выручка и прибыль вырастут после загрузки отчёта.',
    ])
    expect(view?.sentences.join(' ')).not.toContain('Ozon')
    expect(view?.coveredThroughLabel).toBe('1 – 28 дек')
    expect(view?.dataThroughLabel).toBe('Ozon — по 1 янв, Wildberries — по 28 дек')
    expect(view?.uncoveredDates).toEqual(['2026-12-29', '2026-12-30', '2026-12-31'])
  })

  it('returns null without coverage data', () => {
    expect(buildCoverageView(null, names)).toBeNull()
  })
})

describe('buildMarginBreakdowns', () => {
  it('splits revenue into the net part and the deductions', () => {
    const model = buildMarginBreakdowns(DECEMBER, 'RUB')

    expect(model.revenue.segments.map((segment) => segment.key)).toEqual(['net', 'deductions'])
    expect(model.revenue.segments[0].share).toBeCloseTo(83.85, 1)
    expect(plain(model.revenue.segments[1].value)).toBe('777 200')
  })

  it('drops the margin segment of a loss', () => {
    const model = buildMarginBreakdowns({ ...DECEMBER, margin: -1000 }, 'RUB')

    expect(model.net.loss).toBe(true)
    expect(model.net.segments.map((segment) => segment.key)).toEqual(['cost', 'withoutCost'])
  })

  it('builds a unified revenue stack with striped untracked net revenue', () => {
    const model = buildMarginBreakdowns(DECEMBER, 'RUB')

    expect(model.unified.segments.map((segment) => segment.key)).toEqual([
      'deductions',
      'withoutCost',
      'cost',
      'margin',
    ])
    expect(model.unified.segments[1].class).toBe('striped-untracked')
    expect(plain(model.unified.netPercentFormatted)).toBe('83,9%')
  })
})

describe('mapAttentionItems', () => {
  const attention: PnlOverviewAttention[] = [
    { code: 'Overdue', count: 43, amount: 128900 },
    { code: 'WithoutCost', count: 2, amount: 131800 },
    { code: 'Unlinked', count: 1, amount: 214300 },
    { code: 'Loss', count: 2, amount: -31800 },
    { code: 'Currency', count: 62, amount: null },
  ]

  const items = mapAttentionItems(
    attention,
    [
      { currency: 'KZT', lines: 54, revenueAmount: 171200 },
      { currency: 'BYN', lines: 8, revenueAmount: 16200 },
    ],
    'RUB',
  )

  const itemOf = (key: string) => {
    const item = items.find((entry) => entry.key === key)
    if (!item) {
      throw new Error(`No attention item ${key}`)
    }
    return item
  }

  it('reports the overdue documents and their revenue', () => {
    expect(itemOf('overdue').title).toBe('Просрочены документы по 43 строкам')
    expect(plain(itemOf('overdue').subtitle)).toContain('128 900')
    expect(itemOf('overdue').tone).toBe('danger')
    expect(itemOf('overdue').to).toBe('integrations-sync')
  })

  it('prints the product remarks with the counts the backend folded', () => {
    expect(itemOf('withoutCost').title).toBe('2 SKU без себестоимости')
    expect(plain(itemOf('withoutCost').subtitle)).toContain('131 800')
    expect(itemOf('withoutCost').query).toEqual({ segment: 'withoutCost' })
    expect(itemOf('unlinked').title).toBe('Продажи без привязки к каталогу')
    expect(plain(itemOf('unlinked').subtitle)).toContain('214 300')
    expect(itemOf('unlinked').query).toBeUndefined()
  })

  it('sums the loss-making products', () => {
    expect(itemOf('loss').title).toBe('2 убыточных SKU')
    expect(plain(itemOf('loss').subtitle)).toContain('31 800')
    expect(plain(itemOf('loss').subtitle)).toContain('−')
    expect(itemOf('loss').query).toEqual({ segment: 'loss' })
  })

  it('lists the excluded currencies by code', () => {
    expect(itemOf('currency').title).toBe('62 строки в других валютах')
    expect(itemOf('currency').subtitle).toContain('KZT — 54, BYN — 8')
  })
})

describe('buildSkuRankings', () => {
  const row = (id: string, margin: number): PnlSummaryRow =>
    makeRow({ productId: id, sku: id.toUpperCase(), margin, contributionMarginPercent: 10 })

  const ranking = (rows: PnlSummaryRow[], rankedRows: number): PnlProductRankingResponse => ({
    rows,
    rankedRows,
    totalRows: rankedRows,
    currency: 'RUB',
    excludedByCurrency: 0,
    excludedCurrencies: [],
    sortBy: 'margin',
    descending: true,
    take: 5,
  })

  it('shows one column when the population is short', () => {
    const result = buildSkuRankings(ranking([row('a', 100)], 4), ranking([row('a', 100)], 4), 'RUB')

    expect(result.leadersOnly).toBe(true)
    expect(result.losers).toHaveLength(0)
  })

  it('removes the products that already lead from the losing column', () => {
    const result = buildSkuRankings(
      ranking([row('a', 100), row('b', 90)], 7),
      ranking([row('a', 100), row('c', -10), row('d', -20)], 7),
      'RUB',
    )

    expect(result.leadersOnly).toBe(false)
    expect(result.losers.map((item) => item.id)).toEqual(['c', 'd'])
  })

  it('reports an empty population', () => {
    const result = buildSkuRankings(ranking([], 0), null, 'RUB')

    expect(result.empty).toBe(true)
  })
})

describe('buildDynamicsSeries', () => {
  const range = { from: '2025-12-01', to: '2025-12-31' }

  it('clips the last week to the range and counts its days', () => {
    const week = makeRow({
      periodStart: '2025-12-29',
      periodEnd: '2026-01-04',
      isPartial: true,
      revenueAmount: 434000,
      netRevenueAmount: 360000,
      margin: 129600,
      productionCostWithMarginAmount: 214700,
      netRevenueWithoutCostAmount: 19600,
    })

    const points = buildDynamicsSeries([week], range, 'Week')

    expect(points[0].label).toBe('29–31 дек')
    expect(points[0].fullLabel).toBe('29 – 31 декабря 2025')
    expect(points[0].days).toBe(3)
    expect(points[0].isPartial).toBe(true)
    expect(points[0].deductions).toBe(74000)
    expect(buildDynamicsTable(points, 'RUB')[0].partialNote).toBe('3 дн.')
    expect(buildDynamicsTable(points, 'RUB')[0].key).toBe('period-2025-12-29')
  })

  it('labels months and keeps an unknown margin as an em dash', () => {
    const month = makeRow({ periodStart: '2025-12-01', periodEnd: '2025-12-31', revenueAmount: 100 })

    const points = buildDynamicsSeries([month], range, 'Month')

    expect(points[0].label).toBe('дек 2025')
    expect(points[0].fullLabel).toBe('декабрь 2025')
    expect(buildDynamicsTable(points, 'RUB')[0].margin).toBe('—')
  })

  it('marks uncovered days and lifts the mark to the average of the covered days', () => {
    const rows: PnlSummaryRow[] = [
      makeRow({ periodStart: '2025-12-01', periodEnd: '2025-12-01', revenueAmount: 100_000 }),
      makeRow({ periodStart: '2025-12-02', periodEnd: '2025-12-02', revenueAmount: 300_000 }),
      makeRow({ periodStart: '2025-12-03', periodEnd: '2025-12-03', revenueAmount: 40_000 }),
    ]

    const points = buildDynamicsSeries(rows, range, 'Day', ['2025-12-03'])

    expect(points[0].uncovered).toBe(false)
    expect(points[0].coverageMark).toBe(0)
    expect(points[2].uncovered).toBe(true)
    expect(points[2].coverageMark).toBe(160_000)
    expect(points[2].coverageNote).toBe('данные неполные')
  })
})
