import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { CalendarDate } from '@internationalized/date'
import PnlComparisonSelect from '@/components/finance/pnl/PnlComparisonSelect.vue'
import type { PnlComparisonMode } from '@/composables/usePnlComparisonFilter'

const SelectStub = defineComponent({
  props: { modelValue: { type: String, default: '' } },
  emits: ['update:modelValue'],
  template: '<div data-stub="select"><slot /></div>',
})
const SelectTriggerStub = defineComponent({
  template: '<button type="button" data-stub="select-trigger"><slot /></button>',
})
const SelectContentStub = defineComponent({
  template: '<div data-stub="select-content"><slot /></div>',
})
const SelectItemStub = defineComponent({
  props: { value: { type: String, required: true } },
  template: '<div data-stub="select-item" :data-value="value"><slot /></div>',
})
const CalendarStub = defineComponent({
  props: {
    modelValue: { type: Object, required: true },
    timeZone: { type: String, default: '' },
    showPresets: { type: Boolean, default: true },
    triggerLabel: { type: String, default: '' },
  },
  emits: ['update:modelValue'],
  template: '<div data-stub="calendar" />',
})

function mountSelect(mode: PnlComparisonMode = 'prev') {
  return mount(PnlComparisonSelect, {
    props: {
      mode,
      range: { from: '2026-09-01', to: '2026-09-30' },
      rangeLabel: 'сентябрь 2026',
      previousLabel: 'сентябрь 2026',
      yearLabel: 'сентябрь 2025',
      timeZone: 'Europe/Samara',
    },
    global: {
      stubs: {
        Select: SelectStub,
        SelectTrigger: SelectTriggerStub,
        SelectContent: SelectContentStub,
        SelectItem: SelectItemStub,
        OrdersCalendarPicker: CalendarStub,
      },
    },
  })
}

describe('PnlComparisonSelect', () => {
  it('shows the active comparison in the trigger and the three modes in the menu', () => {
    const wrapper = mountSelect()
    const text: string = wrapper.text()

    expect(wrapper.find('[data-stub="select-trigger"]').text()).toContain(
      'Сравнение: сентябрь 2026',
    )
    expect(text).toContain('Предыдущий')
    expect(text).toContain('Год назад')
    expect(text).toContain('Свои даты')
    expect(text).toContain('выбрать диапазон')
    expect(wrapper.findAll('[data-stub="select-item"]').map((item) => item.attributes('data-value')))
      .toEqual(['prev', 'year', 'custom'])
  })

  it('emits the chosen comparison mode and ignores an unknown value', async () => {
    const wrapper = mountSelect()
    const select = wrapper.findComponent(SelectStub)

    select.vm.$emit('update:modelValue', 'year')
    select.vm.$emit('update:modelValue', 'quarter')
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:mode')).toEqual([['year']])
  })

  it('shows the range picker only in the custom mode and emits ISO dates of a new range', async () => {
    const defaultWrapper = mountSelect()
    expect(defaultWrapper.findComponent(CalendarStub).exists()).toBe(false)

    const customWrapper = mountSelect('custom')
    const calendar = customWrapper.findComponent(CalendarStub)

    expect(calendar.exists()).toBe(true)
    expect(calendar.props('showPresets')).toBe(false)
    expect(calendar.props('triggerLabel')).toBe('сентябрь 2026')
    expect(calendar.props('timeZone')).toBe('Europe/Samara')
    expect(calendar.props('modelValue')).toEqual({
      from: new CalendarDate(2026, 9, 1),
      to: new CalendarDate(2026, 9, 30),
    })

    calendar.vm.$emit('update:modelValue', {
      from: new CalendarDate(2025, 3, 10),
      to: new CalendarDate(2025, 3, 20),
    })
    await customWrapper.vm.$nextTick()

    expect(customWrapper.emitted('update:range')).toEqual([
      [{ from: '2025-03-10', to: '2025-03-20' }],
    ])
  })
})
