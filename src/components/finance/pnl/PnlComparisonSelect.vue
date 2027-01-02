<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import type { CalendarDate } from '@internationalized/date'
import { ArrowLeftRight } from 'lucide-vue-next'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import OrdersCalendarPicker from '@/components/dashboard/widgets/orders/OrdersCalendarPicker.vue'
import type { PnlComparisonMode } from '@/composables/usePnlComparisonFilter'
import type { FinanceRange } from '@/utils/financePeriod'
import { parseIsoDate, toIsoDate } from '@/utils/dateRange'

interface Props {
  mode: PnlComparisonMode
  range: FinanceRange
  rangeLabel: string
  previousLabel: string
  yearLabel: string
  timeZone: string
}

interface ComparisonOption {
  id: PnlComparisonMode
  label: string
  hint: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'update:mode', value: PnlComparisonMode): void
  (event: 'update:range', value: FinanceRange): void
}>()

const options: ComputedRef<ComparisonOption[]> = computed<ComparisonOption[]>(() => [
  { id: 'prev', label: 'Предыдущий', hint: props.previousLabel },
  { id: 'year', label: 'Год назад', hint: props.yearLabel },
  {
    id: 'custom',
    label: 'Свои даты',
    hint: props.mode === 'custom' ? props.rangeLabel : 'выбрать диапазон',
  },
])

const calendarRange: ComputedRef<{ from: CalendarDate; to: CalendarDate }> = computed(() => ({
  from: parseIsoDate(props.range.from),
  to: parseIsoDate(props.range.to),
}))

function handleMode(value: unknown): void {
  if (value === 'prev' || value === 'year' || value === 'custom') {
    emit('update:mode', value)
  }
}

function handleRange(value: { from: CalendarDate; to: CalendarDate }): void {
  emit('update:range', { from: toIsoDate(value.from), to: toIsoDate(value.to) })
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <Select
      :model-value="props.mode"
      @update:model-value="handleMode"
    >
      <SelectTrigger
        size="sm"
        class="w-auto max-w-[280px] shrink-0 justify-start gap-2"
        aria-label="Период сравнения"
      >
        <ArrowLeftRight class="size-3.5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 truncate">Сравнение: {{ props.rangeLabel }}</span>
      </SelectTrigger>
      <SelectContent class="w-[260px]">
        <SelectItem
          v-for="option in options"
          :key="option.id"
          :value="option.id"
          class="py-2"
        >
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="font-medium">{{ option.label }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ option.hint }}</span>
          </span>
        </SelectItem>
      </SelectContent>
    </Select>

    <OrdersCalendarPicker
      v-if="props.mode === 'custom'"
      :model-value="calendarRange"
      :time-zone="props.timeZone"
      :show-presets="false"
      :trigger-label="props.rangeLabel"
      @update:model-value="handleRange"
    />
  </div>
</template>
