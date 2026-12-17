<script setup lang="ts">
import { ref, computed, h } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Plus, Trash2, PackageOpen, Pencil, Undo2, Tag } from 'lucide-vue-next'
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
import ComponentCreateDialog from '@/components/features/ComponentCreateDialog.vue'
import ComponentEditDialog from '@/components/features/ComponentEditDialog.vue'
import ComponentPriceDialog from '@/components/features/ComponentPriceDialog.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import { toast } from 'vue-sonner'
import {
  COMPONENT_SORT_KEYS,
  componentsApi,
  isComponentSortKey,
} from '@/services/api'
import type {
  ComponentItem,
  ComponentSortKey,
  ComponentStatusCounts,
} from '@/services/api'
import type { ComponentCategory } from '@/types/bom'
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
import {
  componentCategoryLabel,
  componentUnitLabel,
} from '@/components/features/componentFormOptions'

const { canWrite } = useCurrentUser()
const { formatMoney } = useTenantMoney()

type StatusFilterValue = 'all' | 'active' | 'inactive'

const STATUS_FILTERS: readonly StatusFilterValue[] = ['active', 'all', 'inactive']

/**
 * Поиск, вкладка, страница и порядок живут в адресе: Back, ссылка и перезагрузка возвращают
 * ту же выборку, а сервер получает ровно те параметры, что видит пользователь.
 */
const list = useServerListQuery<StatusFilterValue, ComponentSortKey, ComponentItem, ComponentStatusCounts>({
  statuses: STATUS_FILTERS,
  defaultStatus: 'active',
  sorts: COMPONENT_SORT_KEYS,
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
  }, signal) => componentsApi.getAll({
    isActive: status === 'all' ? undefined : status === 'active',
    search: search ?? undefined,
    page,
    pageSize,
    sortBy: sort,
    sortDir: direction,
    includeCounts: true,
  }, signal),
  fallbackMessage: 'Не удалось загрузить компоненты',
  initialCounts: { active: 0, inactive: 0, all: 0 },
})

const items: ComputedRef<ComponentItem[]> = list.items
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
    ? describeFailure(list.error.value, 'Не удалось загрузить компоненты')
    : null,
)

const {
  paginationModel,
  sortingModel,
  handlePaginationChange,
  handleSortingChange,
} = useServerListGrid(list, isComponentSortKey)

const createDialogOpen = ref<boolean>(false)
const editDialogOpen = ref<boolean>(false)
const priceDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)
const restoreDialogOpen = ref<boolean>(false)

const editTarget = ref<ComponentItem | null>(null)
const priceTarget = ref<ComponentItem | null>(null)
const deleteTarget = ref<ComponentItem | null>(null)
const restoreTarget = ref<ComponentItem | null>(null)
const isSaving = ref<boolean>(false)
const isDeleting = ref<boolean>(false)

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference('delobytes.components.columns')
const rowSelection = ref<RowSelectionState>({})

/** Единая высота строки: до двух строк текста плюс отступы ячейки, чтобы список не «прыгал». */
const rowClassName = (): string => 'h-16'

const filterOptions = computed(() => [
  { value: 'active', label: 'Активные', count: statusCounts.value.active },
  { value: 'all', label: 'Все', count: statusCounts.value.all },
  { value: 'inactive', label: 'Неактивные', count: statusCounts.value.inactive },
])

const categoryBadgeVariant: Record<ComponentCategory, 'secondary' | 'warning' | 'success'> = {
  Material: 'secondary',
  Logistics: 'warning',
  Packaging: 'success',
}

const formatDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Количество вводится как есть: 150 шт, 0,25 кг — лишние нули не показываем. */
const formatQuantity = (value: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 }).format(value)

/** Введённая цена относится к введённому количеству, поэтому цена единицы — частное. */
const unitPriceOf = (price: { pricePerUnit: number; quantity: number }): number =>
  price.quantity > 0 ? price.pricePerUnit / price.quantity : 0

/** id колонок, которые принимает меню видимости; заданы явно, чтобы совпадать с whitelist. */
const columns = computed<ColumnDef<ComponentItem, unknown>[]>(() => {
  const definitions: ColumnDef<ComponentItem, unknown>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      enableSorting: true,
      enableHiding: false,
      meta: { title: 'Название' },
      header: 'Название',
      cell: ({ row }) => h(
        'span',
        {
          class: 'font-medium line-clamp-2',
          title: row.original.name,
        },
        row.original.name,
      ),
    },
    {
      id: 'unit',
      accessorKey: 'unit',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Единица' },
      header: 'Единица',
      cell: ({ row }) => h('span', { class: 'text-sm' }, componentUnitLabel(row.original.unit)),
    },
    {
      id: 'category',
      accessorKey: 'category',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Категория' },
      header: 'Категория',
      cell: ({ row }) => h(
        Badge,
        { variant: categoryBadgeVariant[row.original.category] ?? 'secondary' },
        () => componentCategoryLabel(row.original.category),
      ),
    },
    {
      id: 'supplier',
      accessorFn: (item: ComponentItem) => item.activePrice?.supplierName ?? null,
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Поставщик' },
      header: 'Поставщик',
      cell: ({ row }) => {
        const supplierName: string | undefined = row.original.activePrice?.supplierName
        const supplierLabel: string = row.original.activePrice?.supplierShortName || supplierName || ''
        return h(
          'span',
          {
            class: 'text-sm line-clamp-2',
            title: supplierName,
          },
          supplierLabel || '—',
        )
      },
    },
    {
      id: 'quantity',
      accessorFn: (item: ComponentItem) => item.activePrice?.quantity ?? null,
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Количество' },
      header: 'Количество',
      cell: ({ row }) => h(
        'div',
        { class: 'text-right tabular-nums' },
        row.original.activePrice ? formatQuantity(row.original.activePrice.quantity) : '—',
      ),
    },
    {
      id: 'price',
      accessorFn: (item: ComponentItem) => item.activePrice?.pricePerUnit ?? null,
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Цена за количество' },
      header: 'Цена за количество',
      cell: ({ row }) => h(
        'div',
        { class: 'text-right tabular-nums' },
        formatMoney(row.original.activePrice?.pricePerUnit ?? 0),
      ),
    },
    {
      id: 'unitPrice',
      accessorFn: (item: ComponentItem) => (item.activePrice ? unitPriceOf(item.activePrice) : null),
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Цена за ед.' },
      header: 'Цена за ед.',
      cell: ({ row }) => h(
        'div',
        { class: 'text-right tabular-nums text-muted-foreground' },
        row.original.activePrice ? formatMoney(unitPriceOf(row.original.activePrice)) : '—',
      ),
    },
    {
      id: 'validFrom',
      accessorFn: (item: ComponentItem) => item.activePrice?.validFrom ?? null,
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Действует с' },
      header: 'Действует с',
      cell: ({ row }) => h(
        'span',
        { class: 'text-sm text-muted-foreground tabular-nums' },
        row.original.activePrice ? formatIsoDateOnly(row.original.activePrice.validFrom) : '—',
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

const renderActions = (item: ComponentItem): unknown => {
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

  const priceButton = item.isActive
    ? h(
      Button,
      {
        variant: 'ghost',
        size: 'icon-sm',
        title: 'Новая цена',
        onClick: () => openNewPrice(item),
      },
      () => h(Tag, { class: 'size-4' }),
    )
    : null

  const deleteButton = item.isActive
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
    priceButton,
    deleteButton,
    restoreButton,
  ])
}

const { execute: deleteComponent } = useApiCall({
  fallbackMessage: 'Не удалось деактивировать компонент',
})

const { execute: restoreComponent } = useApiCall({
  fallbackMessage: 'Не удалось восстановить компонент',
})

const openCreate = (): void => {
  createDialogOpen.value = true
}

const openEdit = (item: ComponentItem): void => {
  editTarget.value = item
  editDialogOpen.value = true
}

const openNewPrice = (item: ComponentItem): void => {
  priceTarget.value = item
  priceDialogOpen.value = true
}

const openDelete = (item: ComponentItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const openRestore = (item: ComponentItem): void => {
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
    await deleteComponent(() => componentsApi.delete(deleteTarget.value!.id))
    toast.success('Компонент деактивирован')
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
    await restoreComponent(() => componentsApi.restore(restoreTarget.value!.id))
    toast.success('Компонент восстановлен')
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
          <PackageOpen class="size-5 text-primary" />
          Компоненты
        </h1>
        <p class="text-sm text-muted-foreground">
          Справочник материалов и компонентов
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

    <!-- Ошибка загрузки перед гридом: иначе недоступный бэкенд читается как «компонентов ещё нет» -->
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
      :get-row-class-name="rowClassName"
      actions-column-id="actions"
      @update:pagination="handlePaginationChange"
      @update:sorting="handleSortingChange"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <div class="size-12 rounded-full bg-muted flex items-center justify-center">
            <PackageOpen class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ isSearchActive ? 'Ничего не найдено' : 'Компоненты не добавлены' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="isSearchActive">
                Измените запрос или очистите поле поиска
              </template>
              <template v-else>
                {{ statusFilter === 'inactive' ? 'Нет неактивных компонентов' : 'Добавьте первый компонент' }}
              </template>
            </p>
          </div>
          <div
            v-if="canWrite && statusFilter !== 'inactive' && !isSearchActive"
            class="flex flex-col sm:flex-row gap-2 mt-2"
          >
            <Button
              variant="outline"
              class="gap-2"
              @click="openCreate"
            >
              <Plus class="size-4" />
              Добавить первый
            </Button>
          </div>
        </div>
      </template>
    </DataGrid>

    <ComponentCreateDialog
      v-model:open="createDialogOpen"
      @saved="handleDialogSaved"
    />

    <ComponentEditDialog
      v-model:open="editDialogOpen"
      :component="editTarget"
      @saved="handleDialogSaved"
    />

    <ComponentPriceDialog
      v-model:open="priceDialogOpen"
      :component="priceTarget"
      @saved="handleDialogSaved"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Деактивировать компонент?"
      confirm-label="Деактивировать"
      :loading="isDeleting"
      variant="destructive"
      @confirm="handleDelete"
    >
      Компонент "{{ deleteTarget?.name }}" будет деактивирован и скрыт из основного списка.
      Вы сможете восстановить его позже.
    </ConfirmActionDialog>

    <ConfirmActionDialog
      v-model:open="restoreDialogOpen"
      title="Восстановить компонент?"
      confirm-label="Восстановить"
      :loading="isSaving"
      variant="success"
      @confirm="handleRestore"
    >
      Компонент "{{ restoreTarget?.name }}" снова станет активным вместе с его последней ценой.
    </ConfirmActionDialog>
  </div>
</template>

