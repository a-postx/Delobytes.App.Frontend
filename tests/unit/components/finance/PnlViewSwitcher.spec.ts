import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import PnlViewSwitcher from '@/components/finance/pnl/PnlViewSwitcher.vue'

async function mountSwitcher(active: 'statement' | 'periods', url = '/finance/pnl?period=lastMonth&channel=ch-1') {
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/finance/pnl', name: 'finance-pnl', component: stub },
      { path: '/finance/pnl/periods', name: 'finance-pnl-periods', component: stub },
    ],
  })

  await router.push(url)
  await router.isReady()

  return mount(PnlViewSwitcher, {
    props: { active },
    global: { plugins: [router] },
  })
}

describe('PnlViewSwitcher', () => {
  it('marks the active view and preserves the period and channel in both links', async () => {
    const wrapper = await mountSwitcher('statement')

    const statement = wrapper.find('[data-slot="pnl-view-tab-statement"]')
    const periods = wrapper.find('[data-slot="pnl-view-tab-periods"]')

    expect(statement.attributes('aria-current')).toBe('page')
    expect(periods.attributes('aria-current')).toBeUndefined()
    expect(statement.attributes('href')).toBe('/finance/pnl?period=lastMonth&channel=ch-1')
    expect(periods.attributes('href')).toBe('/finance/pnl/periods?period=lastMonth&channel=ch-1')
  })

  it('marks the periods view active on the second page', async () => {
    const wrapper = await mountSwitcher(
      'periods',
      '/finance/pnl/periods?period=custom&from=2026-01-01&to=2026-01-31&granularity=week',
    )

    const statement = wrapper.find('[data-slot="pnl-view-tab-statement"]')
    const periods = wrapper.find('[data-slot="pnl-view-tab-periods"]')

    expect(statement.attributes('aria-current')).toBeUndefined()
    expect(periods.attributes('aria-current')).toBe('page')
    expect(statement.attributes('href')).toContain('/finance/pnl?')
    expect(periods.attributes('href')).toContain('granularity=week')
  })

  it('переносит на вкладку только её параметры', async () => {
    const wrapper = await mountSwitcher(
      'statement',
      '/finance/pnl?period=lastMonth&compare=year&granularity=week&display=share',
    )

    const statementHref = wrapper.find('[data-slot="pnl-view-tab-statement"]').attributes('href')
    const periodsHref = wrapper.find('[data-slot="pnl-view-tab-periods"]').attributes('href')

    expect(statementHref).toContain('compare=year')
    expect(statementHref).not.toContain('granularity')
    expect(statementHref).not.toContain('display')
    expect(periodsHref).toContain('granularity=week')
    expect(periodsHref).toContain('display=share')
    expect(periodsHref).not.toContain('compare')
  })
})
