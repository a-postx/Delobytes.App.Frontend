<script setup lang="ts">
import { ref, computed, h } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Plus, Pencil, Trash2, Truck, Undo2 } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { StatusFilter } from '@/components/ui/status-filter'
import { SearchInput } from '@/components/ui/search-input'
import {
  DataGrid,
  DATA_GRID_PAGE_SIZES,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import SupplierFormDialog from '@/components/features/SupplierFormDialog.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import { toast } from 'vue-sonner'
import { SUPPLIER_SORT_KEYS, suppliersApi, isSupplierSortKey } from '@/services/api'
import type {
  SupplierItem,
  SupplierSortKey,
  SupplierStatusCounts,
  UpdateSupplierRequest,
} from '@/services/api'
import { useColumnVisibilityPreference } from '@/composables/useColumnVisibilityPreference'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useApiCall } from '@/composables/useApiCall'
import { useServerListQuery } from '@/composables/useServerListQuery'
import { useServerListGrid } from '@/composables/useServerListGrid'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'

const { canWrite } = useCurrentUser()

type StatusFilterValue = 'all' | 'active' | 'inactive'

const STATUS_FILTERS: readonly StatusFilterValue[] = ['active', 'all', 'inactive']

/**
 * Поиск, вкладка, страница и порядок живут в адресе: Back, ссылка и перезагрузка возвращают
 * ту же выборку, а сервер получает ровно те параметры, что видит пользователь.
 */
const list = useServerListQuery<StatusFilterValue, SupplierSortKey, SupplierItem, SupplierStatusCounts>({
  statuses: STATUS_FILTERS,
  defaultStatus: 'active',
  sorts: SUPPLIER_SORT_KEYS,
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
  }, signal) => suppliersApi.getAll({
    isActive: status === 'all' ? undefined : status === 'active',
    search: search ?? undefined,
    page,
    pageSize,
    sortBy: sort,
    sortDir: direction,
    includeCounts: true,
  }, signal),
  fallbackMessage: 'Не удалось загрузить поставщиков',
  initialCounts: { active: 0, inactive: 0, all: 0 },
})

const items: ComputedRef<SupplierItem[]> = list.items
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
    ? describeFailure(list.error.value, 'Не удалось загрузить поставщиков')
    : null,
)

const {
  paginationModel,
  sortingModel,
  handlePaginationChange,
  handleSortingChange,
} = useServerListGrid(list, isSupplierSortKey)

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference('delobytes.suppliers.columns')
const rowSelection = ref<RowSelectionState>({})

const filterOptions = computed(() => [
  { value: 'active', label: 'Активные', count: statusCounts.value.active },
  { value: 'all', label: 'Все', count: statusCounts.value.all },
  { value: 'inactive', label: 'Неактивные', count: statusCounts.value.inactive },
])

const createDialogOpen = ref<boolean>(false)
const editDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)
const restoreDialogOpen = ref<boolean>(false)

const editTarget = ref<SupplierItem | null>(null)
const deleteTarget = ref<SupplierItem | null>(null)
const restoreTarget = ref<SupplierItem | null>(null)
const isSaving = ref<boolean>(false)
const isDeleting = ref<boolean>(false)

const formatDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** id колонок, которые принимает меню видимости; заданы явно, чтобы совпадать с whitelist. */
const columns = computed<ColumnDef<SupplierItem, unknown>[]>(() => {
  const definitions: ColumnDef<SupplierItem, unknown>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      enableSorting: true,
      enableHiding: false,
      meta: { title: 'Название' },
      header: 'Название',
      cell: ({ row }) => h('div', { class: 'flex flex-col' }, [
        h('span', { class: 'font-medium' }, row.original.name),
        row.original.description
          ? h(
            'span',
            { class: 'text-xs text-muted-foreground mt-0.5 font-normal' },
            row.original.description,
          )
          : null,
      ]),
    },
    {
      id: 'inn',
      accessorKey: 'inn',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'ИНН' },
      header: 'ИНН',
      cell: ({ row }) => h(
        'span',
        { class: 'tabular-nums text-sm text-muted-foreground' },
        row.original.inn,
      ),
    },
    {
      id: 'phone',
      accessorFn: (item: SupplierItem) => item.phone ?? null,
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Телефон' },
      header: 'Телефон',
      cell: ({ row }) => h('span', { class: 'text-sm' }, row.original.phone || '—'),
    },
    {
      id: 'email',
      accessorFn: (item: SupplierItem) => item.email ?? null,
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Email' },
      header: 'Email',
      cell: ({ row }) => h('span', { class: 'text-sm' }, row.original.email || '—'),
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
        { variant: row.original.isActive ? 'success' : 'secondary' },
        () => (row.original.isActive ? 'Активен' : 'Неактивен'),
      ),
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Добавлен' },
      header: 'Добавлен',
      cell: ({ row }) => h(
        'span',
        { class: 'text-sm text-muted-foreground tabular-nums' },
        formatDate(row.original.createdAt),
      ),
    },
  ]

  /**
   * Колонка действий существует независимо от прав: в её заголовке живёт кнопка настройки
   * колонок, нужная и читателю, и редактору. Сами кнопки рисуются только при праве на запись.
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

const renderActions = (item: SupplierItem): unknown => {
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
    deactivateButton,
    restoreButton,
  ])
}


const { execute: updateSupplier } = useApiCall({
  fallbackMessage: 'Не удалось обновить поставщика',
})

const { execute: deleteSupplier } = useApiCall({
  fallbackMessage: 'Не удалось деактивировать поставщика',
})

const openCreate = (): void => {
  createDialogOpen.value = true
}

const openEdit = (item: SupplierItem): void => {
  editTarget.value = item
  editDialogOpen.value = true
}

const openDelete = (item: SupplierItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const openRestore = (item: SupplierItem): void => {
  restoreTarget.value = item
  restoreDialogOpen.value = true
}

const handleSupplierSaved = async (): Promise<void> => {
  await list.reload()
}

const handleDelete = async (): Promise<void> => {
  if (!deleteTarget.value) return
  isDeleting.value = true
  try {
    await deleteSupplier(() => suppliersApi.delete(deleteTarget.value!.id))
    toast.success('Поставщик деактивирован')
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
    const payload: UpdateSupplierRequest = {
      inn: restoreTarget.value.inn,
      name: restoreTarget.value.name,
      description: restoreTarget.value.description || undefined,
      phone: restoreTarget.value.phone || undefined,
      email: restoreTarget.value.email || undefined,
      isActive: true,
    }
    await updateSupplier(() => suppliersApi.update(restoreTarget.value!.id, payload))
    toast.success('Поставщик восстановлен')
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
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold flex items-center gap-2">
          <Truck class="size-5 text-primary" />
          Контрагенты
        </h1>
        <p class="text-sm text-muted-foreground">
          Справочник поставщиков и партнёров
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
        placeholder="Поиск по названию или ИНН"
        class="w-full sm:w-80"
      />
      <StatusFilter
        :model-value="statusFilter"
        :options="filterOptions"
        @update:model-value="setStatus"
      />
    </div>

    <!-- Ошибка загрузки перед гридом: иначе недоступный бэкенд читается как «поставщиков ещё нет» -->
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
            <Truck class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ isSearchActive ? 'Ничего не найдено' : 'Поставщики не добавлены' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="isSearchActive">
                Измените запрос или очистите поле поиска
              </template>
              <template v-else>
                {{ statusFilter === 'inactive' ? 'Нет неактивных поставщиков' : 'Добавьте первого поставщика' }}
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
            Добавить первого
          </Button>
        </div>
      </template>
    </DataGrid>

    <SupplierFormDialog
      v-model:open="createDialogOpen"
      :supplier="null"
      @saved="handleSupplierSaved"
    />

    <SupplierFormDialog
      v-model:open="editDialogOpen"
      :supplier="editTarget"
      @saved="handleSupplierSaved"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Деактивировать поставщика?"
      confirm-label="Деактивировать"
      :loading="isDeleting"
      variant="destructive"
      @confirm="handleDelete"
    >
      Поставщик "{{ deleteTarget?.name }}" будет деактивирован и скрыт из основного списка.
      Вы сможете восстановить его позже.
    </ConfirmActionDialog>

    <ConfirmActionDialog
      v-model:open="restoreDialogOpen"
      title="Восстановить поставщика?"
      confirm-label="Восстановить"
      :loading="isSaving"
      variant="success"
      @confirm="handleRestore"
    >
      Поставщик "{{ restoreTarget?.name }}" будет активирован и появится в основном списке.
    </ConfirmActionDialog>
  </div>
</template>

