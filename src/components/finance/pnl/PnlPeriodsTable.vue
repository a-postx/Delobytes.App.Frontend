<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { cn } from '@/lib/utils'
import type { RouteLocationRaw } from 'vue-router'
import type {
  PnlPeriodsDisplayColumn,
  PnlPeriodsDisplayRow,
  PnlPeriodsDisplay,
} from './pnlPeriodsModel'
import { formatPeriodCell } from './pnlPeriodsModel'

interface Props {
  columns: PnlPeriodsDisplayColumn[]
  rows: PnlPeriodsDisplayRow[]
  display: PnlPeriodsDisplay
  currency: string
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

function rowClass(row: PnlPeriodsDisplayRow): string {
  if (row.kind === 'Result') {
    return row.total.amount !== null && row.total.amount < 0
      ? 'bg-badge-destructive font-semibold text-badge-destructive-foreground'
      : 'bg-badge-success font-semibold text-badge-success-foreground'
  }

  if (row.kind === 'Total') {
    return 'bg-muted/55 font-semibold'
  }

  return ''
}

function labelCellClass(row: PnlPeriodsDisplayRow): string {
  const resultBackground: string = row.total.amount !== null && row.total.amount < 0
    ? 'bg-badge-destructive'
    : 'bg-badge-success'

  return cn(
    'sticky left-0 z-10 min-w-[190px] border-b border-r border-border/60 bg-card px-4 py-2 text-left align-baseline',
    row.kind === 'Group' && 'font-semibold',
    row.kind === 'Total' && 'bg-muted/55 font-semibold',
    row.kind === 'Result' && resultBackground,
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
        <tr>
          <th
            scope="col"
            class="sticky left-0 z-10 border-b border-r border-border bg-card px-4 pb-2 pt-2.5 text-left text-xs font-medium text-muted-foreground"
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
              class="inline-flex flex-col items-end gap-0.5 rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-slot="pnl-periods-column-link"
            >
              <span
                class="inline-flex items-center gap-1"
                :class="column.isPartial ? 'italic' : ''"
              >
                {{ column.label }}
                <span
                  v-if="column.isPartial"
                  aria-hidden="true"
                >*</span>
              </span>
            </RouterLink>
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-l border-border bg-muted/40 px-3 pb-2 pt-2.5 text-right text-xs font-semibold"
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
            v-for="(cell, index) in row.cells"
            :key="`${row.key}-${index}`"
            :class="numberCellClass(row)"
          >
            {{ formatPeriodCell(cell, props.display, props.currency) }}
          </td>
          <td
            :class="cn(numberCellClass(row), 'border-l bg-muted/25 font-semibold')"
            data-slot="pnl-periods-total-cell"
          >
            {{ formatPeriodCell(row.total, props.display, props.currency) }}
          </td>
        </tr>
      </tbody>
    </table>
    <p
      v-if="props.columns.some((column: PnlPeriodsDisplayColumn) => column.isPartial)"
      class="border-t border-border px-4 py-2 text-xs text-muted-foreground"
      data-slot="pnl-periods-partial-note"
    >
      * Период обрезан выбранным диапазоном; клик открывает ведомость за дни внутри диапазона.
    </p>
  </div>
</template>
