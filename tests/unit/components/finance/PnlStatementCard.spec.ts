import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PnlStatementCard from '@/components/finance/pnl/PnlStatementCard.vue'
import type { PnlStatementViewModel } from '@/components/finance/pnl/pnlStatementModel'

const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function makeModel(overrides: Partial<PnlStatementViewModel> = {}): PnlStatementViewModel {
  return {
    rows: [
      {
        key: 'revenue',
        kind: 'Group',
        parentKey: null,
        label: 'Выручка',
        note: null,
        amountText: '3 107 835 ₽',
        shareText: '100,0%',
        previousAmountText: '2 841 200 ₽',
        deltaText: '+266 635 ₽',
        deltaPercentText: '+9,4%',
        effect: 'Favourable',
        isNegative: false,
        hasChildren: true,
        badge: null,
        badgeHint: null,
      },
      {
        key: 'compensation',
        kind: 'Detail',
        parentKey: 'revenue',
        label: 'Компенсация скидок (СПП)',
        note: null,
        amountText: '+1 746 830 ₽',
        shareText: '56,2%',
        previousAmountText: '+1 598 400 ₽',
        deltaText: '+148 430 ₽',
        deltaPercentText: '+9,3%',
        effect: 'Favourable',
        isNegative: false,
        hasChildren: false,
        badge: null,
        badgeHint: null,
      },
      {
        key: 'netRevenue',
        kind: 'Total',
        parentKey: null,
        label: 'Чистая выручка',
        note: null,
        amountText: '2 416 064 ₽',
        shareText: '77,7%',
        previousAmountText: '2 198 800 ₽',
        deltaText: '+217 264 ₽',
        deltaPercentText: '+9,9%',
        effect: 'Favourable',
        isNegative: false,
        hasChildren: false,
        badge: null,
        badgeHint: null,
      },
      {
        key: 'netProfit',
        kind: 'Result',
        parentKey: null,
        label: 'Чистая прибыль',
        note: null,
        amountText: '272 844 ₽',
        shareText: '8,8%',
        previousAmountText: '227 628 ₽',
        deltaText: '+45 216 ₽',
        deltaPercentText: '+19,9%',
        effect: 'Favourable',
        isNegative: false,
        hasChildren: false,
        badge: null,
        badgeHint: null,
      },
    ],
    summary: [
      {
        key: 'revenue',
        label: 'Выручка',
        valueText: '3 107 835 ₽',
        captionText: '+9,4% к пред. периоду',
        captionTone: 'neutral',
        valueNegative: false,
        badge: null,
        badgeHint: null,
      },
      {
        key: 'netProfit',
        label: 'Чистая прибыль',
        valueText: '272 844 ₽',
        captionText: '8,8% выручки · +19,9%',
        captionTone: 'positive',
        valueNegative: false,
        badge: null,
        badgeHint: null,
      },
    ],
    dataLine: [
      { key: 'coverage', ok: true, text: 'Себестоимость известна для 100% выручки' },
      { key: 'overdue', ok: true, text: 'Просроченных документов нет' },
    ],
    incomplete: false,
    ...overrides,
  }
}

const defaultProps = {
  model: makeModel(),
  periodLabel: '1–31 окт 2026',
  previousLabel: '1–30 сен 2026',
  loading: false,
  error: null,
}

function mountCard(props: Partial<typeof defaultProps> = {}) {
  return mount(PnlStatementCard, {
    props: { ...defaultProps, ...props },
  })
}

describe('PnlStatementCard', () => {
  it('renders the summary, the rows and the data line', () => {
    const wrapper = mountCard()

    expect(wrapper.findAll('[data-slot="pnl-statement-summary-cell"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-slot="pnl-statement-row"]')).toHaveLength(4)
    expect(plain(wrapper.text())).toContain('3 107 835 ₽')
    expect(wrapper.text()).toContain('Себестоимость известна для 100% выручки')
    expect(wrapper.text()).not.toContain('Изменение — по значению строки')
    expect(wrapper.find('[data-slot="pnl-statement-coverage"]').classes()).toContain('text-success')
  })

  it('keeps the KPI cards separate from the statement table', () => {
    const wrapper = mountCard()
    const summary = wrapper.find('[data-slot="pnl-statement-summary"]')
    const cells = summary.findAll('[data-slot="pnl-statement-summary-cell"]')
    const tableCard = wrapper.find('[data-slot="pnl-statement-table-card"]')

    expect(cells).toHaveLength(2)
    expect(cells.every((cell) => cell.classes().includes('rounded-xl'))).toBe(true)
    expect(summary.classes()).toContain('gap-3')
    expect(summary.find('[data-slot="pnl-statement-table"]').exists()).toBe(false)
    expect(tableCard.find('[data-slot="pnl-statement-table"]').exists()).toBe(true)
    expect(tableCard.find('[data-slot="pnl-statement-summary"]').exists()).toBe(false)
    expect(tableCard.find('[data-slot="pnl-statement-data-line"]').exists()).toBe(true)
  })

  it('colours the change by its effect on profit', () => {
    const base = makeModel()
    const wrapper = mountCard({
      model: makeModel({
        rows: [
          ...base.rows,
          {
            key: 'commission',
            kind: 'Detail',
            parentKey: 'revenue',
            label: 'Комиссия маркетплейса',
            note: null,
            amountText: '−320 ₽',
            shareText: '−20,0%',
            previousAmountText: '−180 ₽',
            deltaText: '+140 ₽',
            deltaPercentText: '+77,8%',
            effect: 'Unfavourable',
            isNegative: false,
            hasChildren: false,
            badge: null,
            badgeHint: null,
          },
        ],
      }),
    })
    const deltas = wrapper.findAll('[data-slot="pnl-statement-delta"]')

    expect(
      deltas.some(
        (cell) => cell.text().includes('+266 635 ₽') && cell.classes().includes('text-success'),
      ),
    ).toBe(true)
    expect(
      deltas.some(
        (cell) => cell.text().includes('+140 ₽') && cell.classes().includes('text-destructive'),
      ),
    ).toBe(true)
  })

  it('collapses and expands the detail rows of a group', async () => {
    const wrapper = mountCard()
    const toggle = wrapper.find('[data-slot="pnl-statement-toggle"]')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('[data-slot="pnl-statement-row"]')).toHaveLength(4)

    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.findAll('[data-slot="pnl-statement-row"]')).toHaveLength(3)
    expect(wrapper.text()).not.toContain('Компенсация скидок (СПП)')
  })

  it('highlights a positive result as success and a negative one as loss', () => {
    const positive = mountCard()
    const positiveRow = positive.find('[data-slot="pnl-statement-row"][data-kind="result"]')
    expect(positiveRow.classes()).toContain('bg-badge-success')

    const negative = mountCard({
      model: makeModel({
        rows: makeModel().rows.map((row) =>
          row.key === 'netProfit'
            ? { ...row, amountText: '−12 000 ₽', isNegative: true }
            : row,
        ),
      }),
    })
    const negativeRow = negative.find('[data-slot="pnl-statement-row"][data-kind="result"]')
    expect(negativeRow.classes()).toContain('bg-badge-destructive')
    expect(negativeRow.classes()).not.toContain('bg-badge-success')
  })

  it('shows the loading skeleton instead of the statement', () => {
    const wrapper = mountCard({ model: null, loading: true })

    expect(wrapper.find('[data-slot="pnl-statement-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-slot="pnl-statement-table"]').exists()).toBe(false)
  })

  it('shows the error with a retry action', async () => {
    const wrapper = mountCard({ model: null, error: 'Сервер недоступен' })

    expect(wrapper.text()).toContain('Не удалось загрузить отчёт')
    expect(wrapper.text()).toContain('Сервер недоступен')

    const button = wrapper.find('button')
    await button.trigger('click')

    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
