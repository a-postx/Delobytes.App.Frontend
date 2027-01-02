<script setup lang="ts">
import { ArrowUpRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { cn } from '@/lib/utils'
import type { RouteLocationRaw } from 'vue-router'
import type {
  PnlPeriodsCellDisplay,
  PnlPeriodsDisplayColumn,
  PnlPeriodsDisplayRow,
  PnlPeriodsDisplay,
} from './pnlPeriodsModel'

interface Props {
  columns: PnlPeriodsDisplayColumn[]
  rows: PnlPeriodsDisplayRow[]
  display: PnlPeriodsDisplay
  channelId: string | null
  label: string
}

const props = defineProps<Props>()

function columnLink(column: PnlPeriodsDisplayColumn): RouteLocationRaw {
  const query: Record<string, string> = {
    period: 'custom',
    from: column.includedFrom,
    to: column.includedTo,
  }

  if (props.channelId !== null) {
    query.channel = props.channelId
  }

  return { name: 'finance-pnl', query }
}

function rowBackground(row: PnlPeriodsDisplayRow): string {
  if (row.kind === 'Total') {
    return 'bg-muted'
  }

  return 'bg-card'
}

function amountTone(amount: number | null): string {
  if (amount === null || amount === 0) {
    return 'text-muted-foreground'
  }

  return amount < 0
    ? 'bg-badge-destructive text-badge-destructive-foreground'
    : 'bg-badge-success text-badge-success-foreground'
}

function rowClass(row: PnlPeriodsDisplayRow): string {
  if (row.kind === 'Result' || row.kind === 'Total') {
    return cn(rowBackground(row), 'font-semibold')
  }

  return rowBackground(row)
}

function labelCellClass(row: PnlPeriodsDisplayRow): string {
  return cn(
    'sticky left-0 z-10 min-w-[190px] border-b border-r border-border/60 px-4 py-2 text-left align-baseline',
    rowBackground(row),
    row.kind === 'Group' && 'font-semibold',
    row.kind === 'Result' && 'font-semibold',
    row.kind === 'Result' && 'border-b-0',
  )
}

function numberCellClass(row: PnlPeriodsDisplayRow): string {
  return cn(
    'whitespace-nowrap border-b border-border/60 px-3 py-2 text-right tabular-nums',
    row.kind === 'Detail' && 'text-muted-foreground',
    row.kind === 'Result' && 'border-b-0',
  )
}

function valueCellClass(row: PnlPeriodsDisplayRow, amount: number | null): string {
  if (row.kind === 'Result') {
    return cn(numberCellClass(row), amountTone(amount))
  }

  return numberCellClass(row)
}

function totalCellClass(row: PnlPeriodsDisplayRow): string {
  return cn(
    numberCellClass(row),
    'sticky right-0 z-10 border-l border-border font-semibold',
    row.kind === 'Result' ? amountTone(row.total.amount) : rowBackground(row),
  )
}

function cellText(cell: PnlPeriodsCellDisplay): string {
  return props.display === 'share' ? cell.shareText : cell.amountText
}
</script>

<template>
  <div
    class="overflow-x-auto"
    data-slot="pnl-periods-scroll"
  >
    <table
      class="w-full min-w-[720px] border-collapse text-sm"
      :aria-label="props.label"
      data-slot="pnl-periods-table"
    >
      <thead>
        <tr class="bg-card">
          <th
            scope="col"
            class="sticky left-0 z-10 border-b border-r border-border/60 bg-card px-4 pb-2 pt-2.5 text-left text-xs font-medium text-muted-foreground"
          >
            Статья
          </th>
          <th
            v-for="column in props.columns"
            :key="column.key"
            scope="col"
            class="whitespace-nowrap border-b border-border px-3 pb-2 pt-2.5 text-right text-xs font-medium"
            :title="column.fullLabel"
          >
            <RouterLink
              :to="columnLink(column)"
              :aria-label="`Открыть ведомость за ${column.fullLabel}`"
              class="group inline-flex flex-col items-end gap-0.5 rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-slot="pnl-periods-column-link"
            >
              <span class="inline-flex items-center gap-1 underline-offset-4 group-hover:underline">
                {{ column.label }}
                <span
                  v-if="column.isPartial"
                  aria-hidden="true"
                >*</span>
                <ArrowUpRight
                  class="size-3.5 shrink-0 opacity-45 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  aria-hidden="true"
                />
              </span>
            </RouterLink>
          </th>
          <th
            scope="col"
            class="sticky right-0 z-10 whitespace-nowrap border-b border-l border-border bg-muted px-3 pb-2 pt-2.5 text-right text-xs font-semibold"
          >
            Итого
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in props.rows"
          :key="row.key"
          :class="rowClass(row)"
          :data-kind="row.kind.toLowerCase()"
          data-slot="pnl-periods-row"
        >
          <td :class="labelCellClass(row)">
            {{ row.label }}
          </td>
          <td
            v-for="cell in row.cells"
            :key="cell.key"
            :class="valueCellClass(row, cell.amount)"
          >
            {{ cellText(cell) }}
          </td>
          <td
            :class="totalCellClass(row)"
            data-slot="pnl-periods-total-cell"
          >
            {{ cellText(row.total) }}
          </td>
        </tr>
      </tbody>
    </table>
    <p
      v-if="props.columns.some((column: PnlPeriodsDisplayColumn) => column.isPartial)"
      class="border-t border-border px-4 py-2 text-xs text-muted-foreground"
      data-slot="pnl-periods-partial-note"
    >
      * Период обрезан выбранным диапазоном.
    </p>
  </div>
</template>
