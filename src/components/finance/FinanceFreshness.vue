<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertTriangle } from 'lucide-vue-next'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { FreshnessChannelView, FreshnessView } from '@/components/finance/overview/overviewModel'

interface Props {
  freshness: FreshnessView
}

const props = defineProps<Props>()

const hasFreshness: ComputedRef<boolean> = computed<boolean>(
  () => props.freshness.updatedLabel !== '',
)

const hasDataThrough: ComputedRef<boolean> = computed<boolean>(
  () => props.freshness.dataThroughLabel !== '',
)

const visibleChannels: ComputedRef<FreshnessChannelView[]> = computed<FreshnessChannelView[]>(() =>
  hasDataThrough.value
    ? props.freshness.channels.filter((channel: FreshnessChannelView) => channel.warning)
    : props.freshness.channels,
)
</script>

<template>
  <div
    v-if="hasFreshness"
    class="flex flex-col items-end gap-1 text-right text-xs text-muted-foreground max-sm:items-start max-sm:text-left"
  >
    <p
      v-if="hasDataThrough"
      class="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1"
    >
      <span>Данные: {{ props.freshness.dataThroughLabel }}</span>
    </p>
    <p class="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 max-sm:justify-start">
      <span>{{ hasDataThrough ? 'Проверено' : 'Обновлено' }} {{ props.freshness.updatedLabel }}</span>
      <span
        v-for="channel in visibleChannels"
        :key="channel.channelId"
        class="inline-flex items-center gap-1"
      >
        ·
        <TooltipProvider v-if="channel.warning">
          <Tooltip>
            <TooltipTrigger as-child>
              <span class="inline-flex cursor-help items-center gap-1 text-warning underline decoration-dotted underline-offset-4">
                <AlertTriangle class="size-3" />
                {{ channel.label }}
              </span>
            </TooltipTrigger>
            <TooltipContent>{{ channel.warningText }}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <span v-else>{{ channel.label }}</span>
      </span>
      <span>·</span>
      <RouterLink
        :to="{ name: 'integrations-sync' }"
        class="font-medium text-primary hover:underline hover:underline-offset-4"
      >
        Синхронизация данных
      </RouterLink>
    </p>
  </div>
</template>
