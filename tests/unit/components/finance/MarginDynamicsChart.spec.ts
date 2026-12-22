import { beforeAll, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import MarginDynamicsChart from '@/components/finance/margin/MarginDynamicsChart.vue'
import type { MarginChartPoint } from '@/components/finance/margin/marginDashboardModel'

function makePoint(overrides: Partial<MarginChartPoint> = {}): MarginChartPoint {
  return {
    idx: 0,
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    shortLabel: 'ноя',
    fullLabel: 'Ноябрь 2026',
    partialNote: 'Месяц не завершён',
    isPartial: false,
    margin: 750000,
    marginValue: 750000,
    marginFormatted: '750 000 ₽',
    marginNegative: false,
    contributionPercentText: '25,6%',
    coverage: 100,
    coverageText: '100%',
    coverageWarning: false,
    channels: [],
    ...overrides,
  }
}

beforeAll(() => {
  // Unovis measures SVG text via getBBox, which happy-dom does not implement.
  const svgPrototype = SVGElement.prototype as SVGElement & {
    getBBox?: () => { x: number; y: number; width: number; height: number }
  }

  if (typeof svgPrototype.getBBox !== 'function') {
    svgPrototype.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 })
  }
})

describe('MarginDynamicsChart', () => {
  it('renders the Unovis bars, axes and legend', async () => {
    const points: MarginChartPoint[] = [
      makePoint({ idx: 0 }),
      makePoint({
        idx: 1,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
        shortLabel: 'дек',
        fullLabel: 'Декабрь 2026',
        isPartial: true,
        margin: -45000,
        marginValue: -45000,
        marginFormatted: '−45 000 ₽',
        marginNegative: true,
        coverage: 92,
        coverageText: '92%',
        coverageWarning: true,
      }),
    ]

    const wrapper = mount(MarginDynamicsChart, {
      props: {
        points,
        step: 'Month',
        accessibleSteps: { Day: true, Week: true, Month: true },
        summaryLabel: 'График маржи до налогов по месяцам',
      },
    })

    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 80))
    await flushPromises()

    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.findAll('path').length).toBeGreaterThan(0)
    expect(wrapper.findAll('text').map((node) => node.text())).toContain('ноя')
    expect(wrapper.text()).toContain('неполное покрытие')
    expect(wrapper.find('table').exists()).toBe(true)
  })
})
