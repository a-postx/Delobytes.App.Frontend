import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PnlPeriodsChart from '@/components/finance/pnl/PnlPeriodsChart.vue'
import type { PnlPeriodsChartPoint } from '@/components/finance/pnl/pnlPeriodsModel'

const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ')

function point(overrides: Partial<PnlPeriodsChartPoint> = {}): PnlPeriodsChartPoint {
  return {
    label: 'янв',
    fullLabel: '1 – 31 янв 2026',
    isPartial: false,
    revenue: 1000,
    netProfit: 200,
    ...overrides,
  }
}

function mountChart(points: PnlPeriodsChartPoint[]) {
  return mount(PnlPeriodsChart, {
    props: {
      points,
      currency: 'RUB',
    },
  })
}

describe('PnlPeriodsChart', () => {
  it('рисует линии и точки обеих метрик и подписывает точки полным периодом', () => {
    const wrapper = mountChart([
      point(),
      point({ label: 'фев', fullLabel: '1 – 28 фев 2026', revenue: 2000, netProfit: 400 }),
    ])

    const panels = wrapper.findAll('[data-slot="pnl-periods-chart-panel"]')
    expect(panels).toHaveLength(2)
    expect(wrapper.findAll('circle')).toHaveLength(4)

    const titles = wrapper.findAll('circle title').map((node) => plain(node.text()))
    expect(titles).toContain('1 – 31 янв 2026 · Выручка: 1 000 ₽')
    expect(titles).toContain('1 – 28 фев 2026 · Чистая прибыль: 400 ₽')

    const revenueLines = wrapper.findAll('line[stroke="hsl(var(--success))"]')
    expect(revenueLines).toHaveLength(1)
    expect(revenueLines[0].attributes('stroke-dasharray')).toBeUndefined()
  })

  it('делает пунктирными отрезки рядом с неполным периодом', () => {
    const wrapper = mountChart([
      point(),
      point({ label: 'фев', fullLabel: '1 – 28 фев 2026', isPartial: true }),
    ])

    const revenueLines = wrapper.findAll('line[stroke="hsl(var(--success))"]')
    expect(revenueLines).toHaveLength(1)
    expect(revenueLines[0].attributes('stroke-dasharray')).toBe('4 4')

    const firstMarker = wrapper.findAll('circle[fill="none"]')
    expect(firstMarker).toHaveLength(2)
  })

  it('разрывает линию на пропущенном значении метрики', () => {
    const wrapper = mountChart([
      point({ netProfit: 100 }),
      point({ label: 'фев', fullLabel: '1 – 28 фев 2026', netProfit: null }),
      point({ label: 'мар', fullLabel: '1 – 31 мар 2026', netProfit: 300 }),
    ])

    expect(wrapper.findAll('line[stroke="hsl(var(--primary))"]')).toHaveLength(0)
    expect(wrapper.findAll('line[stroke="hsl(var(--success))"]')).toHaveLength(2)
    expect(wrapper.findAll('circle')).toHaveLength(5)
  })

  it('выравнивает крайние подписи оси по краям шкалы, а средние — по центру', () => {
    const wrapper = mountChart([
      point({ label: 'янв' }),
      point({ label: 'фев' }),
      point({ label: 'мар' }),
    ])

    const ticks = wrapper.findAll('[data-slot="pnl-periods-chart-tick"]')
    expect(ticks).toHaveLength(3)
    expect(ticks[0].attributes('style')).toContain('translateX(0)')
    expect(ticks[1].attributes('style')).toContain('translateX(-50%)')
    expect(ticks[2].attributes('style')).toContain('translateX(-100%)')
  })

  it('центрирует единственную подпись оси', () => {
    const wrapper = mountChart([point()])

    const ticks = wrapper.findAll('[data-slot="pnl-periods-chart-tick"]')
    expect(ticks).toHaveLength(1)
    expect(ticks[0].attributes('style')).toContain('translateX(-50%)')
  })

  it('показывает сообщение об отсутствии данных, когда обе метрики пусты', () => {
    const wrapper = mountChart([
      point({ revenue: null, netProfit: null }),
      point({ label: 'фев', fullLabel: '1 – 28 фев 2026', revenue: null, netProfit: null }),
    ])

    expect(wrapper.text()).toContain('Нет данных для графика')
    expect(wrapper.find('svg').exists()).toBe(false)
  })
})
