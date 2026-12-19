import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

vi.mock('@/composables/useTenantMoney', () => ({
  useTenantMoney: () => ({
    formatMoney: (value: number): string => `${value.toFixed(2)} ₽`,
  }),
}))

import CostBasisSwitch from '@/components/products/CostBasisSwitch.vue'
import DirectCostSummary from '@/components/products/DirectCostSummary.vue'

const basisButtons = (wrapper: VueWrapper) => wrapper.findAll('[role="group"] button')

const basisButton = (wrapper: VueWrapper, label: string) =>
  basisButtons(wrapper).find(button => button.text().includes(label))

describe('CostBasisSwitch', () => {
  it('показывает одну цифру первой и отмечает выбранный источник', () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'DirectCost' } })
    const buttons = basisButtons(wrapper)

    // Умолчание для товара без себестоимости — одна цифра, поэтому вариант идёт первым.
    expect(buttons).toHaveLength(2)
    expect(buttons[0].text()).toContain('Одной цифрой')
    expect(buttons[1].text()).toContain('По составу')
    expect(buttons[0].attributes('aria-pressed')).toBe('true')
    expect(buttons[1].attributes('aria-pressed')).toBe('false')
  })

  it('сообщает о выборе другого источника', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components' } })

    await basisButton(wrapper, 'Одной цифрой')?.trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([['DirectCost']])
  })

  it('не сообщает о повторном выборе текущего источника', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components' } })

    await basisButton(wrapper, 'По составу')?.trigger('click')

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('блокирует выбор без прав на запись', async () => {
    const wrapper = mount(CostBasisSwitch, { props: { modelValue: 'Components', disabled: true } })
    const buttons = basisButtons(wrapper)

    expect(buttons[0].attributes('disabled')).toBeDefined()

    await basisButton(wrapper, 'Одной цифрой')?.trigger('click')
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
    expect(wrapper.text()).toContain('Действует с 14.05.2026')
    expect(wrapper.text()).toContain('Предыдущее значение')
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
    const input = wrapper.find('input')

    expect(wrapper.text()).toContain('черновик')
    expect(input.attributes('disabled')).toBeDefined()
    expect(input.attributes('readonly')).toBeUndefined()
  })

  it('не показывает разницу, если прошлой версии нет', () => {
    const wrapper = mount(DirectCostSummary, {
      props: { ...baseProps, previousAmount: null, previousFrom: null },
    })

    expect(wrapper.text()).toContain('прошлой версии нет')
  })

  it('показывает переданную подпись вместо «с сегодняшнего дня», когда версии нет', () => {
    const wrapper = mount(DirectCostSummary, {
      props: {
        ...baseProps,
        versionFrom: null,
        previousAmount: null,
        previousFrom: null,
        emptyVersionNote: 'На 08.12.2026 себестоимость не задана',
        readOnly: true,
      },
    })

    expect(wrapper.text()).toContain('На 08.12.2026 себестоимость не задана')
    expect(wrapper.text()).not.toContain('Будет действовать с сегодняшнего дня')
  })
})
