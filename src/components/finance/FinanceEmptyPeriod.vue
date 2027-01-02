<script setup lang="ts">
import { Info, RefreshCw } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'

interface Props {
  description?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: 'Выберите другой период или канал.',
})

const emit = defineEmits<{
  (event: 'retry'): void
}>()
</script>

<template>
  <div
    class="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-6 py-12 text-center"
    data-slot="finance-empty-period"
  >
    <Info class="size-6 text-muted-foreground" />
    <h2 class="text-base font-semibold">
      За выбранный период операций нет
    </h2>
    <p class="text-sm text-muted-foreground">
      {{ props.description }}
    </p>
    <Button
      size="sm"
      variant="outline"
      class="mt-1"
      @click="emit('retry')"
    >
      <RefreshCw class="size-3.5" />
      Обновить
    </Button>
  </div>
</template>
