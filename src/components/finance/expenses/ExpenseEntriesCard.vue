<script setup lang="ts">
import { computed, h, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Pencil, Plus, Trash2, Wallet } from 'lucide-vue-next'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataGrid } from '@/components/ui/data-grid'
import type {
  ColumnDef,
  DataGridPaginationState,
  RowSelectionState,
  SortingState,
  VisibilityState,
} from '@/components/ui/data-grid'
import { useColumnVisibilityPreference } from '@/composables/useColumnVisibilityPreference'
import type { PnlExpenseEntry, PnlExpenseSource } from '@/types/financeExpenses'
import { formatMoney, formatRangeLabel } from '@/utils/financeFormat'

interface Props {
  entries: PnlExpenseEntry[]
  totalCount: number
  pagination: DataGridPaginationState
  channelNames: Map<string, string>
  loading: boolean
  isRefetching: boolean
  error: string | null
  canWrite: boolean
}

interface SourceMeta {
  label: string
  variant: 'secondary' | 'marketplace-wb' | 'marketplace-oz'
}

const SOURCE_META: Record<PnlExpenseSource, SourceMeta> = {
  Manual: { label: 'Вручную', variant: 'secondary' },
  WbReport: { label: 'Wildberries', variant: 'marketplace-wb' },
  OzonAccrual: { label: 'Ozon', variant: 'marketplace-oz' },
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'edit', entry: PnlExpenseEntry): void
  (event: 'delete', entry: PnlExpenseEntry): void
  (event: 'create'): void
  (event: 'retry'): void
  (event: 'update:pagination', value: DataGridPaginationState): void
}>()

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference(
  'delobytes.finance.expenses.columns',
)
const rowSelection: Ref<RowSelectionState> = ref<RowSelectionState>({})
const sorting: Ref<SortingState> = ref<SortingState>([])

const hasEditableEntries: ComputedRef<boolean> = computed<boolean>(() =>
  props.entries.some(isManualExpense),
)

const actionsColumnId: ComputedRef<string | undefined> = computed<string | undefined>(() =>
  props.canWrite && hasEditableEntries.value ? 'actions' : undefined,
)

function isManualExpense(entry: PnlExpenseEntry): boolean {
  return entry.source === 'Manual'
}

function sourceMeta(source: PnlExpenseSource): SourceMeta {
  return SOURCE_META[source] ?? { label: source, variant: 'secondary' }
}

function channelLabel(channelId: string | null): string {
  if (channelId === null) {
    return 'Без канала'
  }
  return props.channelNames.get(channelId) ?? 'Канал'
}

const columns: ComputedRef<ColumnDef<PnlExpenseEntry, unknown>[]> = computed<
  ColumnDef<PnlExpenseEntry, unknown>[]
>(() => {
  const definitions: ColumnDef<PnlExpenseEntry, unknown>[] = [
    {
      id: 'category',
      accessorKey: 'categoryName',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Категория' },
      header: 'Категория',
      cell: ({ row }) => {
        const meta: SourceMeta = sourceMeta(row.original.source)
        return h('div', { class: 'flex flex-col items-start gap-1.5' }, [
          h('span', { class: 'font-medium' }, row.original.categoryName),
          h(Badge, { variant: meta.variant }, () => meta.label),
        ])
      },
    },
    {
      id: 'period',
      accessorKey: 'periodFrom',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Период' },
      header: 'Период',
      cell: ({ row }) => h(
        'span',
        { class: 'whitespace-nowrap tabular-nums text-muted-foreground' },
        formatRangeLabel(row.original.periodFrom, row.original.periodTo),
      ),
    },
    {
      id: 'amount',
      accessorKey: 'amount',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Сумма' },
      header: () => h('span', { class: 'block w-full text-right' }, 'Сумма'),
      cell: ({ row }) => {
        const children = [
          h('span', { class: 'font-semibold tabular-nums' }, formatMoney(row.original.amount, row.original.currency)),
        ]
        if (row.original.amountInRange !== row.original.amount) {
          children.push(h(
            'span',
            { class: 'text-xs tabular-nums text-muted-foreground' },
            `в периоде: ${formatMoney(row.original.amountInRange, row.original.currency)}`,
          ))
        }
        return h('div', { class: 'flex flex-col items-end gap-0.5' }, children)
      },
    },
    {
      id: 'unitNumber',
      accessorKey: 'unitNumber',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'ID кампании / начисления' },
      header: 'ID кампании / начисления',
      cell: ({ row }) => h(
        'span',
        { class: 'whitespace-nowrap tabular-nums text-muted-foreground' },
        row.original.unitNumber || '—',
      ),
    },
    {
      id: 'channel',
      accessorFn: (entry: PnlExpenseEntry) => channelLabel(entry.channelId),
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Канал' },
      header: 'Канал',
      cell: ({ row }) => h(
        'span',
        { class: 'whitespace-nowrap text-muted-foreground' },
        channelLabel(row.original.channelId),
      ),
    },
    {
      id: 'description',
      accessorKey: 'description',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Комментарий' },
      header: 'Комментарий',
      cell: ({ row }) => h(
        'span',
        { class: 'block max-w-[280px] break-words text-muted-foreground' },
        row.original.description || '—',
      ),
    },
  ]

  if (props.canWrite && hasEditableEntries.value) {
    definitions.push({
      id: 'actions',
      header: '',
      enableSorting: false,
      enableHiding: false,
      meta: { title: 'Действия' },
      cell: ({ row }) => {
        if (!isManualExpense(row.original)) {
          return null
        }
        return h('div', { class: 'flex items-center justify-end gap-1' }, [
          h(Button, {
            variant: 'ghost',
            size: 'icon-sm',
            title: 'Редактировать',
            'aria-label': 'Редактировать расход',
            onClick: () => emit('edit', row.original),
          }, () => h(Pencil, { class: 'size-4' })),
          h(Button, {
            variant: 'ghost',
            size: 'icon-sm',
            title: 'Удалить',
            'aria-label': 'Удалить расход',
            onClick: () => emit('delete', row.original),
          }, () => h(Trash2, { class: 'size-4 text-destructive' })),
        ])
      },
    })
  }

  return definitions
})
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <h2 class="text-lg font-semibold">
        Записи
      </h2>
      <p class="text-sm text-muted-foreground">
        Расходы, попавшие в выбранный период
      </p>
    </div>

    <ErrorState
      v-if="props.error"
      variant="embedded"
      title="Не удалось загрузить расходы"
      :description="props.error"
      retry-label="Повторить"
      @retry="emit('retry')"
    />

    <DataGrid
      v-else
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      v-model:sorting="sorting"
      :data="props.entries"
      :columns="columns"
      :total-count="props.totalCount"
      :pagination="props.pagination"
      :is-loading="props.loading"
      :aria-busy="props.isRefetching"
      :selectable="false"
      :actions-column-id="actionsColumnId"
      @update:pagination="emit('update:pagination', $event)"
    >
      <template #empty>
        <div class="flex flex-col items-center gap-3 text-center">
          <span class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Wallet class="size-5" />
          </span>
          <div class="flex max-w-md flex-col gap-1">
            <h3 class="text-base font-semibold">
              За выбранный период расходов нет
            </h3>
            <p class="text-sm text-muted-foreground">
              Добавьте ручной расход или измените период и канал. Импортированные расходы
              маркетплейсов появятся здесь после загрузки финансовых отчётов.
            </p>
          </div>
          <Button
            v-if="props.canWrite"
            size="sm"
            variant="outline"
            class="mt-1"
            @click="emit('create')"
          >
            <Plus class="size-3.5" />
            Добавить расход
          </Button>
        </div>
      </template>
    </DataGrid>
  </section>
</template>
