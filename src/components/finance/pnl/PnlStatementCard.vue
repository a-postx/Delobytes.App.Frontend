<script setup lang="ts">
import type { ComputedRef } from 'vue'
import { computed } from 'vue'
import { AlertTriangle, Check } from 'lucide-vue-next'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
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
  <div
    class="flex flex-col gap-4"
    data-slot="pnl-statement-card"
  >
    <Card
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
    </Card>

    <div
      v-else-if="props.loading"
      class="flex flex-col gap-4"
      data-slot="pnl-statement-skeleton"
    >
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton
          v-for="index in 4"
          :key="index"
          class="h-20 w-full rounded-xl"
        />
      </div>
      <Card class="p-5">
        <Skeleton class="h-8 w-full" />
        <Skeleton
          v-for="index in 6"
          :key="index"
          class="mt-4 h-7 w-full"
        />
      </Card>
    </div>

    <template v-else-if="props.model">
      <dl
        class="grid grid-cols-2 gap-3 sm:grid-cols-4"
        aria-label="Ключевые показатели периода"
        data-slot="pnl-statement-summary"
      >
        <Card
          v-for="item in props.model.summary"
          :key="item.key"
          class="min-w-0 px-4 py-3"
          data-slot="pnl-statement-summary-cell"
        >
          <dt class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            <span>{{ item.label }}</span>
            <span
              v-if="item.badge && !item.badgeHint"
              class="inline-flex items-center rounded-full border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-warning"
              data-slot="pnl-statement-badge"
            >{{ item.badge }}</span>
            <TooltipProvider v-else-if="item.badge">
              <Tooltip>
                <TooltipTrigger as-child>
                  <span
                    class="inline-flex cursor-help items-center rounded-full border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-warning"
                    data-slot="pnl-statement-badge"
                  >{{ item.badge }}</span>
                </TooltipTrigger>
                <TooltipContent>{{ item.badgeHint }}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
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
        </Card>
      </dl>

      <Card
        class="overflow-hidden"
        data-slot="pnl-statement-table-card"
      >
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
        </div>
      </Card>
    </template>
  </div>
</template>
