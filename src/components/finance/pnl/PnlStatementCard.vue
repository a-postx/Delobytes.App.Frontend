<script setup lang="ts">
import type { ComputedRef } from 'vue'
import { computed } from 'vue'
import { AlertTriangle, Check } from 'lucide-vue-next'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import PnlStatementTable from './PnlStatementTable.vue'
import type {
  PnlStatementDataLineItem,
  PnlStatementSummaryItem,
  PnlStatementViewModel,
} from './pnlStatementModel'

interface Props {
  model: PnlStatementViewModel | null
  periodLabel: string
  previousLabel: string
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

function valueClass(item: PnlStatementSummaryItem): string {
  return cn(
    'mt-0.5 text-xl font-semibold tracking-tight tabular-nums',
    item.valueNegative ? 'text-destructive' : 'text-foreground',
  )
}

function captionClass(item: PnlStatementSummaryItem): string {
  return cn(
    'mt-0.5 text-xs tabular-nums',
    item.captionTone === 'positive'
      ? 'text-success'
      : item.captionTone === 'negative'
        ? 'text-destructive'
        : 'text-muted-foreground',
  )
}

function dataLineClass(item: PnlStatementDataLineItem): string {
  return item.ok ? 'text-success' : 'text-warning'
}

const statementLabel: ComputedRef<string> = computed<string>(
  () => `Отчёт о прибылях и убытках за ${props.periodLabel}`,
)
</script>

<template>
  <Card
    class="overflow-hidden"
    data-slot="pnl-statement-card"
  >
    <div
      v-if="props.error"
      class="p-4"
    >
      <ErrorState
        variant="compact"
        title="Не удалось загрузить отчёт"
        :description="props.error"
        retry-label="Повторить"
        @retry="emit('retry')"
      />
    </div>

    <div
      v-else-if="props.loading"
      class="flex flex-col gap-4 p-5"
      data-slot="pnl-statement-skeleton"
    >
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton
          v-for="index in 4"
          :key="index"
          class="h-16 w-full"
        />
      </div>
      <Skeleton class="h-8 w-full" />
      <Skeleton
        v-for="index in 6"
        :key="index"
        class="h-7 w-full"
      />
    </div>

    <template v-else-if="props.model">
      <dl
        class="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4"
        aria-label="Ключевые показатели периода"
        data-slot="pnl-statement-summary"
      >
        <div
          v-for="item in props.model.summary"
          :key="item.key"
          class="min-w-0 bg-card px-4 py-3"
          data-slot="pnl-statement-summary-cell"
        >
          <dt class="text-xs text-muted-foreground">
            {{ item.label }}
          </dt>
          <dd :class="valueClass(item)">
            {{ item.valueText }}
          </dd>
          <dd
            v-if="item.captionText"
            :class="captionClass(item)"
          >
            {{ item.captionText }}
          </dd>
        </div>
      </dl>

      <PnlStatementTable
        :rows="props.model.rows"
        :period-label="props.periodLabel"
        :previous-label="props.previousLabel"
        :label="statementLabel"
      />

      <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 text-xs text-muted-foreground"
        data-slot="pnl-statement-data-line"
      >
        <span
          v-for="item in props.model.dataLine"
          :key="item.key"
          :class="['inline-flex items-center gap-1.5', dataLineClass(item)]"
          :data-slot="`pnl-statement-${item.key}`"
        >
          <Check
            v-if="item.ok"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          <AlertTriangle
            v-else
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          {{ item.text }}
        </span>
        <span class="sm:ml-auto">
          Изменение — по значению строки: «−» у расхода означает рост расхода
        </span>
      </div>
    </template>
  </Card>
</template>
