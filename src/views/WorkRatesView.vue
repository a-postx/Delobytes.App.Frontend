<script setup lang="ts">
import { ref, computed, h } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Plus, Trash2, Hammer, Undo2, Pencil, Tag } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilter } from '@/components/ui/status-filter'
import {
  DataGrid,
  DATA_GRID_PAGE_SIZES,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import WorkRateFormDialog from '@/components/features/WorkRateFormDialog.vue'
import WorkRateVersionDialog from '@/components/features/WorkRateVersionDialog.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import { toast } from 'vue-sonner'
import { WORK_RATE_SORT_KEYS, workRatesApi, isWorkRateSortKey } from '@/services/api'
import type {
  WorkRateItem,
  WorkRateSortKey,
  WorkRateStatusCounts,
  UpdateWorkRateRequest,
} from '@/services/api'
import { useColumnVisibilityPreference } from '@/composables/useColumnVisibilityPreference'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useApiCall } from '@/composables/useApiCall'
import { useServerListQuery } from '@/composables/useServerListQuery'
import { useServerListGrid } from '@/composables/useServerListGrid'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { formatIsoDateOnly } from '@/utils/format'

const { canWrite } = useCurrentUser()
const { formatMoney } = useTenantMoney()

type StatusFilterValue = 'all' | 'active' | 'inactive'

const STATUS_FILTERS: readonly StatusFilterValue[] = ['active', 'all', 'inactive']

/**
 * Поиск, вкладка, страница и порядок живут в адресе: Back, ссылка и перезагрузка возвращают
 * ту же выборку, а сервер получает ровно те параметры, что видит пользователь.
 */
const list = useServerListQuery<StatusFilterValue, WorkRateSortKey, WorkRateItem, WorkRateStatusCounts>({
  statuses: STATUS_FILTERS,
  defaultStatus: 'active',
  sorts: WORK_RATE_SORT_KEYS,
  defaultSort: 'name',
  defaultDirection: 'asc',
  pageSizes: DATA_GRID_PAGE_SIZES,
  defaultPageSize: 25,
  fetchPage: ({
    status,
    search,
    page,
    pageSize,
    sort,
    direction,
  }, signal) => workRatesApi.getAll({
    isActive: status === 'all' ? undefined : status === 'active',
    search: search ?? undefined,
    page,
    pageSize,
    sortBy: sort,
    sortDir: direction,
    includeCounts: true,
  }, signal),
  fallbackMessage: 'Не удалось загрузить ставки работ',
  initialCounts: { active: 0, inactive: 0, all: 0 },
})

const items: ComputedRef<WorkRateItem[]> = list.items
const totalCount = list.totalCount
const statusCounts = list.statusCounts
const isLoading = list.isInitialLoading
const isRefetching = list.isRefetching
const statusFilter = list.status
const searchInput = list.searchInput
const setStatus = list.setStatus
const isSearchActive = computed<boolean>(() => list.search.value !== null)

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  list.error.value
    ? describeFailure(list.error.value, 'Не удалось загрузить ставки работ')
    : null,
)

const {
  paginationModel,
  sortingModel,
  handlePaginationChange,
  handleSortingChange,
} = useServerListGrid(list, isWorkRateSortKey)

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference('delobytes.work-rates.columns')
const rowSelection = ref<RowSelectionState>({})

const filterOptions = computed(() => [
  { value: 'active', label: 'Активные', count: statusCounts.value.active },
  { value: 'all', label: 'Все', count: statusCounts.value.all },
  { value: 'inactive', label: 'Неактивные', count: statusCounts.value.inactive },
])

const createDialogOpen = ref<boolean>(false)
const editDialogOpen = ref<boolean>(false)
const priceDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)
const restoreDialogOpen = ref<boolean>(false)

const editTarget = ref<WorkRateItem | null>(null)
const priceTarget = ref<WorkRateItem | null>(null)
const deleteTarget = ref<WorkRateItem | null>(null)
const restoreTarget = ref<WorkRateItem | null>(null)
const isSaving = ref<boolean>(false)
const isDeleting = ref<boolean>(false)

const formatDate = (d: string): string =>
  new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

const wageOf = (item: WorkRateItem): number => item.activeVersion?.dailyWage ?? 0

const validFromOf = (item: WorkRateItem): string => item.activeVersion?.validFrom ?? ''

const columns = computed<ColumnDef<WorkRateItem, unknown>[]>(() => {
  const definitions: ColumnDef<WorkRateItem, unknown>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      enableSorting: true,
      enableHiding: false,
      meta: { title: 'Название' },
      header: 'Название',
      cell: ({ row }) => h('span', { class: 'font-medium' }, row.original.name),
    },
    {
      id: 'dailyWage',
      accessorFn: (item: WorkRateItem) => wageOf(item),
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Дневная ставка' },
      header: 'Дневная ставка',
      cell: ({ row }) => h(
        'div',
        { class: 'text-right tabular-nums' },
        formatMoney(wageOf(row.original)),
      ),
    },
    {
      id: 'validFrom',
      accessorFn: (item: WorkRateItem) => validFromOf(item) || null,
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Действует с' },
      header: 'Действует с',
      cell: ({ row }) => h(
        'span',
        { class: 'tabular-nums text-muted-foreground' },
        validFromOf(row.original) ? formatIsoDateOnly(validFromOf(row.original)) : '—',
      ),
    },
    {
      id: 'status',
      accessorKey: 'isActive',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Статус' },
      header: 'Статус',
      cell: ({ row }) => h(
        Badge,
        { variant: row.original.isActive ? 'success' : 'warning' },
        () => (row.original.isActive ? 'Активна' : 'Неактивна'),
      ),
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Добавлена' },
      header: 'Добавлена',
      cell: ({ row }) => h(
        'span',
        { class: 'text-sm text-muted-foreground tabular-nums' },
        formatDate(row.original.createdAt),
      ),
    },
  ]

  /**
   * Колонка действий существует независимо от прав: в её заголовке живёт кнопка настройки
   * колонок, нужная и читателю, и редактору.
   */
  definitions.push({
    id: 'actions',
    enableSorting: false,
    enableHiding: false,
    meta: { title: 'Действия' },
    header: () => h('span', { class: 'sr-only' }, 'Действия'),
    cell: ({ row }) => (canWrite.value ? renderActions(row.original) : null),
  })

  return definitions
})

const renderActions = (item: WorkRateItem): unknown => {
  const editButton = h(
    Button,
    {
      variant: 'ghost',
      size: 'icon-sm',
      title: 'Редактировать',
      onClick: () => openEdit(item),
    },
    () => h(Pencil, { class: 'size-4' }),
  )

  const newVersionButton = item.isActive
    ? h(
      Button,
      {
        variant: 'ghost',
        size: 'icon-sm',
        title: 'Новая ставка',
        onClick: () => openNewVersion(item),
      },
      () => h(Tag, { class: 'size-4' }),
    )
    : null

  const deactivateButton = item.isActive
    ? h(
      Button,
      {
        variant: 'ghost',
        size: 'icon-sm',
        title: 'Деактивировать',
        onClick: () => openDelete(item),
      },
      () => h(Trash2, { class: 'size-4 text-destructive' }),
    )
    : null

  const restoreButton = item.isActive
    ? null
    : h(
      Button,
      {
        variant: 'ghost',
        size: 'icon-sm',
        title: 'Восстановить',
        onClick: () => openRestore(item),
      },
      () => h(Undo2, { class: 'size-4 text-success' }),
    )

  return h('div', { class: 'flex items-center justify-end gap-1' }, [
    editButton,
    newVersionButton,
    deactivateButton,
    restoreButton,
  ])
}

const { execute: deleteWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось деактивировать ставку работ',
})

const { execute: updateWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось обновить ставку работ',
})

const openCreate = (): void => {
  createDialogOpen.value = true
}

const openEdit = (item: WorkRateItem): void => {
  editTarget.value = item
  editDialogOpen.value = true
}

const openNewVersion = (item: WorkRateItem): void => {
  priceTarget.value = item
  priceDialogOpen.value = true
}

const openDelete = (item: WorkRateItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const openRestore = (item: WorkRateItem): void => {
  restoreTarget.value = item
  restoreDialogOpen.value = true
}

const handleDialogSaved = async (): Promise<void> => {
  await list.reload()
}

const handleDelete = async (): Promise<void> => {
  if (!deleteTarget.value) return
  isDeleting.value = true
  try {
    await deleteWorkRate(() => workRatesApi.delete(deleteTarget.value!.id))
    toast.success('Ставка работ деактивирована')
    deleteDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isDeleting.value = false
  }
}

const handleRestore = async (): Promise<void> => {
  if (!restoreTarget.value) return
  isSaving.value = true
  try {
    const payload: UpdateWorkRateRequest = {
      name: restoreTarget.value.name,
      isActive: true,
    }
    await updateWorkRate(() => workRatesApi.update(restoreTarget.value!.id, payload))
    toast.success('Ставка работ восстановлена')
    restoreDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold flex items-center gap-2">
          <Hammer class="size-5 text-primary" />
          Ставки работ
        </h1>
        <p class="text-sm text-muted-foreground">
          Ставки оплаты труда за сборку и упаковку
        </p>
      </div>
      <Button
        v-if="canWrite"
        class="gap-2"
        @click="openCreate"
      >
        <Plus class="size-4" />
        Добавить
      </Button>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <SearchInput
        v-model="searchInput"
        placeholder="Поиск по названию"
        class="w-full sm:w-80"
      />
      <StatusFilter
        :model-value="statusFilter"
        :options="filterOptions"
        @update:model-value="setStatus"
      />
    </div>

    <!-- Ошибка загрузки перед гридом: иначе недоступный бэкенд читается как пустой справочник -->
    <ErrorState
      v-if="failureCopy && items.length === 0"
      variant="embedded"
      :title="failureCopy.title"
      :description="failureCopy.description"
      retry-label="Повторить"
      @retry="list.refresh"
    />

    <DataGrid
      v-else
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      :pagination="paginationModel"
      :sorting="sortingModel"
      :data="items"
      :columns="columns"
      :total-count="totalCount"
      :is-loading="isLoading"
      :aria-busy="isRefetching"
      :selectable="false"
      actions-column-id="actions"
      @update:pagination="handlePaginationChange"
      @update:sorting="handleSortingChange"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <div class="size-12 rounded-full bg-muted flex items-center justify-center">
            <Hammer class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ isSearchActive ? 'Ничего не найдено' : 'Ставки работ не добавлены' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="isSearchActive">
                Измените запрос или очистите поле поиска
              </template>
              <template v-else>
                {{ statusFilter === 'inactive' ? 'Нет неактивных ставок работ' : 'Добавьте первую ставку' }}
              </template>
            </p>
          </div>
          <Button
            v-if="canWrite && statusFilter !== 'inactive' && !isSearchActive"
            variant="outline"
            class="gap-2 mt-2"
            @click="openCreate"
          >
            <Plus class="size-4" />
            Добавить первую
          </Button>
        </div>
      </template>
    </DataGrid>

    <WorkRateFormDialog
      v-model:open="createDialogOpen"
      :rate="null"
      @saved="handleDialogSaved"
    />

    <WorkRateFormDialog
      v-model:open="editDialogOpen"
      :rate="editTarget"
      @saved="handleDialogSaved"
    />

    <WorkRateVersionDialog
      v-model:open="priceDialogOpen"
      :rate="priceTarget"
      @saved="handleDialogSaved"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Деактивировать ставку работ"
      confirm-label="Деактивировать"
      loading-label="Деактивация..."
      :loading="isDeleting"
      variant="destructive"
      @confirm="handleDelete"
    >
      Вы уверены, что хотите деактивировать ставку «{{ deleteTarget?.name }}»?
      Запись останется в системе для исторических расчётов, но будет помечена как неактивная.
    </ConfirmActionDialog>

    <ConfirmActionDialog
      v-model:open="restoreDialogOpen"
      title="Восстановить ставку работ"
      confirm-label="Восстановить"
      loading-label="Восстановление..."
      :loading="isSaving"
      variant="success"
      @confirm="handleRestore"
    >
      Вы уверены, что хотите восстановить ставку «{{ restoreTarget?.name }}»?
      Запись станет активной.
    </ConfirmActionDialog>
  </div>
</template>

