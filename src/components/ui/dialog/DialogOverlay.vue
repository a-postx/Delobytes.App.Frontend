<script setup lang="ts">
/* eslint-disable vue/require-default-prop -- class необязателен: тип выражает это без default */
import type { DialogOverlayProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { DialogOverlay } from 'reka-ui'
import { cn } from '@/lib/utils'
import { overlayVariantClass } from '@/components/ui/overlay'
import type { OverlayVariant } from '@/components/ui/overlay'

const props = withDefaults(
  defineProps<DialogOverlayProps & { variant?: OverlayVariant; class?: HTMLAttributes['class'] }>(),
  {
    variant: 'form',
  },
)

const delegatedProps = reactiveOmit(props, 'class', 'variant')
</script>

<template>
  <DialogOverlay
    data-slot="dialog-overlay"
    v-bind="delegatedProps"
    :class="cn(
      'fixed inset-0 z-40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      overlayVariantClass[props.variant],
      props.class,
    )"
  />
</template>
