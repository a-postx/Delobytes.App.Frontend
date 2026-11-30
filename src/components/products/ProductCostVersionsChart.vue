<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { History } from 'lucide-vue-next'
import { useTenantMoney } from '@/composables/useTenantMoney'
import type { ProductDirectCostVersionDto } from '@/types/bom'
import { buildVersionChart } from '@/utils/costVersionsChart'
import type { VersionChartLayout } from '@/utils/costVersionsChart'

interface Props {
  versions: readonly ProductDirectCostVersionDto[]
  /** Сегодняшняя дата тенанта: от неё считается горизонт графика. */
  today: string
  /** Сумма, которая появится после сохранения; рисуется пунктиром. */
  pendingAmount?: number | null
  class?: string
}

const props = defineProps<Props>()

const { formatMoney } = useTenantMoney()

const layout: ComputedRef<VersionChartLayout | null> = computed<VersionChartLayout | null>(() =>
  buildVersionChart(props.versions, {
    today: props.today,
    pendingAmount: props.pendingAmount ?? null,
  }),
)
</script>

<template>
  <div
    v-if="layout"
    :class="['flex flex-col gap-2', props.class]"
  >
    <div class="relative h-32 rounded-lg border border-border bg-card px-2.5 pb-5 pt-1.5">
      <svg
        class="absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 560 104"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line
          v-for="gridY in [26, 52, 78]"
          :key="gridY"
          x1="0"
          :y1="gridY"
          x2="560"
          :y2="gridY"
          class="stroke-border"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
        <path
          :d="layout.areaPath"
          class="fill-chart-1/10"
        />
        <path
          :d="layout.linePath"
          class="fill-none stroke-chart-1"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
        />
        <path
          v-if="layout.pendingPath"
          :d="layout.pendingPath"
          class="fill-none stroke-primary"
          stroke-width="2"
          stroke-dasharray="4 4"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>

      <div
        class="absolute bottom-5 top-1.5 w-px bg-primary/35"
        :style="{ left: `${layout.todayPercent}%` }"
        aria-hidden="true"
      />

      <div
        v-for="point in layout.points"
        :key="`${point.id}-${point.date}`"
        class="absolute -ml-1 -mt-1 size-2.5 rounded-full border-2 bg-card"
        :class="point.pending ? 'border-primary border-dashed' : 'border-chart-1'"
        :style="{ left: `${point.xPercent}%`, top: `${point.yPercent}%` }"
        :title="formatMoney(point.amount)"
        aria-hidden="true"
      />

      <div class="absolute inset-x-2.5 bottom-0.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{{ layout.axisStartLabel }}</span>
        <span>{{ layout.axisEndLabel }}</span>
      </div>
    </div>

    <p class="text-xs text-muted-foreground">
      Ступень — одна версия цифры. Сумма держится до следующей версии, поэтому график показывает, сколько стоила единица в каждый период.
    </p>
  </div>

  <div
    v-else
    class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-8 text-center"
  >
    <History class="size-6 text-muted-foreground/40" />
    <p class="text-sm text-muted-foreground">
      Версий единой цифры пока нет
    </p>
  </div>
</template>
