import { describe, expect, it } from 'vitest'
import type {
  PnlOverviewExpenseCategory,
  PnlOverviewResponse,
  PnlStatementRow,
  PnlStatementView,
} from '@/types/finance'
import { buildPnlStatementView } from '@/components/finance/pnl/pnlStatementModel'

/** Intl inserts non-breaking spaces: assertions compare the readable form. */
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function row(overrides: Partial<PnlStatementRow> & { key: string }): PnlStatementRow {
  return {
    kind: 'Detail',
    parentKey: null,
    name: null,
    amount: null,
    shareOfRevenue: null,
    previousAmount: null,
    deltaAmount: null,
    deltaPercent: null,
    effect: 'Neutral',
    ...overrides,
  }
}

const STATEMENT: PnlStatementView = {
  rows: [
    row({
      key: 'revenue',
      kind: 'Group',
      amount: 1600,
      shareOfRevenue: 100,
      previousAmount: 1000,
      deltaAmount: 600,
      deltaPercent: 60,
      effect: 'Favourable',
    }),
    row({
      key: 'compensation',
      parentKey: 'revenue',
      amount: 50,
      shareOfRevenue: 3.1,
      previousAmount: 50,
      deltaAmount: 0,
      deltaPercent: 0,
    }),
    row({
      key: 'commission',
      parentKey: 'revenue',
      amount: -320,
      shareOfRevenue: -20,
      previousAmount: -180,
      deltaAmount: 140,
      deltaPercent: 77.8,
      effect: 'Unfavourable',
    }),
    row({
      key: 'netRevenue',
      kind: 'Total',
      amount: 1240,
      shareOfRevenue: 77.5,
      previousAmount: 800,
      deltaAmount: 440,
      deltaPercent: 55,
      effect: 'Favourable',
    }),
    row({
      key: 'productionCost',
      amount: -700,
      shareOfRevenue: -43.8,
      previousAmount: -500,
      deltaAmount: 200,
      deltaPercent: 40,
      effect: 'Unfavourable',
    }),
    row({
      key: 'margin',
      kind: 'Total',
      amount: 540,
      shareOfRevenue: 33.8,
      previousAmount: 300,
      deltaAmount: 240,
      deltaPercent: 80,
      effect: 'Favourable',
    }),
    row({
      key: 'opex',
      kind: 'Group',
      amount: -160,
      shareOfRevenue: -10,
      previousAmount: -110,
      deltaAmount: 50,
      deltaPercent: 45.5,
      effect: 'Unfavourable',
    }),
    row({
      key: 'opex:1',
      parentKey: 'opex',
      name: 'Хранение',
      amount: -100,
      shareOfRevenue: -6.3,
      previousAmount: -80,
      deltaAmount: 20,
      deltaPercent: 25,
      effect: 'Unfavourable',
    }),
    row({
      key: 'opex:2',
      parentKey: 'opex',
      name: 'Транспорт',
      amount: 0,
      shareOfRevenue: 0,
      previousAmount: -30,
      deltaAmount: -30,
      deltaPercent: -100,
      effect: 'Favourable',
    }),
    row({
      key: 'operatingProfit',
      kind: 'Total',
      amount: 380,
      shareOfRevenue: 23.8,
      previousAmount: 190,
      deltaAmount: 190,
      deltaPercent: 100,
      effect: 'Favourable',
    }),
    row({
      key: 'tax',
      amount: -96,
      shareOfRevenue: -6,
      previousAmount: -60,
      deltaAmount: 36,
      deltaPercent: 60,
      effect: 'Unfavourable',
    }),
    row({
      key: 'netProfit',
      kind: 'Result',
      amount: 284,
      shareOfRevenue: 17.8,
      previousAmount: 130,
      deltaAmount: 154,
      deltaPercent: 118.5,
      effect: 'Favourable',
    }),
  ],
}

const CATEGORY: PnlOverviewExpenseCategory = {
  categoryId: 'c1',
  name: 'Хранение',
  amount: 160,
  previousAmount: 110,
}

function makeOverview(overrides: Partial<PnlOverviewResponse> = {}): PnlOverviewResponse {
  return {
    from: '2026-08-01',
    to: '2026-08-31',
    comparisonFrom: '2026-07-01',
    comparisonTo: '2026-07-31',
    currency: 'RUB',
    totals: null,
    previousTotals: null,
    kpis: [],
    margin: {
      amount: 540,
      previousAmount: 300,
      deltaPercent: 80,
      contributionMarginPercent: 43.5,
      returnOnSoldCostPercent: 77.1,
      coveragePercent: 100,
      previousCoveragePercent: 100,
      isComplete: true,
      hasTaxProfile: true,
      estimatedTaxAmount: 96,
      taxAdjustedMarginAmount: 444,
      isTaxAdjustedComplete: true,
    },
    taxes: {
      hasTaxProfile: true,
      isComplete: true,
      coveragePercent: 100,
      lines: [{ kind: 'UsnIncome', ratePercent: 6, baseAmount: 1600, amount: 96 }],
      totalTaxAmount: 96,
    },
    netProfit: { amount: 284, marginPercent: 17.8, isComplete: true },
    channels: [],
    attention: [],
    periodExpenses: {
      totalAmount: 160,
      previousTotalAmount: 110,
      deltaPercent: 45.5,
      categories: [CATEGORY],
      operatingProfitAmount: 380,
      previousOperatingProfitAmount: 190,
      operatingProfitDeltaPercent: 100,
    },
    statement: STATEMENT,
    productCount: 0,
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

describe('buildPnlStatementView', () => {
  it('returns null without a statement', () => {
    expect(buildPnlStatementView(null, 'RUB')).toBeNull()
    expect(buildPnlStatementView(makeOverview({ statement: null }), 'RUB')).toBeNull()
  })

  it('labels the fixed rows and dynamic expense categories', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')

    expect(view?.rows.map((item) => item.label)).toEqual([
      'Выручка',
      'Компенсация скидок (СПП)',
      'Комиссия маркетплейса',
      'Чистая выручка',
      'Себестоимость продаж',
      'Маржинальная прибыль',
      'Расходы периода',
      'Хранение',
      'Транспорт',
      'Операционная прибыль',
      'Налоги (оценка)',
      'Чистая прибыль',
    ])
  })

  it('formats amounts, shares and the comparison columns', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')
    const revenue = view?.rows[0]
    const compensation = view?.rows[1]
    const commission = view?.rows[2]
    const cost = view?.rows[4]

    expect(plain(revenue?.amountText ?? '')).toBe('1 600 ₽')
    expect(plain(revenue?.shareText ?? '')).toBe('100,0%')
    expect(plain(revenue?.previousAmountText ?? '')).toBe('1 000 ₽')
    expect(plain(revenue?.deltaText ?? '')).toBe('+600 ₽')
    expect(plain(revenue?.deltaPercentText ?? '')).toBe('+60,0%')

    expect(plain(compensation?.amountText ?? '')).toBe('+50 ₽')
    expect(plain(compensation?.deltaPercentText ?? '')).toBe('0,0%')
    expect(plain(commission?.amountText ?? '')).toBe('−320 ₽')
    expect(plain(commission?.deltaText ?? '')).toBe('+140 ₽')
    expect(plain(commission?.deltaPercentText ?? '')).toBe('+77,8%')
    expect(plain(cost?.amountText ?? '')).toBe('−700 ₽')
  })

  it('marks only the group rows that own children as expandable', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')

    expect(view?.rows.find((item) => item.key === 'revenue')?.hasChildren).toBe(true)
    expect(view?.rows.find((item) => item.key === 'opex')?.hasChildren).toBe(true)
    expect(view?.rows.find((item) => item.key === 'netRevenue')?.hasChildren).toBe(false)
    expect(view?.rows.find((item) => item.key === 'opex:1')?.hasChildren).toBe(false)
  })

  it('adds margin and tax notes to the matching rows', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')
    const margin = view?.rows.find((item) => item.key === 'margin')
    const tax = view?.rows.find((item) => item.key === 'tax')

    expect(plain(margin?.note ?? '')).toBe('маржа 43,5% от чистой выручки · ROI 77,1%')
    expect(tax?.note).toBe('УСН «Доходы» 6% · без НДС')
  })

  it('explains missing taxes with a note instead of an empty profile', () => {
    const overview = makeOverview({
      taxes: {
        hasTaxProfile: false,
        isComplete: false,
        coveragePercent: null,
        lines: [],
        totalTaxAmount: null,
      },
    })
    const view = buildPnlStatementView(overview, 'RUB')

    expect(view?.rows.find((item) => item.key === 'tax')?.note).toBe('Налоговый профиль не задан')
  })

  it('builds the four summary cells from the statement rows', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')
    const summary = view?.summary ?? []

    expect(summary.map((item) => item.label)).toEqual([
      'Выручка',
      'Маржинальная прибыль',
      'Операционная прибыль',
      'Чистая прибыль',
    ])
    expect(plain(summary[0].valueText)).toBe('1 600 ₽')
    expect(plain(summary[0].captionText ?? '')).toBe('+60,0% к пред. периоду')
    expect(summary[0].captionTone).toBe('positive')
    expect(plain(summary[1].captionText ?? '')).toBe('43,5% от чистой выручки · +80,0%')
    expect(summary[1].captionTone).toBe('positive')
    expect(plain(summary[2].captionText ?? '')).toBe('23,8% выручки · +100,0%')
    expect(summary[2].captionTone).toBe('positive')
    expect(plain(summary[3].captionText ?? '')).toBe('17,8% выручки · +118,5%')
    expect(summary[3].captionTone).toBe('positive')
    expect(summary[3].valueNegative).toBe(false)
  })

  it('marks a negative result with the destructive tone', () => {
    const loss = makeOverview({
      statement: {
        rows: [
          row({ key: 'revenue', kind: 'Group', amount: 1000, shareOfRevenue: 100 }),
          row({
            key: 'netProfit',
            kind: 'Result',
            amount: -120,
            shareOfRevenue: -12,
            deltaPercent: -110,
            effect: 'Unfavourable',
          }),
        ],
      },
    })
    const view = buildPnlStatementView(loss, 'RUB')
    const summary = view?.summary.find((item) => item.key === 'netProfit')

    expect(summary?.valueNegative).toBe(true)
    expect(summary?.captionTone).toBe('negative')
    expect(view?.rows[1].isNegative).toBe(true)
  })

  it('reports the cost coverage and overdue documents of the data line', () => {
    const complete = buildPnlStatementView(
      makeOverview({ totals: { overdueLines: 0 } as PnlOverviewResponse['totals'] }),
      'RUB',
    )
    expect(complete?.dataLine).toEqual([
      { key: 'coverage', ok: true, text: 'Себестоимость известна для 100% выручки' },
      { key: 'overdue', ok: true, text: 'Просроченных документов нет' },
    ])

    const partialOverview = makeOverview({
      margin: {
        ...makeOverview().margin,
        coveragePercent: 87.4,
        isComplete: false,
      },
      totals: { overdueLines: 3 } as PnlOverviewResponse['totals'],
    })
    const partial = buildPnlStatementView(partialOverview, 'RUB')
    expect(partial?.dataLine).toEqual([
      { key: 'coverage', ok: false, text: 'Себестоимость известна для 87,4% выручки' },
      { key: 'overdue', ok: false, text: 'Просрочено документов: 3' },
    ])
  })

  it('omits comparison captions when there is no previous period', () => {
    const overview = makeOverview({
      statement: {
        rows: [
          row({ key: 'revenue', kind: 'Group', amount: 1000, shareOfRevenue: 100 }),
          row({ key: 'margin', kind: 'Total', amount: 400, shareOfRevenue: 40 }),
          row({ key: 'operatingProfit', kind: 'Total', amount: 300, shareOfRevenue: 30 }),
          row({ key: 'netProfit', kind: 'Result', amount: 200, shareOfRevenue: 20 }),
        ],
      },
    })
    const view = buildPnlStatementView(overview, 'RUB')

    expect(view?.summary[0].captionText).toBeNull()
    expect(view?.summary[2].captionText).toBe('30,0% выручки')
    expect(view?.summary[3].captionTone).toBe('neutral')
  })

  it('marks the summary and the key rows incomplete when the period misses a report', () => {
    const overview = makeOverview({
      coverage: {
        from: '2026-08-01',
        to: '2026-08-31',
        periodDays: 31,
        uncoveredDays: 3,
        isComplete: false,
        coveredThrough: '2026-08-28',
        channels: [{ channelId: 'wb', coveredThrough: '2026-08-28' }],
        days: [
          { date: '2026-08-29', channelIds: ['wb'] },
          { date: '2026-08-30', channelIds: ['wb'] },
          { date: '2026-08-31', channelIds: ['wb'] },
        ],
      },
    })
    const view = buildPnlStatementView(
      overview,
      'RUB',
      'Данные за период неполные: нет отчёта Wildberries за 29–31 августа',
    )

    expect(view?.incomplete).toBe(true)
    expect(view?.summary.every((item) => item.badge === 'неполно')).toBe(true)
    expect(
      view?.summary.every(
        (item) => item.badgeHint === 'Данные за период неполные: нет отчёта Wildberries за 29–31 августа',
      ),
    ).toBe(true)
    expect(view?.rows.find((item) => item.key === 'revenue')?.badge).toBe('неполно')
    expect(view?.rows.find((item) => item.key === 'revenue')?.badgeHint).toBe(
      'Данные за период неполные: нет отчёта Wildberries за 29–31 августа',
    )
    expect(view?.rows.find((item) => item.key === 'netProfit')?.badge).toBe('неполно')
    expect(view?.rows.find((item) => item.key === 'commission')?.badge).toBeNull()
    expect(view?.rows.find((item) => item.key === 'commission')?.badgeHint).toBeNull()
  })

  it('marks nothing incomplete when the period is fully covered', () => {
    const view = buildPnlStatementView(makeOverview(), 'RUB')

    expect(view?.incomplete).toBe(false)
    expect(view?.summary.every((item) => item.badge === null)).toBe(true)
    expect(view?.rows.every((item) => item.badge === null)).toBe(true)
  })
})
