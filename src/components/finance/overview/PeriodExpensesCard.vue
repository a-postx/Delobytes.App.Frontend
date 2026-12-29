<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowDown, ArrowUp, Minus, Plus, Wallet } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { PnlOverviewPeriodExpenses } from '@/types/finance'
import { formatMoney, formatSignedPercent } from '@/utils/financeFormat'

interface Props {
  expenses: PnlOverviewPeriodExpenses | null
  currency: string
  rangeLabel: string
  loading: boolean
  error: string | null
  expensesQuery: Record<string, string>
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

const total: ComputedRef<number> = computed<number>(() => props.expenses?.totalAmount ?? 0)
const categories: ComputedRef<PnlOverviewPeriodExpenses['categories']> = computed(() => props.expenses?.categories ?? [])
const hasData: ComputedRef<boolean> = computed<boolean>(() => total.value !== 0 || categories.value.length > 0)
const delta: ComputedRef<number | null> = computed<number | null>(() => props.expenses?.deltaPercent ?? null)
const deltaToneClass: ComputedRef<string> = computed<string>(() => {
  if (delta.value === null || delta.value === 0) {
    return 'text-muted-foreground'
  }
  // A higher expense is worse for the result, a lower one is better.
  return delta.value > 0 ? 'text-destructive' : 'text-success'
})
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Периодические расходы"
    description="Расходы периода, не привязанные к заказам и SKU"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <Badge
        v-if="hasData"
        variant="secondary"
      >
        {{ formatMoney(total, props.currency) }}
      </Badge>
      <Button
        as-child
        size="sm"
        variant="outline"
      >
        <RouterLink :to="{ name: 'finance-expenses', query: props.expensesQuery }">
          <Plus class="size-3.5" />
          {{ hasData ? 'Изменить' : 'Добавить расход' }}
        </RouterLink>
      </Button>
    </template>

    <div
      v-if="!hasData"
      class="flex flex-col items-center gap-2 py-6 text-center"
    >
      <Wallet class="size-6 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">
        За {{ props.rangeLabel }} периодические расходы не внесены.
      </p>
      <p class="text-xs text-muted-foreground">
        Добавьте расходы периода, чтобы видеть полную картину прибыли.
      </p>
    </div>

    <div
      v-else
      class="flex flex-col gap-4"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div class="flex flex-wrap items-baseline gap-2">
          <span class="text-2xl font-semibold tabular-nums text-foreground">
            {{ formatMoney(total, props.currency) }}
          </span>
          <span class="text-xs text-muted-foreground">
            за период
          </span>
          <span
            v-if="delta !== null"
            class="inline-flex items-center gap-0.5 text-xs font-medium tabular-nums"
            :class="deltaToneClass"
          >
            <ArrowUp
              v-if="delta > 0"
              class="size-3"
            />
            <ArrowDown
              v-else-if="delta < 0"
              class="size-3"
            />
            <Minus
              v-else
              class="size-3"
            />
            {{ formatSignedPercent(delta) }}
            <span class="font-normal text-muted-foreground">к пред. периоду</span>
          </span>
        </div>

        <span class="text-xs text-muted-foreground">
          Вне маржинальной прибыли по SKU
        </span>
      </div>

      <div class="flex flex-col gap-1">
        <div
          v-for="category in categories"
          :key="category.categoryId"
          class="flex items-center justify-between gap-3 rounded-md border border-border/60 px-3 py-2 text-sm"
        >
          <div class="flex min-w-0 items-baseline gap-2">
            <span class="truncate font-medium">{{ category.name }}</span>
          </div>
          <span class="shrink-0 font-medium tabular-nums">
            {{ formatMoney(category.amount, props.currency) }}
          </span>
        </div>
      </div>

      <p class="text-xs text-muted-foreground">
        Периодические расходы не распределяются по SKU и не входят в маржинальную прибыль по товарам.
        Сумма в отчёте пропорциональна дням пересечения периода расхода с выбранным периодом.
      </p>
    </div>
  </DashboardWidget>
</template>
