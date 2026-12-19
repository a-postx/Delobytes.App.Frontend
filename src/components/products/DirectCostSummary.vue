<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { Calendar, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { formatIsoDateOnly } from '@/utils/format'
import { parseAmountInput, roundMoney } from '@/utils/costBasis'

interface Props {
  /** Сумма в том виде, в котором её вводят; разбор и валидация — у вызывающего. */
  modelValue: string
  readOnly: boolean
  invalid: boolean
  invalidMessage: string
  /** Дата начала действующей версии; null, если версий ещё нет. */
  versionFrom: string | null
  previousAmount: number | null
  previousFrom: string | null
  /** Сумма ещё не записана — отличается от действующей версии. */
  isDraft: boolean
  /** Подпись под пустым полем, когда действующей версии нет. */
  emptyVersionNote?: string
}

const props = withDefaults(defineProps<Props>(), {
  emptyVersionNote: 'Будет действовать с сегодняшнего дня',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { formatMoney } = useTenantMoney()

const deltaAmount: ComputedRef<number | null> = computed<number | null>(() => {
  const parsed: number = parseAmountInput(props.modelValue)
  if (!Number.isFinite(parsed) || props.previousAmount === null) {
    return null
  }
  return roundMoney(parsed - props.previousAmount)
})

const deltaPercent: ComputedRef<number | null> = computed<number | null>(() => {
  if (deltaAmount.value === null || !props.previousAmount) {
    return null
  }
  return (deltaAmount.value / props.previousAmount) * 100
})

const deltaVariant: ComputedRef<'warning' | 'success' | 'secondary'> = computed<'warning' | 'success' | 'secondary'>(() => {
  if (deltaAmount.value === null || deltaAmount.value === 0) {
    return 'secondary'
  }
  return deltaAmount.value > 0 ? 'warning' : 'success'
})

const deltaText: ComputedRef<string> = computed<string>(() => {
  if (deltaAmount.value === null) {
    return '—'
  }
  const sign: string = deltaAmount.value > 0 ? '+' : ''
  const amount: string = `${sign}${formatMoney(deltaAmount.value)}`
  if (deltaPercent.value === null || deltaAmount.value === 0) {
    return amount
  }
  return `${amount} · ${sign}${deltaPercent.value.toFixed(1)}%`
})

const onInput = (event: Event): void => {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

const onFocus = (event: FocusEvent): void => {
  if (props.readOnly) {
    return
  }
  const input: HTMLInputElement = event.target as HTMLInputElement
  // Выделение, выставленное на focus, снимает клик, завершающий фокус. Возвращаем его, чтобы
  // набранное число заменяло сумму, а не дописывалось к ней.
  window.setTimeout(() => {
    if (document.activeElement === input) {
      input.select()
    }
  }, 0)
}
</script>

<template>
  <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_244px]">
    <div class="flex flex-col gap-2.5 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <div class="flex items-center justify-between gap-2">
        <label
          for="direct-cost-amount"
          class="text-sm font-medium"
        >Полная себестоимость одной единицы</label>
        <Badge
          v-if="isDraft"
          variant="secondary"
        >
          черновик
        </Badge>
      </div>

      <div
        :class="[
          'flex h-16 items-center gap-2 rounded-lg border bg-card px-3.5 transition-shadow',
          invalid ? 'border-destructive ring-3 ring-destructive/15' : 'border-input',
          readOnly ? 'bg-muted/40' : 'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/[var(--focus-ring-alpha)]',
        ]"
      >
        <input
          id="direct-cost-amount"
          :value="modelValue"
          type="text"
          inputmode="decimal"
          class="h-full min-w-0 flex-1 bg-transparent text-2xl font-semibold tabular-nums tracking-tight outline-none disabled:cursor-not-allowed"
          :disabled="readOnly"
          :aria-invalid="invalid"
          aria-label="Полная себестоимость одной единицы, рублей"
          @input="onInput"
          @focus="onFocus"
        >
        <span
          class="text-sm font-medium text-muted-foreground"
          aria-hidden="true"
        >₽</span>
      </div>

      <p
        v-if="invalid"
        class="flex items-center gap-1.5 text-xs text-destructive"
        role="alert"
      >
        {{ invalidMessage }}
      </p>

      <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span
          v-if="versionFrom"
          class="tabular-nums"
        >Действует с {{ formatIsoDateOnly(versionFrom) }}</span>
        <span v-else>{{ emptyVersionNote }}</span>
      </div>
    </div>

    <div class="flex flex-col gap-2.5">
      <div class="flex flex-col gap-1 rounded-lg border border-border bg-card p-3">
        <span class="text-xs text-muted-foreground">Предыдущее значение</span>
        <span class="text-base font-semibold tabular-nums">
          {{ previousAmount === null ? '—' : formatMoney(previousAmount) }}
        </span>
        <span class="flex items-center gap-1 text-xs text-muted-foreground">
          <Calendar class="size-3" />
          <span v-if="previousFrom">с {{ formatIsoDateOnly(previousFrom) }}</span>
          <span v-else>прошлой версии нет</span>
        </span>
      </div>

      <div class="flex flex-col gap-1 rounded-lg border border-border bg-card p-3">
        <span class="text-xs text-muted-foreground">Разница с прошлой версией</span>
        <span class="flex items-center gap-1.5">
          <TrendingUp
            v-if="deltaAmount !== null && deltaAmount > 0"
            class="size-4 text-warning"
          />
          <TrendingDown
            v-else-if="deltaAmount !== null && deltaAmount < 0"
            class="size-4 text-success"
          />
          <span
            class="text-base font-semibold tabular-nums"
            :class="{
              'text-warning': deltaVariant === 'warning',
              'text-success': deltaVariant === 'success',
            }"
          >{{ deltaText }}</span>
        </span>
        <span class="text-xs text-muted-foreground">на единицу товара</span>
      </div>
    </div>
  </div>
</template>
