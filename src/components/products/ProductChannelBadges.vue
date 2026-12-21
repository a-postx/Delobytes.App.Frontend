<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import type { ProductChannelLink } from '@/types/products'
import { channelDisplayForLink } from '@/utils/channelBadges'
import { channelBadgeStatusLabel, isChannelLinkMuted } from '@/utils/channelProductStatus'
import { buildMarketplaceProductUrl } from '@/utils/marketplaceLinks'

const props = withDefaults(
  defineProps<{
    links: ProductChannelLink[]
    layout?: 'row' | 'column'
  }>(),
  {
    layout: 'row',
  },
)

const containerClass = computed<string>(() =>
  props.layout === 'column' ? 'flex flex-col items-start gap-1' : 'flex flex-wrap gap-1',
)

interface ChannelBadgeItem {
  link: ProductChannelLink
  url: string | null
  statusLabel: string | null
  muted: boolean
}

const items = computed<ChannelBadgeItem[]>(() =>
  props.links.map((link: ProductChannelLink) => ({
    link,
    url: buildMarketplaceProductUrl(link.channelCode, link.externalProductId),
    statusLabel: channelBadgeStatusLabel(link),
    muted: isChannelLinkMuted(link),
  })),
)
</script>

<template>
  <div :class="containerClass">
    <component
      :is="item.url ? 'a' : 'span'"
      v-for="item in items"
      :key="`${item.link.channelId}-${item.link.externalProductId}`"
      :href="item.url ?? undefined"
      :target="item.url ? '_blank' : undefined"
      :rel="item.url ? 'noopener noreferrer' : undefined"
      :class="['inline-flex', { 'opacity-50': item.muted }]"
    >
      <Badge :variant="channelDisplayForLink(item.link.channelCode, item.link.channelName).variant">
        {{ item.link.externalProductId }}
        <span
          v-if="item.statusLabel"
          class="ml-1 font-normal opacity-80"
        >· {{ item.statusLabel }}</span>
        <ExternalLink
          v-if="item.url"
          class="size-3 ml-1"
          aria-hidden="true"
        />
      </Badge>
    </component>
  </div>
</template>
