<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Info, RefreshCw } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import ErrorState from '@/components/feedback/ErrorState.vue'
import FinanceFreshness from '@/components/finance/FinanceFreshness.vue'
import FinanceNoDataState from '@/components/finance/FinanceNoDataState.vue'
import FinancePeriodToolbar from '@/components/finance/FinancePeriodToolbar.vue'
import PnlPeriodsChart from '@/components/finance/pnl/PnlPeriodsChart.vue'
import PnlPeriodsTable from '@/components/finance/pnl/PnlPeriodsTable.vue'
import PnlViewSwitcher from '@/components/finance/pnl/PnlViewSwitcher.vue'
import type { PnlPeriodsDisplay } from '@/components/finance/pnl/pnlPeriodsModel'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { usePnlPeriodsData } from '@/composables/usePnlPeriodsData'
import { useTenantToday } from '@/composables/useTenantToday'

const { timeZone } = useTenantToday()
const filters = useFinanceFilters()

const {
  preset,
  currentRange,
  channelId,
  rangeLabel,
  setPreset,
  setCustomRange,
  setChannel,
} = filters

const {
  granularity,
  setGranularity,
  channelItems,
  freshnessView,
  periodsView,
  activeChannels,
  noFinanceData,
  emptyPeriod,
  loading,
  error,
  retry,
} = usePnlPeriodsData(filters)

const display: Ref<PnlPeriodsDisplay> = shallowRef<PnlPeriodsDisplay>('amount')

const granularityLabel: ComputedRef<string> = computed<string>(() =>
  granularity.value === 'Week' ? 'неделям' : 'месяцам',
)

const periodAxisLabel: ComputedRef<string> = computed<string>(() =>
  granularity.value === 'Week' ? 'По неделям' : 'По месяцам',
)

function handleGranularity(value: unknown): void {
  if (value === 'Week' || value === 'Month') {
    setGranularity(value)
  }
}

function handleDisplay(value: unknown): void {
  if (value === 'amount' || value === 'share') {
    display.value = value
  }
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold">
          ОПиУ
        </h1>
        <p class="text-sm text-muted-foreground">
          Отчёт о прибылях и убытках по {{ granularityLabel }} за {{ rangeLabel }}
        </p>
      </div>
      <FinanceFreshness
        v-if="freshnessView.updatedLabel !== ''"
        :freshness="freshnessView"
      />
    </header>

    <PnlViewSwitcher active="periods" />

    <template v-if="noFinanceData">
      <FinanceNoDataState :has-active-channels="activeChannels.length > 0" />
    </template>

    <template v-else>
      <FinancePeriodToolbar
        :preset="preset"
        :range="currentRange"
        :range-label="rangeLabel"
        :channel-id="channelId"
        :channels="channelItems"
        :time-zone="timeZone"
        @update:preset="setPreset"
        @update:range="setCustomRange"
        @update:channel="setChannel"
      />

      <div
        v-if="emptyPeriod"
        class="flex flex-col items-center gap-2 rounded-xl border border-border bg-card px-6 py-12 text-center"
      >
        <Info class="size-6 text-muted-foreground" />
        <h2 class="text-base font-semibold">
          За выбранный период операций нет
        </h2>
        <p class="text-sm text-muted-foreground">
          Выберите другой период или канал.
        </p>
        <Button
          size="sm"
          variant="outline"
          class="mt-1"
          @click="retry"
        >
          <RefreshCw class="size-3.5" />
          Обновить
        </Button>
      </div>

      <template v-else-if="error && !periodsView">
        <Card class="p-4">
          <ErrorState
            variant="compact"
            title="Не удалось загрузить отчёт"
            :description="error"
            retry-label="Повторить"
            @retry="retry"
          />
        </Card>
      </template>

      <template v-else-if="loading && !periodsView">
        <div class="grid gap-4">
          <Card class="p-5">
            <Skeleton class="h-8 w-64" />
            <Skeleton
              v-for="index in 8"
              :key="index"
              class="mt-3 h-7 w-full"
            />
          </Card>
          <Card class="p-5">
            <Skeleton class="h-48 w-full" />
          </Card>
        </div>
      </template>

      <template v-else-if="periodsView">
        <Card
          class="overflow-hidden"
          data-slot="pnl-periods-table-card"
        >
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div class="flex flex-col gap-0.5">
              <h2 class="text-base font-semibold">
                Отчёт о прибылях и убытках
              </h2>
              <p class="text-xs text-muted-foreground">
                {{ periodAxisLabel }} · {{ periodsView.currency }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <ToggleGroup
                type="single"
                :model-value="granularity"
                aria-label="Гранулярность"
                @update:model-value="handleGranularity"
              >
                <ToggleGroupItem
                  value="Week"
                  class="px-2.5 py-1 text-xs"
                >
                  Недели
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="Month"
                  class="px-2.5 py-1 text-xs"
                >
                  Месяцы
                </ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup
                type="single"
                :model-value="display"
                aria-label="Единицы"
                @update:model-value="handleDisplay"
              >
                <ToggleGroupItem
                  value="amount"
                  class="px-2.5 py-1 text-xs"
                >
                  Суммы
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="share"
                  class="px-2.5 py-1 text-xs"
                >
                  % выручки
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>
          <PnlPeriodsTable
            :columns="periodsView.columns"
            :rows="periodsView.rows"
            :display="display"
            :currency="periodsView.currency"
            :channel-id="channelId"
            :label="`ОПиУ по периодам за ${rangeLabel}`"
          />
        </Card>

        <Card
          class="overflow-hidden p-5"
          data-slot="pnl-periods-chart-card"
        >
          <div class="mb-3 flex flex-col gap-0.5">
            <h2 class="text-base font-semibold">
              Динамика
            </h2>
            <p class="text-xs text-muted-foreground">
              Выручка и чистая прибыль
            </p>
          </div>
          <PnlPeriodsChart
            :points="periodsView.chartPoints"
            :currency="periodsView.currency"
          />
        </Card>
      </template>
    </template>
  </div>
</template>
