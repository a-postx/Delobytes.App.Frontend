<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Badge } from '@/components/ui/badge'
import SparklineChart from './SparklineChart.vue'
import type { ChannelMarginRow, ChannelTotalRow } from './marginDashboardModel'

interface Props {
  rows: ChannelMarginRow[]
  totalRow: ChannelTotalRow | null
  periodLabel: string
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Каналы продаж"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <span class="text-xs text-muted-foreground">{{ props.periodLabel }}</span>
    </template>

    <div class="-mx-6 overflow-x-auto">
      <table class="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr class="border-b border-border text-xs text-muted-foreground">
            <th class="py-2 pl-6 pr-3 text-left font-medium">
              Канал
            </th>
            <th class="px-3 py-2 text-right font-medium">
              Маржа
            </th>
            <th class="px-3 py-2 text-right font-medium">
              Маржинальность
            </th>
            <th class="px-3 py-2 text-right font-medium">
              Покрытие
            </th>
            <th class="px-3 py-2 text-right font-medium">
              Доля маржи
            </th>
            <th class="py-2 pl-3 pr-6 text-right font-medium">
              Динамика
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in props.rows"
            :key="row.channelId"
            class="border-b border-border/70 last:border-0"
          >
            <td class="py-2.5 pl-6 pr-3">
              <Badge :variant="row.variant">
                {{ row.label }}
              </Badge>
            </td>
            <td
              class="px-3 py-2.5 text-right font-semibold tabular-nums"
              :class="row.marginNegative ? 'text-destructive' : undefined"
            >
              {{ row.marginFormatted }}
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              {{ row.marginPercentText }}
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              <span
                class="inline-flex items-center justify-end gap-1"
                :class="row.coverageWarning ? 'font-medium text-warning' : undefined"
              >
                <AlertTriangle
                  v-if="row.coverageWarning"
                  class="size-3"
                />
                {{ row.coverageText }}
              </span>
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              {{ row.shareText }}
            </td>
            <td class="py-2.5 pl-3 pr-6">
              <div class="flex justify-end">
                <SparklineChart
                  :values="row.sparkline"
                  :color="row.color"
                  :aria-label="`Динамика маржи: ${row.label}`"
                />
              </div>
            </td>
          </tr>
          <tr
            v-if="props.rows.length === 0"
            class="border-b border-border/70"
          >
            <td
              colspan="6"
              class="py-6 text-center text-sm text-muted-foreground"
            >
              За выбранный период продаж по каналам нет
            </td>
          </tr>
        </tbody>
        <tfoot v-if="props.totalRow">
          <tr class="border-t border-border bg-muted/40 text-sm font-semibold">
            <td class="py-2.5 pl-6 pr-3">
              Итого
            </td>
            <td
              class="px-3 py-2.5 text-right tabular-nums"
              :class="props.totalRow.marginNegative ? 'text-destructive' : undefined"
            >
              {{ props.totalRow.marginFormatted }}
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              {{ props.totalRow.marginPercentText }}
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              <span
                class="inline-flex items-center justify-end gap-1"
                :class="props.totalRow.coverageWarning ? 'font-medium text-warning' : undefined"
              >
                <AlertTriangle
                  v-if="props.totalRow.coverageWarning"
                  class="size-3"
                />
                {{ props.totalRow.coverageText }}
              </span>
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              {{ props.totalRow.shareText }}
            </td>
            <td class="py-2.5 pl-3 pr-6">
              <div class="flex justify-end">
                <SparklineChart
                  :values="props.totalRow.sparkline"
                  color="hsl(var(--success))"
                  aria-label="Динамика маржи: итого"
                />
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </DashboardWidget>
</template>
