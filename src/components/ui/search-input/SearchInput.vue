<script setup lang="ts">
import { computed } from 'vue'
import type { HTMLAttributes } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

defineProps<{
  placeholder?: string
  class?: HTMLAttributes['class']
}>()

const model = defineModel<string>({ required: true })

const hasValue = computed<boolean>(() => model.value.length > 0)

const clear = (): void => {
  model.value = ''
}
</script>

<template>
  <div
    data-slot="search-input"
    :class="cn('relative', $props.class)"
  >
    <Search
      class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
    />
    <Input
      v-model="model"
      :placeholder="placeholder"
      :class="cn('pl-9 bg-card placeholder:opacity-50', hasValue && 'pr-9')"
    />
    <!-- Кнопка проявляется только при введённом значении: пустое поле нечего очищать, а постоянный крестик читался бы как ещё одна иконка поля. -->
    <button
      v-if="hasValue"
      type="button"
      class="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/[var(--focus-ring-alpha)]"
      aria-label="Очистить поиск"
      @mousedown.prevent
      @click="clear"
    >
      <X class="size-4" />
    </button>
  </div>
</template>
