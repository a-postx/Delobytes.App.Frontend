import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { RouterLinkStub } from '@vue/test-utils'
import PnlPeriodsTable from '@/components/finance/pnl/PnlPeriodsTable.vue'
import { buildPnlPeriodsView } from '@/components/finance/pnl/pnlPeriodsModel'
import type { PnlPeriodsResponse } from '@/types/finance'

const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function response(): PnlPeriodsResponse {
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
    series: [],
    excludedByCurrency: 0,
    excludedCurrencies: [],
  }
}

describe('PnlPeriodsTable', () => {
  it('links each period column to the statement over the clipped dates with the channel', () => {
    const view = buildPnlPeriodsView(response())!
    const wrapper = mount(PnlPeriodsTable, {
      props: {
        columns: view.columns,
        rows: view.rows,
        display: 'amount',
        currency: 'RUB',
        channelId: 'channel-1',
        label: 'ОПиУ по периодам',
      },
      global: {
        stubs: { RouterLink: RouterLinkStub },
      },
    })

    const links = wrapper.findAllComponents(RouterLinkStub)
    expect(links).toHaveLength(2)
    expect(links[0].props('to')).toEqual({
      name: 'finance-pnl',
      query: {
        period: 'custom',
        from: '2026-05-15',
        to: '2026-05-31',
        channel: 'channel-1',
      },
    })
    expect(links[1].props('to')).toEqual({
      name: 'finance-pnl',
      query: {
        period: 'custom',
        from: '2026-06-01',
        to: '2026-06-30',
        channel: 'channel-1',
      },
    })
    expect(wrapper.find('[data-slot="pnl-periods-partial-note"]').exists()).toBe(true)
  })

  it('shows shares of revenue when the switch selects % and formats totals', () => {
    const view = buildPnlPeriodsView(response())!
    const wrapper = mount(PnlPeriodsTable, {
      props: {
        columns: view.columns,
        rows: view.rows,
        display: 'share',
        currency: 'RUB',
        channelId: null,
        label: 'ОПиУ по периодам',
      },
      global: {
        stubs: { RouterLink: RouterLinkStub },
      },
    })

    const rows = wrapper.findAll('[data-slot="pnl-periods-row"]')
    expect(rows).toHaveLength(2)
    expect(plain(rows[1].text())).toContain('−10,0%')
    expect(plain(rows[1].find('[data-slot="pnl-periods-total-cell"]').text())).toBe('−10,0%')
  })

  it('colours each net profit cell by its own value and keeps the label neutral', () => {
    const row = (month: number) => ({
      periodStart: `2026-${String(month).padStart(2, '0')}-01`,
      periodEnd: `2026-${String(month).padStart(2, '0')}-28`,
      includedFrom: `2026-${String(month).padStart(2, '0')}-01`,
      includedTo: `2026-${String(month).padStart(2, '0')}-28`,
      isPartial: false,
    })
    const view = buildPnlPeriodsView({
      from: '2026-01-01',
      to: '2026-04-30',
      currency: 'RUB',
      granularity: 'Month',
      periods: [row(1), row(2), row(3), row(4)],
      rows: [
        {
          key: 'netProfit',
          kind: 'Result',
          cells: [
            { amount: -100, shareOfRevenue: -10 },
            { amount: 200, shareOfRevenue: 10 },
            { amount: 0, shareOfRevenue: 0 },
            { amount: null, shareOfRevenue: null },
          ],
          total: { amount: -50, shareOfRevenue: -5 },
        },
      ],
      series: [],
      excludedByCurrency: 0,
      excludedCurrencies: [],
    })!
    const wrapper = mount(PnlPeriodsTable, {
      props: {
        columns: view.columns,
        rows: view.rows,
        display: 'amount',
        currency: 'RUB',
        channelId: null,
        label: 'ОПиУ по периодам',
      },
      global: {
        stubs: { RouterLink: RouterLinkStub },
      },
    })

    const renderedRow = wrapper.find('[data-slot="pnl-periods-row"]')
    const cells = renderedRow.findAll('td')

    expect(renderedRow.classes()).not.toContain('bg-badge-destructive')
    expect(renderedRow.classes()).not.toContain('bg-badge-success')
    expect(cells[0].classes()).toContain('bg-card')
    expect(cells[1].classes()).toContain('bg-badge-destructive')
    expect(cells[2].classes()).toContain('bg-badge-success')
    expect(cells[3].classes()).not.toContain('bg-badge-destructive')
    expect(cells[3].classes()).not.toContain('bg-badge-success')
    expect(cells[4].classes()).not.toContain('bg-badge-destructive')
    expect(cells[4].classes()).not.toContain('bg-badge-success')

    const totalCell = renderedRow.find('[data-slot="pnl-periods-total-cell"]')
    expect(totalCell.classes()).toContain('bg-badge-destructive')
  })
})
