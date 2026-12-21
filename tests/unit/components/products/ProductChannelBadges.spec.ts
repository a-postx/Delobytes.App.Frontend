import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProductChannelBadges from '@/components/products/ProductChannelBadges.vue'
import { ChannelProductStatus } from '@/types/products'
import type { ProductChannelLink } from '@/types/products'

const links: ProductChannelLink[] = [
  {
    channelId: 'channel-wb',
    channelName: 'Wildberries',
    channelCode: 'wildberries',
    externalProductId: '123456789',
    externalSku: 'WB-SKU',
    isActive: true,
  },
  {
    channelId: 'channel-ozon',
    channelName: 'Ozon',
    channelCode: 'ozon',
    externalProductId: '987654321',
    externalSku: null,
    isActive: false,
  },
]

describe('ProductChannelBadges', () => {
  it('renders one badge for each linked channel', () => {
    const wrapper = mount(ProductChannelBadges, { props: { links } })

    expect(wrapper.text()).toContain('123456789')
    expect(wrapper.text()).toContain('987654321')
  })

  it('does not write the sales channel name into the badge', () => {
    const wrapper = mount(ProductChannelBadges, { props: { links } })

    expect(wrapper.text()).not.toContain('ВБ')
    expect(wrapper.text()).not.toContain('ОЗ')
    expect(wrapper.text()).not.toContain('Wildberries')
    expect(wrapper.text()).not.toContain('Ozon')
  })

  it('marks inactive links as muted', () => {
    const wrapper = mount(ProductChannelBadges, { props: { links } })
    const inactive = wrapper.findAll('a')
      .find(node => node.text().includes('987654321'))

    expect(inactive).toBeTruthy()
    expect(inactive!.classes()).toContain('opacity-50')
    expect(inactive!.text()).not.toContain('Нет в канале')
  })

  it('does not label an active card as on sale', () => {
    const wrapper = mount(ProductChannelBadges, {
      props: {
        links: [{
          ...links[0],
          status: ChannelProductStatus.Active,
        }],
      },
    })

    expect(wrapper.text()).not.toContain('В продаже')
  })

  it('renders the channel status next to the card identifier', () => {
    const wrapper = mount(ProductChannelBadges, {
      props: {
        links: [{
          ...links[0],
          status: ChannelProductStatus.Archived,
          externalStatus: 'ARCHIVED',
        }],
      },
    })

    expect(wrapper.text()).toContain('В архиве')
    expect(wrapper.find('a').classes()).toContain('opacity-50')
  })

  it('uses the marketplace color when only the channel name identifies it', () => {
    const wrapper = mount(ProductChannelBadges, {
      props: {
        links: [{
          channelId: 'channel-wb',
          channelName: 'Wildberries',
          channelCode: null,
          externalProductId: '123456789',
          isActive: true,
        }],
      },
    })

    expect(wrapper.text()).toContain('123456789')
    expect(wrapper.find('.bg-badge-wb').exists()).toBe(true)
  })
})
