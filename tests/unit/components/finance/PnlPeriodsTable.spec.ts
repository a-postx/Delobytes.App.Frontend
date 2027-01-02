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
})
