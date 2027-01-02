<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { PnlStatementDisplayRow } from './pnlStatementModel'

interface Props {
  rows: PnlStatementDisplayRow[]
  periodLabel: string
  previousLabel: string
  label: string
}

const props = defineProps<Props>()

const collapsedKeys: Ref<string[]> = ref<string[]>([])

const collapsedSet: ComputedRef<Set<string>> = computed<Set<string>>(
  () => new Set<string>(collapsedKeys.value),
)

const parentByKey: ComputedRef<Map<string, string>> = computed<Map<string, string>>(
  () =>
    new Map<string, string>(
      props.rows
        .filter((row: PnlStatementDisplayRow) => row.parentKey !== null)
        .map((row: PnlStatementDisplayRow) => [row.key, row.parentKey as string]),
    ),
)

function isCollapsed(key: string): boolean {
  return collapsedSet.value.has(key)
}

function toggle(key: string): void {
  collapsedKeys.value = isCollapsed(key)
    ? collapsedKeys.value.filter((item: string) => item !== key)
    : [...collapsedKeys.value, key]
}

function isHiddenByCollapse(row: PnlStatementDisplayRow): boolean {
  const visited = new Set<string>()
  let parent: string | null = row.parentKey

  while (parent !== null) {
    if (collapsedSet.value.has(parent)) {
      return true
    }
    if (visited.has(parent)) {
      return false
    }
    visited.add(parent)
    parent = parentByKey.value.get(parent) ?? null
  }

  return false
}

const visibleRows: ComputedRef<PnlStatementDisplayRow[]> = computed<PnlStatementDisplayRow[]>(() =>
  props.rows.filter((row: PnlStatementDisplayRow) => !isHiddenByCollapse(row)),
)

function rowClass(row: PnlStatementDisplayRow): string {
  if (row.kind === 'Result') {
    return row.isNegative
      ? 'bg-badge-destructive font-semibold text-badge-destructive-foreground'
      : 'bg-badge-success font-semibold text-badge-success-foreground'
  }

  if (row.kind === 'Total') {
    return 'bg-muted font-semibold'
  }

  return 'bg-card'
}

function rowBackground(row: PnlStatementDisplayRow): string {
  if (row.kind === 'Result') {
    return row.isNegative ? 'bg-badge-destructive' : 'bg-badge-success'
  }

  if (row.kind === 'Total') {
    return 'bg-muted'
  }

  return 'bg-card'
}

function labelCellClass(row: PnlStatementDisplayRow): string {
  return cn(
    'sticky left-0 z-10 border-b border-r border-border/60 px-4 py-2 text-left align-baseline',
    rowBackground(row),
    row.kind === 'Group' && 'font-semibold',
    row.kind === 'Result' && 'border-b-0',
  )
}

function numberCellClass(row: PnlStatementDisplayRow): string {
  return cn(
    'whitespace-nowrap border-b border-border/60 px-4 py-2 text-right tabular-nums',
    row.kind === 'Detail' && 'text-muted-foreground',
    row.kind === 'Result' && 'border-b-0',
  )
}

function deltaCellClass(row: PnlStatementDisplayRow): string {
  const base: string = 'whitespace-nowrap border-b border-border/60 px-4 py-2 text-right tabular-nums'

  if (row.kind === 'Result') {
    return cn(base, 'border-b-0')
  }

  if (row.effect === 'Favourable') {
    return cn(base, 'text-success')
  }

  if (row.effect === 'Unfavourable') {
    return cn(base, 'text-destructive')
  }

  return cn(base, row.kind === 'Detail' && 'text-muted-foreground')
}

function toggleLabel(row: PnlStatementDisplayRow): string {
  return isCollapsed(row.key)
    ? `Развернуть раздел «${row.label}»`
    : `Свернуть раздел «${row.label}»`
}
</script>

<template>
  <div
    class="overflow-x-auto"
    data-slot="pnl-statement-scroll"
  >
    <table
      class="w-full min-w-[860px] border-collapse text-sm"
      :aria-label="props.label"
      data-slot="pnl-statement-table"
    >
      <colgroup>
        <col class="w-[40%]">
        <col class="w-[14%]">
        <col class="w-[9%]">
        <col class="w-[14%]">
        <col class="w-[13%]">
        <col class="w-[8%]">
      </colgroup>
      <thead>
        <tr>
          <th
            scope="col"
            class="sticky left-0 z-10 border-b border-r border-border/60 bg-card px-4 pb-2 pt-2.5 text-left text-xs font-medium text-muted-foreground"
          >
            Статья
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-border px-4 pb-2 pt-2.5 text-right text-xs font-medium text-muted-foreground"
          >
            {{ props.periodLabel }}
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-border px-4 pb-2 pt-2.5 text-right text-xs font-medium text-muted-foreground"
          >
            % выручки
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-border px-4 pb-2 pt-2.5 text-right text-xs font-medium text-muted-foreground"
          >
            {{ props.previousLabel }}
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-border px-4 pb-2 pt-2.5 text-right text-xs font-medium text-muted-foreground"
          >
            Изм.
          </th>
          <th
            scope="col"
            class="whitespace-nowrap border-b border-border px-4 pb-2 pt-2.5 text-right text-xs font-medium text-muted-foreground"
          >
            Изм., %
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in visibleRows"
          :key="row.key"
          :class="rowClass(row)"
          :data-kind="row.kind.toLowerCase()"
          data-slot="pnl-statement-row"
        >
          <td :class="labelCellClass(row)">
            <span :class="cn('flex items-start gap-1.5', row.parentKey !== null && 'pl-6')">
              <button
                v-if="row.hasChildren"
                type="button"
                class="-ml-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-expanded="!isCollapsed(row.key)"
                :aria-label="toggleLabel(row)"
                data-slot="pnl-statement-toggle"
                @click="toggle(row.key)"
              >
                <ChevronDown
                  class="size-4 transition-transform"
                  :class="isCollapsed(row.key) ? '-rotate-90' : ''"
                />
              </button>
              <span class="min-w-0">
                <span class="block">
                  {{ row.label }}
                  <span
                    v-if="row.badge && !row.badgeHint"
                    class="ml-1 inline-flex items-center rounded-full border border-warning/40 bg-warning/10 px-1.5 py-0.5 align-middle text-[10px] font-semibold leading-none text-warning"
                    data-slot="pnl-statement-row-badge"
                  >{{ row.badge }}</span>
                  <TooltipProvider v-else-if="row.badge">
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <span
                          class="ml-1 inline-flex cursor-help items-center rounded-full border border-warning/40 bg-warning/10 px-1.5 py-0.5 align-middle text-[10px] font-semibold leading-none text-warning"
                          data-slot="pnl-statement-row-badge"
                        >{{ row.badge }}</span>
                      </TooltipTrigger>
                      <TooltipContent>{{ row.badgeHint }}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </span>
                <span
                  v-if="row.note"
                  class="mt-0.5 block text-xs font-normal text-muted-foreground"
                >
                  {{ row.note }}
                </span>
              </span>
            </span>
          </td>
          <td :class="numberCellClass(row)">
            {{ row.amountText }}
          </td>
          <td :class="numberCellClass(row)">
            {{ row.shareText }}
          </td>
          <td :class="numberCellClass(row)">
            {{ row.previousAmountText }}
          </td>
          <td
            :class="deltaCellClass(row)"
            data-slot="pnl-statement-delta"
          >
            {{ row.deltaText }}
          </td>
          <td
            :class="deltaCellClass(row)"
            data-slot="pnl-statement-delta-pct"
          >
            {{ row.deltaPercentText }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
