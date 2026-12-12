<script setup lang="ts">
import { ref, computed, watch, h } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus, Trash2, Hammer, Undo2, Pencil, Tag, X } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialogRoot,
  AlertDialogPortal,
} from 'reka-ui'
import {
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { SearchInput } from '@/components/ui/search-input'
import { StatusFilter } from '@/components/ui/status-filter'
import {
  DataGrid,
  DATA_GRID_PAGE_SIZES,
  type ColumnDef,
  type DataGridPaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import { toast } from 'vue-sonner'
import { WORK_RATE_SORT_KEYS, workRatesApi, isWorkRateSortKey } from '@/services/api'
import type {
  WorkRateItem,
  WorkRateSortKey,
  WorkRateStatusCounts,
  CreateWorkRateRequest,
  UpdateWorkRateRequest,
  CreateWorkRateVersionRequest,
} from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useTenantToday } from '@/composables/useTenantToday'
import { useApiCall } from '@/composables/useApiCall'
import { useServerListQuery } from '@/composables/useServerListQuery'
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
  }) => workRatesApi.getAll({
    isActive: status === 'all' ? undefined : status === 'active',
    search: search ?? undefined,
    page,
    pageSize,
    sortBy: sort,
    sortDir: direction,
    includeCounts: true,
  }),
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

/**
 * Грид читает состояние из адреса и пишет изменения обратно в query: своей копии страницы
 * и порядка у него нет, иначе Back показал бы не то, что записано в адресе.
 */
const paginationModel = computed<DataGridPaginationState>(() => ({
  pageIndex: list.page.value - 1,
  pageSize: list.pageSize.value,
}))

const sortingModel = computed<SortingState>(() => [
  { id: list.sort.value, desc: list.direction.value === 'desc' },
])

const handlePaginationChange = (next: DataGridPaginationState): void => {
  list.setPage(next.pageIndex + 1, next.pageSize)
}

/** Сортировать можно только по белому списку полей сервера, остальное — не запрос, а клик мимо. */
const handleSortingChange = (next: SortingState): void => {
  const first = next[0]
  if (first === undefined || !isWorkRateSortKey(first.id)) {
    return
  }
  list.setSort(first.id, first.desc ? 'desc' : 'asc')
}

const columnVisibility = ref<VisibilityState>({})
const rowSelection = ref<RowSelectionState>({})

const COLUMN_VISIBILITY_KEY = 'delobytes.work-rates.columns'

const readStoredColumnVisibility = (): VisibilityState => {
  try {
    const raw = localStorage.getItem(COLUMN_VISIBILITY_KEY)
    if (!raw) {
      return {}
    }
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    return parsed as VisibilityState
  } catch {
    // Повреждённое значение в хранилище не должно ломать страницу: откатываемся к умолчаниям.
    return {}
  }
}

columnVisibility.value = readStoredColumnVisibility()

watch(columnVisibility, (value: VisibilityState) => {
  localStorage.setItem(COLUMN_VISIBILITY_KEY, JSON.stringify(value))
}, { deep: true })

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

const { todayIso } = useTenantToday()

const today = (): string => todayIso()

const form = ref({ name: '', dailyWage: 0, validFrom: '' })

const editForm = ref({ name: '' })

const versionForm = ref({ dailyWage: 0, validFrom: today() })

const isVersionDateInPast = computed<boolean>(() => {
  if (!versionForm.value.validFrom) return false
  return versionForm.value.validFrom < today()
})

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

const { execute: createWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось создать ставку работ',
})

const { execute: deleteWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось деактивировать ставку работ',
})

const { execute: updateWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось обновить ставку работ',
})

const { execute: addWorkRateVersion } = useApiCall({
  fallbackMessage: 'Не удалось добавить новую ставку',
})

const openCreate = (): void => {
  form.value = { name: '', dailyWage: 0, validFrom: today() }
  createDialogOpen.value = true
}

const openEdit = (item: WorkRateItem): void => {
  editTarget.value = item
  editForm.value = { name: item.name }
  editDialogOpen.value = true
}

const openNewVersion = (item: WorkRateItem): void => {
  priceTarget.value = item
  versionForm.value = {
    dailyWage: item.activeVersion?.dailyWage ?? 0,
    validFrom: today(),
  }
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

const handleCreate = async (): Promise<void> => {
  if (!form.value.name.trim()) { toast.error('Введите название'); return }
  if (!form.value.validFrom) { toast.error('Укажите дату начала действия'); return }
  isSaving.value = true
  try {
    const payload: CreateWorkRateRequest = {
      name: form.value.name.trim(),
      dailyWage: Number(form.value.dailyWage),
      validFrom: form.value.validFrom,
    }
    await createWorkRate(() => workRatesApi.create(payload))
    toast.success('Ставка работ добавлена')
    createDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const handleUpdate = async (): Promise<void> => {
  if (!editTarget.value) return
  if (!editForm.value.name.trim()) {
    toast.error('Введите название')
    return
  }
  isSaving.value = true
  try {
    const payload: UpdateWorkRateRequest = {
      name: editForm.value.name.trim(),
      isActive: editTarget.value.isActive,
    }
    await updateWorkRate(() => workRatesApi.update(editTarget.value!.id, payload))
    toast.success('Ставка работ обновлена')
    editDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const handleCreateVersion = async (): Promise<void> => {
  if (!priceTarget.value) return
  if (Number(versionForm.value.dailyWage) <= 0) {
    toast.error('Укажите ставку больше нуля')
    return
  }
  if (!versionForm.value.validFrom) {
    toast.error('Укажите дату начала действия')
    return
  }
  isSaving.value = true
  try {
    const payload: CreateWorkRateVersionRequest = {
      dailyWage: Number(versionForm.value.dailyWage),
      validFrom: versionForm.value.validFrom,
    }
    await addWorkRateVersion(() => workRatesApi.createVersion(priceTarget.value!.id, payload))
    toast.success('Новая ставка добавлена')
    priceDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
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

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'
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

    <!-- Create Dialog -->
    <DialogRoot v-model:open="createDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-center justify-between mb-4">
            <DialogTitle class="text-lg font-semibold">
              Добавить ставку работ
            </DialogTitle>
            <DialogClose as-child>
              <button class="p-1 hover:bg-muted rounded-md transition-colors">
                <X class="size-4" />
              </button>
            </DialogClose>
          </div>

          <DialogDescription class="text-sm text-muted-foreground mb-4">
            Создайте ставку оплаты труда, которая действует с определённой даты.
          </DialogDescription>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label for="create-name">Название</Label>
              <Input
                id="create-name"
                v-model="form.name"
                placeholder=""
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-wage">Дневная ставка (руб.)</Label>
              <Input
                id="create-wage"
                v-model.number="form.dailyWage"
                type="number"
                step="0.01"
                min="0"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-validFrom">Действует с</Label>
              <Input
                id="create-validFrom"
                v-model="form.validFrom"
                type="date"
                :class="inputClass"
              />
            </div>

            <div class="flex gap-2 mt-2">
              <Button
                :disabled="isSaving"
                class="flex-1"
                @click="handleCreate"
              >
                <Spinner
                  v-if="isSaving"
                  class="size-4 mr-2"
                />
                {{ isSaving ? 'Создание...' : 'Создать' }}
              </Button>
              <DialogClose as-child>
                <Button
                  variant="outline"
                  :disabled="isSaving"
                >
                  Отмена
                </Button>
              </DialogClose>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Edit Dialog -->
    <DialogRoot v-model:open="editDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-center justify-between mb-4">
            <DialogTitle class="text-lg font-semibold">
              Редактировать ставку работ
            </DialogTitle>
            <DialogClose as-child>
              <button class="p-1 hover:bg-muted rounded-md transition-colors">
                <X class="size-4" />
              </button>
            </DialogClose>
          </div>

          <DialogDescription class="text-sm text-muted-foreground mb-4">
            Укажите новое название.
          </DialogDescription>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label for="edit-name">Название</Label>
              <Input
                id="edit-name"
                v-model="editForm.name"
                placeholder=""
                :class="inputClass"
              />
            </div>

            <div class="flex gap-2 mt-2">
              <Button
                :disabled="isSaving"
                class="flex-1"
                @click="handleUpdate"
              >
                <Spinner
                  v-if="isSaving"
                  class="size-4 mr-2"
                />
                {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
              </Button>
              <DialogClose as-child>
                <Button
                  variant="outline"
                  :disabled="isSaving"
                >
                  Отмена
                </Button>
              </DialogClose>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- New Version Dialog -->
    <DialogRoot v-model:open="priceDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-center justify-between mb-4">
            <DialogTitle class="text-lg font-semibold">
              Новая ставка
            </DialogTitle>
            <DialogClose as-child>
              <button class="p-1 hover:bg-muted rounded-md transition-colors">
                <X class="size-4" />
              </button>
            </DialogClose>
          </div>

          <DialogDescription class="text-sm text-muted-foreground mb-4">
            Ставка «{{ priceTarget?.name }}»: новая дневная ставка будет действовать с указанной даты, прежняя версия закроется.
          </DialogDescription>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label for="version-wage">Дневная ставка (руб.)</Label>
              <Input
                id="version-wage"
                v-model.number="versionForm.dailyWage"
                type="number"
                step="0.01"
                min="0"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="version-validFrom">Действует с</Label>
              <Input
                id="version-validFrom"
                v-model="versionForm.validFrom"
                type="date"
                :class="inputClass"
              />
              <p
                v-if="isVersionDateInPast"
                class="text-xs text-warning mt-1"
              >
                Дата в прошлом изменит стоимость работ в прошлых расчётах
              </p>
            </div>

            <div class="flex gap-2 mt-2">
              <Button
                :disabled="isSaving"
                class="flex-1"
                @click="handleCreateVersion"
              >
                <Spinner
                  v-if="isSaving"
                  class="size-4 mr-2"
                />
                {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
              </Button>
              <DialogClose as-child>
                <Button
                  variant="outline"
                  :disabled="isSaving"
                >
                  Отмена
                </Button>
              </DialogClose>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Delete Dialog -->
    <AlertDialogRoot v-model:open="deleteDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="fixed inset-0 bg-black/60 z-[99]" />
        <AlertDialogContent :class="dialogContentClass">
          <AlertDialogTitle class="text-lg font-semibold mb-2">
            Деактивировать ставку работ
          </AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mb-4">
            Вы уверены, что хотите деактивировать ставку «{{ deleteTarget?.name }}»?
            Запись останется в системе для исторических расчётов, но будет помечена как неактивная.
          </AlertDialogDescription>
          <div class="flex gap-2">
            <AlertDialogAction as-child>
              <Button
                variant="destructive"
                :disabled="isDeleting"
                class="flex-1"
                @click="handleDelete"
              >
                <Spinner
                  v-if="isDeleting"
                  class="size-4 mr-2"
                />
                {{ isDeleting ? 'Деактивация...' : 'Деактивировать' }}
              </Button>
            </AlertDialogAction>
            <AlertDialogCancel as-child>
              <Button
                variant="outline"
                :disabled="isDeleting"
              >
                Отмена
              </Button>
            </AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>

    <!-- Restore Dialog -->
    <AlertDialogRoot v-model:open="restoreDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="fixed inset-0 bg-black/60 z-[99]" />
        <AlertDialogContent :class="dialogContentClass">
          <AlertDialogTitle class="text-lg font-semibold mb-2">
            Восстановить ставку работ
          </AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mb-4">
            Вы уверены, что хотите восстановить ставку «{{ restoreTarget?.name }}»?
            Запись станет активной.
          </AlertDialogDescription>
          <div class="flex gap-2">
            <AlertDialogAction as-child>
              <Button
                :disabled="isSaving"
                class="flex-1"
                @click="handleRestore"
              >
                <Spinner
                  v-if="isSaving"
                  class="size-4 mr-2"
                />
                {{ isSaving ? 'Восстановление...' : 'Восстановить' }}
              </Button>
            </AlertDialogAction>
            <AlertDialogCancel as-child>
              <Button
                variant="outline"
                :disabled="isSaving"
              >
                Отмена
              </Button>
            </AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </div>
</template>
