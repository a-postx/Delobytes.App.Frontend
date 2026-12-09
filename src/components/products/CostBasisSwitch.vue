<script setup lang="ts">
import type { Component } from 'vue'
import { Hash, ListChecks } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import type { CostBasis } from '@/types/bom'
import { COST_BASIS_LABELS } from '@/types/bom'

interface Props {
  modelValue: CostBasis
  disabled?: boolean
  class?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: CostBasis]
}>()

interface BasisOption {
  value: CostBasis
  icon: Component
}

/** Порядок повторяет частоту: сначала одна цифра, затем расчёт по составу. */
const options: BasisOption[] = [
  { value: 'DirectCost', icon: Hash },
  { value: 'Components', icon: ListChecks },
]

const select = (value: CostBasis): void => {
  if (props.disabled || value === props.modelValue) {
    return
  }
  emit('update:modelValue', value)
}
</script>

<template>
  <div
    role="group"
    aria-label="Источник себестоимости"
    :class="cn('inline-flex gap-0.5 rounded-lg bg-muted p-1', props.class)"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="modelValue === option.value"
      :disabled="disabled"
      :class="cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-3 text-sm font-medium transition-colors',
        modelValue === option.value
          ? 'border-border bg-card text-foreground shadow-xs'
          : 'text-muted-foreground hover:text-foreground',
        disabled && 'cursor-not-allowed opacity-50',
      )"
      @click="select(option.value)"
    >
      <component
        :is="option.icon"
        class="size-4"
      />
      {{ COST_BASIS_LABELS[option.value] }}
    </button>
  </div>
</template>
