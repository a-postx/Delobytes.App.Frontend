import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { ProductDirectCostVersionDto } from '@/types/bom'

vi.mock('@/composables/useTenantMoney', () => ({
  useTenantMoney: () => ({
    formatMoney: (value: number): string => `${value.toFixed(2)} ₽`,
  }),
}))

import CostBasisSwitch from '@/components/products/CostBasisSwitch.vue'
import DirectCostSummary from '@/components/products/DirectCostSummary.vue'
import ProductCostVersionsChart from '@/components/products/ProductCostVersionsChart.vue'

const version = (id: string, amount: number, validFrom: string, validTo: string | null = null): ProductDirectCostVersionDto => ({
  id,
  amountPerUnit: amount,
  validFrom,
  validTo,
  createdAt: `${validFrom}T00:00:00Z`,
})

const basisButtons = (wrapper: VueWrapper) => wrapper.findAll('[role="group"] button')

describe('CostBasisSwitch', () => {
  it('показывает оба источника и отмечает выбранный', () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'DirectCost' } })
    const buttons = basisButtons(wrapper)

    expect(buttons).toHaveLength(2)
    expect(buttons[0].text()).toContain('По составу')
    expect(buttons[1].text()).toContain('Одной цифрой')
    expect(buttons[1].attributes('aria-pressed')).toBe('true')
    expect(buttons[0].attributes('aria-pressed')).toBe('false')
  })

  it('сообщает о выборе другого источника', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components' } })

    await basisButtons(wrapper)[1].trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([['DirectCost']])
  })

  it('не сообщает о повторном выборе текущего источника', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components' } })

    await basisButtons(wrapper)[0].trigger('click')

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('блокирует выбор без прав на запись', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components', disabled: true } })
    const buttons = basisButtons(wrapper)

    expect(buttons[0].attributes('disabled')).toBeDefined()

    await buttons[1].trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})

describe('DirectCostSummary', () => {
  const baseProps = {
    modelValue: '232,00',
    readOnly: false,
    invalid: false,
    invalidMessage: '',
    versionFrom: '2026-05-14',
    previousAmount: 226,
    previousFrom: '2026-04-01',
    isDraft: false,
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('показывает введённую сумму и дату начала версии', () => {
    const wrapper = mount(DirectCostSummary, { props: baseProps })

    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('232,00')
    expect(wrapper.text()).toContain('действует с 14.05.2026')
    expect(wrapper.text()).toContain('Было до сегодня')
    expect(wrapper.text()).toContain('226.00 ₽')
  })

  it('передаёт каждое изменение суммы наверх', async () => {
    const wrapper = mount(DirectCostSummary, { props: baseProps })

    await wrapper.find('input').setValue('245,50')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['245,50'])
  })

  it('показывает разницу с прошлой версией в деньгах и процентах', () => {
    const wrapper = mount(DirectCostSummary, { props: baseProps })

    expect(wrapper.text()).toContain('+6.00 ₽')
    expect(wrapper.text()).toContain('+2.7%')
  })

  it('просит ввести сумму вместо пустого значения', () => {
    const wrapper = mount(DirectCostSummary, {
      props: { ...baseProps, modelValue: '', invalid: true, invalidMessage: 'Введите сумму' },
    })

    const alert = wrapper.find('[role="alert"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toBe('Введите сумму')
  })

  it('помечает незаписанную сумму как черновик и блокирует ввод при чтении', () => {
    const wrapper = mount(DirectCostSummary, { props: { ...baseProps, isDraft: true, readOnly: true } })

    expect(wrapper.text()).toContain('черновик')
    expect(wrapper.find('input').attributes('readonly')).toBeDefined()
  })

  it('не показывает разницу, если прошлой версии нет', () => {
    const wrapper = mount(DirectCostSummary, {
      props: { ...baseProps, previousAmount: null, previousFrom: null },
    })

    expect(wrapper.text()).toContain('прошлой версии нет')
  })
})

describe('ProductCostVersionsChart', () => {
  const today = '2026-05-14'

  it('рисует ступень на каждую версию', () => {
    const wrapper = mount(ProductCostVersionsChart, {
      props: {
        versions: [
          version('v1', 198.4, '2026-02-01', '2026-04-01'),
          version('v2', 226, '2026-04-01', today),
          version('v3', 232, today, null),
        ],
        today,
      },
    })

    const paths = wrapper.findAll('path')
    expect(paths.length).toBe(2)
    expect(paths[1].attributes('d')).toContain('L')

    // По точке на версию, без черновой.
    expect(wrapper.findAll('.rounded-full.border-2')).toHaveLength(3)
  })

  it('добавляет пунктирную ступень для несохранённой суммы', () => {
    const wrapper = mount(ProductCostVersionsChart, {
      props: {
        versions: [version('v2', 226, '2026-04-01', today)],
        today,
        pendingAmount: 245.5,
      },
    })

    const paths = wrapper.findAll('path')
    expect(paths).toHaveLength(3)
    const pendingPath = paths[2]
    expect(pendingPath.attributes('d')).toContain('L')
    expect(pendingPath.attributes('stroke-dasharray')).toBe('4 4')
  })

  it('показывает пустое состояние без версий', () => {
    const wrapper = mount(ProductCostVersionsChart, { props: { versions: [], today } })

    expect(wrapper.text()).toContain('Версий единой цифры пока нет')
    expect(wrapper.find('svg.overflow-visible').exists()).toBe(false)
  })
})
