import { ChannelProductStatus } from '@/types/products'
import type { ProductChannelLink } from '@/types/products'

type LinkStatusBadgeVariant = 'secondary' | 'success' | 'warning'

const statusLabels: Record<ChannelProductStatus, string | null> = {
  [ChannelProductStatus.Unknown]: null,
  [ChannelProductStatus.Active]: 'В продаже',
  [ChannelProductStatus.Archived]: 'В архиве',
  [ChannelProductStatus.Trashed]: 'В корзине',
  [ChannelProductStatus.Unavailable]: 'Не продаётся',
}

const statusVariants: Record<ChannelProductStatus, LinkStatusBadgeVariant> = {
  [ChannelProductStatus.Unknown]: 'secondary',
  [ChannelProductStatus.Active]: 'success',
  [ChannelProductStatus.Archived]: 'warning',
  [ChannelProductStatus.Trashed]: 'secondary',
  [ChannelProductStatus.Unavailable]: 'warning',
}

export const channelProductStatusLabel = (status?: ChannelProductStatus | null): string | null => {
  if (!status) {
    return null
  }

  return statusLabels[status] ?? null
}

export const channelLinkStatusLabel = (link: ProductChannelLink): string | null => {
  if (!link.isActive) {
    return 'Нет в канале'
  }

  return channelProductStatusLabel(link.status)
}

export const channelBadgeStatusLabel = (link: ProductChannelLink): string | null => {
  if (!link.isActive || link.status === ChannelProductStatus.Active || !link.status) {
    return null
  }

  return channelProductStatusLabel(link.status)
}

export const channelLinkStatusVariant = (link: ProductChannelLink): LinkStatusBadgeVariant => {
  if (!link.isActive) {
    return 'secondary'
  }

  return statusVariants[link.status ?? ChannelProductStatus.Unknown] ?? 'secondary'
}

export const channelLinkStatusTitle = (link: ProductChannelLink): string | undefined => {
  const label = channelLinkStatusLabel(link)
  const externalStatus = link.externalStatus?.trim()

  if (externalStatus) {
    return label ? `${label} (${externalStatus})` : externalStatus
  }

  return label ?? undefined
}

export const isChannelLinkMuted = (link: ProductChannelLink): boolean => {
  if (!link.isActive) {
    return true
  }

  return link.status === ChannelProductStatus.Archived
    || link.status === ChannelProductStatus.Trashed
    || link.status === ChannelProductStatus.Unavailable
}
