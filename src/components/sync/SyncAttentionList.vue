<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { AlertTriangle, PauseCircle } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import type { SyncAttentionItem } from './syncStatusModel'

interface Props {
  items: SyncAttentionItem[]
}

const props = defineProps<Props>()

const toneClasses: Record<SyncAttentionItem['tone'], string> = {
  danger: 'border-destructive/30 bg-badge-destructive/50',
  warning: 'border-warning/35 bg-badge-warning/55',
  neutral: 'border-border bg-muted/60',
}

const iconClasses: Record<SyncAttentionItem['tone'], string> = {
  danger: 'text-destructive',
  warning: 'text-warning',
  neutral: 'text-muted-foreground',
}
</script>

<template>
  <div
    v-if="props.items.length > 0"
    class="flex flex-col gap-2"
    data-slot="sync-attention"
  >
    <div
      v-for="item in props.items"
      :key="item.key"
      class="flex flex-wrap items-start gap-3 rounded-xl border px-4 py-3"
      :class="toneClasses[item.tone]"
    >
      <PauseCircle
        v-if="item.tone === 'neutral'"
        class="mt-0.5 size-4.5 shrink-0"
        :class="iconClasses[item.tone]"
      />
      <AlertTriangle
        v-else
        class="mt-0.5 size-4.5 shrink-0"
        :class="iconClasses[item.tone]"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class="text-sm font-semibold">
          {{ item.title }}
        </p>
        <p class="text-xs text-muted-foreground">
          {{ item.subtitle }}
        </p>
      </div>
      <Button
        v-if="item.actionLabel && item.actionTo"
        variant="outline"
        size="sm"
        as-child
        class="shrink-0"
      >
        <RouterLink :to="item.actionTo">
          {{ item.actionLabel }}
        </RouterLink>
      </Button>
    </div>
  </div>
</template>
