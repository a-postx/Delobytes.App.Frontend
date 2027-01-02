import { describe, expect, it } from 'vitest'
import { buildPnlPeriodsView, formatPeriodCell } from '@/components/finance/pnl/pnlPeriodsModel'
import type { PnlPeriodsResponse } from '@/types/finance'

const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function makeResponse(overrides: Partial<PnlPeriodsResponse> = {}): PnlPeriodsResponse {
  return {
    from: '2026-05-01',
    to: '2026-06-30',
    currency: 'RUB',
    granularity: 'Month',
    periods: [
      {
        periodStart: '2026-05-01',
        periodEnd: '2026-05-31',
        includedFrom: '2026-05-15',
        includedTo: '2026-05-31',
        isPartial: true,
      },
      {
        periodStart: '2026-06-01',
        periodEnd: '2026-06-30',
        includedFrom: '2026-06-01',
        includedTo: '2026-06-30',
        isPartial: false,
      },
    ],
    rows: [
      {
        key: 'revenue',
        kind: 'Group',
        cells: [
          { amount: 1000, shareOfRevenue: 100 },
          { amount: 2000, shareOfRevenue: 100 },
        ],
        total: { amount: 3000, shareOfRevenue: 100 },
      },
      {
        key: 'opex',
        kind: 'Detail',
        cells: [
          { amount: -100, shareOfRevenue: -10 },
          { amount: -200, shareOfRevenue: -10 },
        ],
        total: { amount: -300, shareOfRevenue: -10 },
      },
    ],
    series: [
      {
        periodStart: '2026-05-01',
        periodEnd: '2026-05-31',
        isPartial: true,
        revenueAmount: 1000,
        netRevenueAmount: 900,
        margin: 400,
        expensesAmount: 100,
        operatingProfitAmount: 300,
        taxAmount: 60,
        netProfitAmount: 240,
      },
      {
        periodStart: '2026-06-01',
        periodEnd: '2026-06-30',
        isPartial: false,
        revenueAmount: 2000,
        netRevenueAmount: 1800,
        margin: 800,
        expensesAmount: 200,
        operatingProfitAmount: 600,
        taxAmount: 120,
        netProfitAmount: 480,
      },
    ],
    excludedByCurrency: 0,
    excludedCurrencies: [],
    ...overrides,
  }
}

describe('pnlPeriodsModel', () => {
  it('builds Russian row labels, period captions and display cells', () => {
    const view = buildPnlPeriodsView(makeResponse())

    expect(view).not.toBeNull()
    expect(view!.rows.map((row) => row.label)).toEqual(['Выручка', 'Расходы периода'])
    expect(view!.columns.map((column) => column.label)).toEqual(['май', 'июн'])
    expect(view!.columns[0].fullLabel).toContain('неполный')
    expect(view!.columns[0].includedFrom).toBe('2026-05-15')

    const opex = view!.rows[1]
    expect(formatPeriodCell(opex.cells[0], 'amount', 'RUB')).toContain('100')
    expect(formatPeriodCell(opex.cells[0], 'share', 'RUB')).toBe('−10,0%')
    expect(plain(formatPeriodCell(opex.cells[0], 'share', 'RUB'))).toBe('−10,0%')
    expect(opex.total.shareText).toBe('−10,0%')
  })

  it('uses week dates as captions and adds the year when the range spans years', () => {
    const response = makeResponse({
      granularity: 'Week',
      periods: [
        {
          periodStart: '2025-12-29',
          periodEnd: '2026-01-04',
          includedFrom: '2025-12-29',
          includedTo: '2026-01-04',
          isPartial: false,
        },
      ],
      rows: [],
      series: [],
    })

    const view = buildPnlPeriodsView(response)

    expect(view!.columns[0].label).toBe('29.12–04.01')
    expect(view!.chartPoints).toEqual([])
  })

  it('marks an all-null matrix as empty and uses the response currency', () => {
    const response = makeResponse({
      currency: 'USD',
      rows: [
        {
          key: 'revenue',
          kind: 'Group',
          cells: [{ amount: null, shareOfRevenue: null }],
          total: { amount: null, shareOfRevenue: null },
        },
      ],
    })

    const view = buildPnlPeriodsView(response, 'RUB')

    expect(view!.currency).toBe('USD')
    expect(view!.isEmpty).toBe(true)
  })
})
