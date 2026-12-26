<script setup lang="ts">
import type { PaginationListProps } from 'reka-ui'
import { PaginationList } from 'reka-ui'
import { cn } from '@/lib/utils'

interface Props extends PaginationListProps {
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  class: '',
})
</script>

<template>
  <PaginationList
    v-slot="slotProps"
    v-bind="props"
    :class="cn('flex items-center justify-center gap-1', props.class)"
  >
    <slot v-bind="slotProps" />
  </PaginationList>
</template>