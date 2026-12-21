import { describe, expect, it } from 'vitest'
import { ChannelProductStatus } from '@/types/products'
import type { ProductChannelLink } from '@/types/products'
import {
  channelBadgeStatusLabel,
  channelLinkStatusLabel,
  channelLinkStatusTitle,
  channelLinkStatusVariant,
  channelProductStatusLabel,
  isChannelLinkMuted,
} from '@/utils/channelProductStatus'

const baseLink: ProductChannelLink = {
  channelId: 'ch-1',
  channelName: 'Ozon',
  channelCode: 'ozon',
  externalProductId: '123',
  isActive: true,
}

describe('channelProductStatus', () => {
  it('labels every known status and leaves Unknown unlabeled', () => {
    expect(channelProductStatusLabel(ChannelProductStatus.Active)).toBe('В продаже')
    expect(channelProductStatusLabel(ChannelProductStatus.Archived)).toBe('В архиве')
    expect(channelProductStatusLabel(ChannelProductStatus.Trashed)).toBe('В корзине')
    expect(channelProductStatusLabel(ChannelProductStatus.Unavailable)).toBe('Не продаётся')
    expect(channelProductStatusLabel(ChannelProductStatus.Unknown)).toBeNull()
    expect(channelProductStatusLabel(null)).toBeNull()
  })

  it('keeps compact badges unlabeled for active and missing cards', () => {
    expect(channelBadgeStatusLabel({ ...baseLink, status: ChannelProductStatus.Active })).toBeNull()
    expect(channelBadgeStatusLabel({ ...baseLink, isActive: false, status: ChannelProductStatus.Archived })).toBeNull()

    expect(channelBadgeStatusLabel({ ...baseLink, status: ChannelProductStatus.Archived })).toBe('В архиве')
    expect(channelBadgeStatusLabel({ ...baseLink, status: ChannelProductStatus.Trashed })).toBe('В корзине')
    expect(channelBadgeStatusLabel({ ...baseLink, status: ChannelProductStatus.Unavailable })).toBe('Не продаётся')
  })

  it('reports a missing card regardless of the last status', () => {
    const link: ProductChannelLink = {
      ...baseLink,
      isActive: false,
      status: ChannelProductStatus.Archived,
    }

    expect(channelLinkStatusLabel(link)).toBe('Нет в канале')
    expect(channelLinkStatusVariant(link)).toBe('secondary')
    expect(isChannelLinkMuted(link)).toBe(true)
  })

  it('mutes archived, trashed and unavailable cards but keeps active ones bright', () => {
    expect(isChannelLinkMuted({ ...baseLink, status: ChannelProductStatus.Active })).toBe(false)
    expect(isChannelLinkMuted({ ...baseLink, status: ChannelProductStatus.Archived })).toBe(true)
    expect(isChannelLinkMuted({ ...baseLink, status: ChannelProductStatus.Trashed })).toBe(true)
    expect(isChannelLinkMuted({ ...baseLink, status: ChannelProductStatus.Unavailable })).toBe(true)
  })

  it('includes the channel-native status in the tooltip', () => {
    const link: ProductChannelLink = {
      ...baseLink,
      status: ChannelProductStatus.Archived,
      externalStatus: 'ARCHIVED',
    }

    expect(channelLinkStatusTitle(link)).toBe('В архиве (ARCHIVED)')
  })
})
