<script setup lang="ts">
/* eslint-disable vue/require-default-prop -- class необязателен: тип выражает это без default */
import type { AlertDialogOverlayProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { AlertDialogOverlay } from 'reka-ui'
import { cn } from '@/lib/utils'
import { overlayVariantClass } from '@/components/ui/overlay'
import type { OverlayVariant } from '@/components/ui/overlay'

interface Props extends AlertDialogOverlayProps {
  /**
   * Подтверждение по умолчанию. `critical` включается осознанно — для необратимых
   * действий, где одного затемнения мало.
   */
  variant?: OverlayVariant
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'confirm',
})

const delegatedProps = reactiveOmit(props, 'variant', 'class')
</script>

<template>
  <AlertDialogOverlay
    data-slot="alert-dialog-overlay"
    v-bind="delegatedProps"
    :class="cn(
      'fixed inset-0 z-40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      overlayVariantClass[props.variant],
      props.class,
    )"
  />
</template>
