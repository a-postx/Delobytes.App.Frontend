import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SearchInput from '@/components/ui/search-input/SearchInput.vue'

const mountInput = (value: string) => {
  const wrapper = mount(SearchInput, {
    props: {
      modelValue: value,
      'onUpdate:modelValue': (next: string) => void wrapper.setProps({ modelValue: next }),
      placeholder: 'Название или SKU',
    },
  })
  return wrapper
}

describe('SearchInput', () => {
  it('не показывает крестик при пустом значении', () => {
    const wrapper = mountInput('')

    expect(wrapper.find('button[aria-label="Очистить поиск"]').exists()).toBe(false)
  })

  it('показывает крестик и очищает значение по нажатию', async () => {
    const wrapper = mountInput('SKU-1')

    const clear = wrapper.find('button[aria-label="Очистить поиск"]')
    expect(clear.exists()).toBe(true)

    await clear.trigger('click')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    expect(wrapper.find('button[aria-label="Очистить поиск"]').exists()).toBe(false)
  })
})
