import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import SparklineChart from '@/components/finance/margin/SparklineChart.vue'

describe('SparklineChart', () => {
  it('draws the line with Unovis over the provided values', async () => {
    const wrapper = mount(SparklineChart, {
      props: {
        values: [10, 12, 9, 15],
        color: 'hsl(var(--success))',
        ariaLabel: 'Динамика маржи: Wildberries',
      },
    })

    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 50))
    await flushPromises()

    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.find('path').exists()).toBe(true)
    expect(wrapper.attributes('role')).toBe('img')
    expect(wrapper.attributes('aria-label')).toBe('Динамика маржи: Wildberries')
  })
})
