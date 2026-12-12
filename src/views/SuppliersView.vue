<script setup lang="ts">
import { ref, onMounted, computed, watch, onUnmounted, h } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus, Pencil, Trash2, Truck, Undo2 } from 'lucide-vue-next'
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
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { StatusFilter } from '@/components/ui/status-filter'
import { SearchInput } from '@/components/ui/search-input'
import {
  DataGrid,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import { toast } from 'vue-sonner'
import { suppliersApi, isSupplierSortKey } from '@/services/api'
import type {
  SupplierItem,
  SupplierSortKey,
  SupplierStatusCounts,
  CreateSupplierRequest,
  UpdateSupplierRequest,
  GetSuppliersResponse,
} from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useApiCall } from '@/composables/useApiCall'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { X } from 'lucide-vue-next'

const { canWrite } = useCurrentUser()

type StatusFilterValue = 'all' | 'active' | 'inactive'

/**
 * Состояние грида принадлежит странице: фильтр, порядок и нарезку на страницы выполняет сервер,
 * грид показывает ровно тот набор строк, который пришёл в ответе.
 */
const pagination = ref<{ pageIndex: number; pageSize: number }>({ pageIndex: 0, pageSize: 25 })
const sorting = ref<SortingState>([{ id: 'name', desc: false }])
const columnVisibility = ref<VisibilityState>({})
const rowSelection = ref<RowSelectionState>({})
const totalCount = ref<number>(0)
const statusCounts = ref<SupplierStatusCounts>({ active: 0, inactive: 0, all: 0 })

const statusFilter = ref<StatusFilterValue>('active')
const searchQuery = ref<string>('')

const SEARCH_DEBOUNCE_MS = 300

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

const COLUMN_VISIBILITY_KEY = 'delobytes.suppliers.columns'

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

/**
 * id колонки грида → ключ сортировки API. Для неизвестного id возвращаем undefined: запрос уйдёт
 * без sortBy, и сервер применит порядок по умолчанию, а не отсортирует не по тому полю.
 */
const toSupplierSortKey = (columnId: string | undefined): SupplierSortKey | undefined =>
  isSupplierSortKey(columnId) ? columnId : undefined

const suppliersResource = useAsyncResource<GetSuppliersResponse>({
  fetcher: () => {
    const sort = sorting.value[0]
    return suppliersApi.getAll({
      isActive: statusFilter.value === 'all' ? undefined : statusFilter.value === 'active',
      search: searchQuery.value.trim() || undefined,
      page: pagination.value.pageIndex + 1,
      pageSize: pagination.value.pageSize,
      sortBy: toSupplierSortKey(sort?.id),
      sortDir: sort?.desc ? 'desc' : 'asc',
      includeCounts: true,
    })
  },
  fallbackMessage: 'Не удалось загрузить поставщиков',
})

const items: ComputedRef<SupplierItem[]> = computed<SupplierItem[]>(
  () => suppliersResource.data.value?.items ?? [],
)
const isLoading = suppliersResource.isInitialLoading
const isRefetching = suppliersResource.isRefetching

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  suppliersResource.error.value
    ? describeFailure(suppliersResource.error.value, 'Не удалось загрузить поставщиков')
    : null,
)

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

const emptyForm = () => ({ inn: '', name: '', description: '', phone: '', email: '' })
const form = ref(emptyForm())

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

/**
 * Загружает одну страницу: фильтр по статусу, поиск, порядок и смещение считает сервер.
 * Счётчики вкладок приходят тем же ответом, поэтому отдельного запроса на «Все» нет.
 */
const loadItems = async (): Promise<void> => {
  const response: GetSuppliersResponse | null = await suppliersResource.load()
  totalCount.value = response?.totalCount ?? response?.items.length ?? 0
  if (response?.statusCounts) {
    statusCounts.value = response.statusCounts
  }
}

/**
 * После удаления последней строки страницы сервер вернёт пустой набор: без шага назад грид
 * показал бы «ничего не найдено» при непустом справочнике.
 */
const refreshList = async (): Promise<void> => {
  await loadItems()
  if (items.value.length === 0 && pagination.value.pageIndex > 0) {
    pagination.value = { ...pagination.value, pageIndex: pagination.value.pageIndex - 1 }
    await loadItems()
  }
}

watch(statusFilter, () => {
  rowSelection.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  void loadItems()
})

watch(
  [() => pagination.value.pageIndex, () => pagination.value.pageSize],
  ([pageIndex, pageSize], [previousPageIndex, previousPageSize]) => {
    // Сброс страницы при новом поиске не должен сам грузить данные: за это отвечает debounce
    // поиска, иначе на каждый введённый символ уходило бы два одинаковых запроса.
    if (pageIndex === previousPageIndex && pageSize === previousPageSize) {
      return
    }
    rowSelection.value = {}
    void loadItems()
  },
)

watch(sorting, () => {
  rowSelection.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  void loadItems()
}, { deep: true })

/**
 * Поиск меняет набор строк, поэтому выделение и страница сбрасываются сразу, а запрос уходит
 * после паузы в наборе. Смена вкладки и сортировки строку поиска не трогает: она не часть
 * их состояния.
 */
watch(searchQuery, () => {
  rowSelection.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
  }
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    void loadItems()
  }, SEARCH_DEBOUNCE_MS)
})

onMounted(() => {
  void loadItems()
})

onUnmounted(() => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
})

const { execute: createSupplier } = useApiCall({
  fallbackMessage: 'Не удалось создать поставщика',
})

const { execute: updateSupplier } = useApiCall({
  fallbackMessage: 'Не удалось обновить поставщика',
})

const { execute: deleteSupplier } = useApiCall({
  fallbackMessage: 'Не удалось деактивировать поставщика',
})

const validateInn = (inn: string): string | null => {
  if (!/^\d{10}$|^\d{12}$/.test(inn)) {
    return 'ИНН должен содержать 10 или 12 цифр'
  }
  return null
}

const openCreate = (): void => {
  form.value = emptyForm()
  createDialogOpen.value = true
}

const openEdit = (item: SupplierItem): void => {
  editTarget.value = item
  form.value = {
    inn: item.inn,
    name: item.name,
    description: item.description ?? '',
    phone: item.phone ?? '',
    email: item.email ?? '',
  }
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

const handleCreate = async (): Promise<void> => {
  const innError = validateInn(form.value.inn.trim())
  if (innError) { toast.error(innError); return }
  if (!form.value.name.trim()) { toast.error('Введите название'); return }

  isSaving.value = true
  try {
    const payload: CreateSupplierRequest = {
      inn: form.value.inn.trim(),
      name: form.value.name.trim(),
      description: form.value.description.trim() || undefined,
      phone: form.value.phone.trim() || undefined,
      email: form.value.email.trim() || undefined,
    }
    await createSupplier(() => suppliersApi.create(payload))
    toast.success('Поставщик добавлен')
    createDialogOpen.value = false
    await refreshList()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const handleEdit = async (): Promise<void> => {
  if (!editTarget.value) return
  const innError = validateInn(form.value.inn.trim())
  if (innError) { toast.error(innError); return }
  if (!form.value.name.trim()) { toast.error('Введите название'); return }

  isSaving.value = true
  try {
    const payload: UpdateSupplierRequest = {
      inn: form.value.inn.trim(),
      name: form.value.name.trim(),
      description: form.value.description.trim() || undefined,
      phone: form.value.phone.trim() || undefined,
      email: form.value.email.trim() || undefined,
      isActive: editTarget.value.isActive,
    }
    await updateSupplier(() => suppliersApi.update(editTarget.value!.id, payload))
    toast.success('Поставщик обновлён')
    editDialogOpen.value = false
    await refreshList()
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
    await deleteSupplier(() => suppliersApi.delete(deleteTarget.value!.id))
    toast.success('Поставщик деактивирован')
    deleteDialogOpen.value = false
    await refreshList()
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
    await refreshList()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[560px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'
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
        v-model="searchQuery"
        placeholder="Поиск по названию или ИНН"
        class="w-full sm:w-80"
      />
      <StatusFilter
        v-model="statusFilter"
        :options="filterOptions"
      />
    </div>

    <!-- Ошибка загрузки перед гридом: иначе недоступный бэкенд читается как «поставщиков ещё нет» -->
    <ErrorState
      v-if="failureCopy && items.length === 0"
      variant="embedded"
      :title="failureCopy.title"
      :description="failureCopy.description"
      retry-label="Повторить"
      @retry="loadItems"
    />

    <DataGrid
      v-else
      v-model:pagination="pagination"
      v-model:sorting="sorting"
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      :data="items"
      :columns="columns"
      :total-count="totalCount"
      :is-loading="isLoading"
      :aria-busy="isRefetching"
      :selectable="false"
      actions-column-id="actions"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <div class="size-12 rounded-full bg-muted flex items-center justify-center">
            <Truck class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ searchQuery.trim() ? 'Ничего не найдено' : 'Поставщики не добавлены' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="searchQuery.trim()">
                Измените запрос или очистите поле поиска
              </template>
              <template v-else>
                {{ statusFilter === 'inactive' ? 'Нет неактивных поставщиков' : 'Добавьте первого поставщика' }}
              </template>
            </p>
          </div>
          <Button
            v-if="canWrite && statusFilter !== 'inactive' && !searchQuery.trim()"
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

    <!-- Create Dialog -->
    <DialogRoot v-model:open="createDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-start justify-between mb-4">
            <div>
              <DialogTitle class="text-lg font-semibold">
                Добавить поставщика
              </DialogTitle>
              <DialogDescription class="text-sm text-muted-foreground mt-1">
                Укажите ИНН и название поставщика
              </DialogDescription>
            </div>
            <DialogClose as-child>
              <Button
                variant="ghost"
                size="icon-sm"
              >
                <X class="size-4" />
              </Button>
            </DialogClose>
          </div>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label for="create-inn">ИНН *</Label>
              <Input
                id="create-inn"
                v-model="form.inn"
                placeholder="10 или 12 цифр"
                maxlength="12"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-name">Название *</Label>
              <Input
                id="create-name"
                v-model="form.name"
                placeholder=""
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-description">Описание</Label>
              <Textarea
                id="create-description"
                v-model="form.description"
                placeholder=""
                :rows="3"
                :class="inputClass"
              />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div :class="fieldClass">
                <Label for="create-phone">Телефон</Label>
                <Input
                  id="create-phone"
                  v-model="form.phone"
                  placeholder=""
                  :class="inputClass"
                />
              </div>

              <div :class="fieldClass">
                <Label for="create-email">Email</Label>
                <Input
                  id="create-email"
                  v-model="form.email"
                  type="email"
                  placeholder=""
                  :class="inputClass"
                />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-2 mt-6">
            <DialogClose as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </DialogClose>
            <Button
              :disabled="isSaving"
              class="gap-2"
              @click="handleCreate"
            >
              <Spinner
                v-if="isSaving"
                class="size-4"
              />
              Создать
            </Button>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Edit Dialog -->
    <DialogRoot v-model:open="editDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-start justify-between mb-4">
            <div>
              <DialogTitle class="text-lg font-semibold">
                Редактировать поставщика
              </DialogTitle>
              <DialogDescription class="text-sm text-muted-foreground mt-1">
                Измените данные поставщика
              </DialogDescription>
            </div>
            <DialogClose as-child>
              <Button
                variant="ghost"
                size="icon-sm"
              >
                <X class="size-4" />
              </Button>
            </DialogClose>
          </div>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label for="edit-inn">ИНН *</Label>
              <Input
                id="edit-inn"
                v-model="form.inn"
                placeholder="10 или 12 цифр"
                maxlength="12"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="edit-name">Название *</Label>
              <Input
                id="edit-name"
                v-model="form.name"
                placeholder=""
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="edit-description">Описание</Label>
              <Textarea
                id="edit-description"
                v-model="form.description"
                placeholder=""
                :rows="3"
                :class="inputClass"
              />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div :class="fieldClass">
                <Label for="edit-phone">Телефон</Label>
                <Input
                  id="edit-phone"
                  v-model="form.phone"
                  placeholder=""
                  :class="inputClass"
                />
              </div>

              <div :class="fieldClass">
                <Label for="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  v-model="form.email"
                  type="email"
                  placeholder=""
                  :class="inputClass"
                />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-2 mt-6">
            <DialogClose as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </DialogClose>
            <Button
              :disabled="isSaving"
              class="gap-2"
              @click="handleEdit"
            >
              <Spinner
                v-if="isSaving"
                class="size-4"
              />
              Сохранить
            </Button>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Delete Confirm -->
    <AlertDialogRoot v-model:open="deleteDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <AlertDialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[420px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]">
          <AlertDialogTitle class="text-lg font-semibold">
            Деактивировать поставщика?
          </AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mt-2">
            Поставщик "{{ deleteTarget?.name }}" будет деактивирован и скрыт из основного списка. Вы сможете восстановить его позже.
          </AlertDialogDescription>
          <div class="flex justify-end gap-2 mt-6">
            <AlertDialogCancel as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction as-child>
              <Button
                :disabled="isDeleting"
                variant="destructive"
                class="gap-2"
                @click="handleDelete"
              >
                <Spinner
                  v-if="isDeleting"
                  class="size-4"
                />
                Деактивировать
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>

    <!-- Restore Confirm -->
    <AlertDialogRoot v-model:open="restoreDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <AlertDialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[420px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]">
          <AlertDialogTitle class="text-lg font-semibold">
            Восстановить поставщика?
          </AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mt-2">
            Поставщик "{{ restoreTarget?.name }}" будет активирован и появится в основном списке.
          </AlertDialogDescription>
          <div class="flex justify-end gap-2 mt-6">
            <AlertDialogCancel as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction as-child>
              <Button
                :disabled="isSaving"
                variant="success"
                class="gap-2"
                @click="handleRestore"
              >
                <Spinner
                  v-if="isSaving"
                  class="size-4"
                />
                Восстановить
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </div>
</template>
