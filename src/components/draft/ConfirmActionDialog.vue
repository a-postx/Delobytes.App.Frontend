<script setup lang="ts">
import type { Component } from 'vue'
import {
  AlertDialogRoot,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

const open = defineModel<boolean>('open', { required: true })

withDefaults(
  defineProps<{
    title: string
    confirmLabel: string
    loadingLabel?: string
    loading?: boolean
    variant?: 'default' | 'destructive' | 'success'
    icon?: Component
  }>(),
  {
    loadingLabel: undefined,
    loading: false,
    variant: 'default',
    icon: undefined,
  },
)

const emit = defineEmits<{
  confirm: []
}>()
</script>

<template>
  <AlertDialogRoot v-model:open="open">
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[85vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]">
        <div class="flex flex-col gap-4">
          <div class="flex items-start gap-3">
            <div
              v-if="icon"
              class="mt-1"
            >
              <component
                :is="icon"
                class="size-5"
                :class="variant === 'destructive' ? 'text-destructive' : 'text-muted-foreground'"
              />
            </div>
            <div class="flex-1">
              <AlertDialogTitle class="text-lg font-semibold">
                {{ title }}
              </AlertDialogTitle>
              <AlertDialogDescription class="text-sm text-muted-foreground mt-2">
                <slot />
              </AlertDialogDescription>
            </div>
          </div>
          <div class="flex justify-end gap-3 mt-2">
            <AlertDialogCancel as-child>
              <Button
                variant="outline"
                :disabled="loading"
              >
                Отмена
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction as-child>
              <Button
                :variant="variant"
                :disabled="loading"
                @click="emit('confirm')"
              >
                <Spinner
                  v-if="loading"
                  class="mr-2"
                />
                {{ loading ? (loadingLabel ?? confirmLabel) : confirmLabel }}
              </Button>
            </AlertDialogAction>
          </div>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
