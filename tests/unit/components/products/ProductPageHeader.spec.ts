import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ProductPageHeader from '@/components/products/ProductPageHeader.vue'
import type { GetProductResponse } from '@/types/products'

const PRODUCT = {
  id: 'p1',
  code: 'P-000031',
  name: 'Свечи восковые натуральные цветные набор',
  sku: 'свч-02',
  status: 'Active',
  createdAt: '2024-01-01',
  creationSource: 'manual',
  channelLinks: [
    {
      channelId: 'ch1',
      channelName: 'Ozon',
      channelCode: 'Ozon',
      externalProductId: '1418684813',
      isActive: true,
    },
  ],
} as unknown as GetProductResponse

const mountHeader = (product: GetProductResponse | null = PRODUCT) =>
  mount(ProductPageHeader, { props: { product } })

describe('ProductPageHeader', () => {
  it('название идёт отдельной строкой, метаданные — строкой ниже', () => {
    const wrapper = mountHeader()

    expect(wrapper.get('h1').text()).toBe(PRODUCT.name)
    expect(wrapper.get('h1').classes()).toContain('leading-tight')
    expect(wrapper.text()).toContain('Код')
    expect(wrapper.text()).toContain('P-000031')
    expect(wrapper.text()).toContain('SKU')
    expect(wrapper.text()).toContain('свч-02')
  })

  it('выравнивает плашку по центру двухстрочного блока, а не по его верху', () => {
    const wrapper = mountHeader()

    // При выравнивании по верху плашка начиналась выше заглавной буквы названия
    // и заканчивалась раньше строки с кодом.
    expect(wrapper.classes()).toContain('items-center')
    expect(wrapper.classes()).not.toContain('items-start')
  })

  it('показывает каналы продаж артикулами маркетплейсов', () => {
    const wrapper = mountHeader()

    expect(wrapper.text()).toContain('Каналы')
    expect(wrapper.text()).toContain('1418684813')
    expect(wrapper.text()).not.toContain('Каналов нет')
  })

  it('сообщает об отсутствии каналов, не оставляя пустую подпись', () => {
    const wrapper = mountHeader({ ...PRODUCT, channelLinks: [] })

    expect(wrapper.text()).toContain('Каналов нет')
    expect(wrapper.text()).not.toContain('Каналы:')
  })

  it('показывает заголовок-заглушку, пока товар не загружен', () => {
    const wrapper = mountHeader(null)

    expect(wrapper.get('h1').text()).toBe('Редактирование товара')
    expect(wrapper.text()).toContain('Каналов нет')
  })
})
