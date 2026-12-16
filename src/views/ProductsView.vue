<script setup lang="ts">
import { ref, onMounted, computed, watch, h } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Plus, Trash2, Archive, Undo2, Package, MoreHorizontal, Download, AlertTriangle } from 'lucide-vue-next'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { StatusFilter } from '@/components/ui/status-filter'
import { SearchInput } from '@/components/ui/search-input'
import {
  DATA_GRID_PAGE_SIZES,
  DataGrid,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import ProductStatusBadge from '@/components/products/ProductStatusBadge.vue'
import ProductChannelBadges from '@/components/products/ProductChannelBadges.vue'
import ProductCreateDialog from '@/components/products/ProductCreateDialog.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import { toast } from 'vue-sonner'
import { catalogProductsApi, integrationsApi } from '@/services/api'
import type { ProductItem, ProductSortKey } from '@/types/products'
import type { Connection } from '@/types'
import { ProductStatus, PRODUCT_SORT_KEYS, isProductSortKey } from '@/types/products'
import { useColumnVisibilityPreference } from '@/composables/useColumnVisibilityPreference'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useServerListQuery } from '@/composables/useServerListQuery'
import { useServerListGrid } from '@/composables/useServerListGrid'
import { describeFailure, failureMessage } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import { toApiError } from '@/services/api/errors'
import { usePolling } from '@/composables/usePolling'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { RouterLink, useRouter } from 'vue-router'

const { canWrite } = useCurrentUser()
const router = useRouter()

/** Соответствие вкладок значениям перечисления задано явно, а не сравнением строк наудачу. */
const statusByFilter: Record<'active' | 'archived', ProductStatus> = {
  active: ProductStatus.Active,
  archived: ProductStatus.Archived,
}

/** Вкладки каталога: `all` уходит без параметра статуса, остальные — значением перечисления. */
const PRODUCT_STATUS_FILTERS = ['active', 'all', 'archived'] as const

/** Счётчики вкладок каталога: `archived` вместо `inactive` у остальных справочников. */
interface ProductStatusCounts {
  active: number
  archived: number
  all: number
}

/**
 * Поиск, вкладка, страница и порядок живут в адресе: Back из карточки возвращает ту же выборку,
 * а ссылка и перезагрузка восстанавливают её целиком.
 */
const list = useServerListQuery<'active' | 'all' | 'archived', ProductSortKey, ProductItem, ProductStatusCounts>({
  statuses: PRODUCT_STATUS_FILTERS,
  defaultStatus: 'active',
  sorts: PRODUCT_SORT_KEYS,
  defaultSort: 'updatedAt',
  defaultDirection: 'desc',
  pageSizes: DATA_GRID_PAGE_SIZES,
  defaultPageSize: 25,
  fetchPage: ({
    status,
    search,
    page,
    pageSize,
    sort,
    direction,
  }, signal) => catalogProductsApi.getAll(
    status === 'all' ? undefined : statusByFilter[status],
    {
      page,
      pageSize,
      sortBy: sort,
      sortDir: direction,
      includeCounts: true,
      search: search ?? undefined,
    },
    signal,
  ),
  fallbackMessage: 'Не удалось загрузить товары',
  initialCounts: { active: 0, archived: 0, all: 0 },
})

const statusFilter = list.status
const searchInput = list.searchInput
const setStatus = list.setStatus
const isSearchActive = computed<boolean>(() => list.search.value !== null)

const items: ComputedRef<ProductItem[]> = list.items
const replaceItems = list.replaceItems
const isLoading = list.isInitialLoading
const isRefetching = list.isRefetching
const totalCount = list.totalCount
const statusCounts = list.statusCounts

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  list.error.value
    ? describeFailure(list.error.value, 'Не удалось загрузить товары')
    : null,
)

const connections = ref<Connection[]>([])
const isLoadingConnections = ref<boolean>(false)

const createDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)
const archiveDialogOpen = ref<boolean>(false)
const restoreDialogOpen = ref<boolean>(false)

const deleteTarget = ref<ProductItem | null>(null)
const archiveTarget = ref<ProductItem | null>(null)
const restoreTarget = ref<ProductItem | null>(null)
const isSaving = ref<boolean>(false)
const isDeleting = ref<boolean>(false)

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference('delobytes.products.columns')
const rowSelection = ref<RowSelectionState>({})

const {
  paginationModel,
  sortingModel,
  handlePaginationChange,
  handleSortingChange,
} = useServerListGrid(list, isProductSortKey)

const filterOptions = computed(() => [
  { value: 'active', label: 'Активные', count: statusCounts.value.active },
  { value: 'all', label: 'Все', count: statusCounts.value.all },
  { value: 'archived', label: 'Архив', count: statusCounts.value.archived },
])

const formatDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

/**
 * Время показываем вместе с датой, иначе порядок строк в колонке «Изменено» выглядит
 * случайным: сервер сортирует по моменту правки, а в ячейке была бы только дата.
 */
const formatDateTime = (dateStr: string): string =>
  new Date(dateStr).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Товар, который ни разу не меняли, «изменён» в момент создания — так же считает и сервер. */
const lastModifiedAt = (item: ProductItem): string => item.updatedAt ?? item.createdAt

/** Сортируемым колонкам id совпадает с ключом из whitelist бэкенда; остальным он нужен для меню видимости. */
const columns = computed<ColumnDef<ProductItem, unknown>[]>(() => {
  const definitions: ColumnDef<ProductItem, unknown>[] = [
    {
      id: 'code',
      accessorKey: 'code',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Код' },
      header: 'Код',
      cell: ({ row }) => h(
        RouterLink,
        {
          to: { name: 'product-edit', params: { id: row.original.id } },
          class: 'font-mono text-sm font-medium no-underline hover:text-primary',
        },
        () => row.original.code,
      ),
    },
    {
      id: 'photos',
      accessorKey: 'photos',
      enableSorting: false,
      enableHiding: false,
      meta: { title: 'Фото' },
      header: 'Фото',
      cell: ({ row }) => h('div', {
        class: 'w-10 aspect-[3/4] rounded-md overflow-hidden border border-border bg-muted flex items-center justify-center flex-shrink-0',
      }, [
        row.original.photos && row.original.photos.length > 0
          ? h('img', {
            src: row.original.photos[0].url,
            alt: row.original.name,
            class: 'size-full object-contain',
            loading: 'lazy',
          })
          : h('span', { class: 'text-muted-foreground text-xs leading-none select-none' }, '—'),
      ]),
    },
    {
      id: 'sku',
      accessorKey: 'sku',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'SKU' },
      header: 'SKU',
      cell: ({ row }) => h('span', { class: 'font-mono text-sm' }, row.original.sku),
    },
    {
      id: 'channels',
      accessorKey: 'channelLinks',
      enableSorting: false,
      enableHiding: true,
      meta: { title: 'Каналы', sortDisabledReason: 'Бэкенд не поддерживает сортировку по каналам' },
      header: 'Каналы',
      cell: ({ row }) => {
        if (!row.original.channelLinks || row.original.channelLinks.length === 0) {
          return h('span', { class: 'text-muted-foreground text-sm' }, '—')
        }
        return h(ProductChannelBadges, {
          links: row.original.channelLinks,
          layout: 'column',
        })
      },
    },
    {
      id: 'status',
      accessorKey: 'status',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Статус' },
      header: 'Статус',
      cell: ({ row }) => h(ProductStatusBadge, { status: row.original.status }),
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Создан' },
      header: 'Создан',
      cell: ({ row }) => h('span', { class: 'text-muted-foreground text-sm' }, formatDate(row.original.createdAt)),
    },
    {
      id: 'updatedAt',
      accessorKey: 'updatedAt',
      enableSorting: true,
      enableHiding: true,
      meta: { title: 'Изменено' },
      header: 'Изменено',
      cell: ({ row }) => h(
        'span',
        { class: 'text-muted-foreground text-sm whitespace-nowrap' },
        formatDateTime(lastModifiedAt(row.original)),
      ),
    },
  ]

  /**
   * Колонка действий существует независимо от прав: в её заголовке живёт кнопка настройки
   * колонок, нужная и читателю, и редактору. Само меню действий рисуется только при праве на запись.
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

const renderActions = (item: ProductItem): unknown => {
  const archiveItem = h(DropdownMenuItem, { onClick: () => openArchive(item) }, () => [
    h(Archive, { class: 'size-4 mr-2' }),
    'Архивировать',
  ])
  const deleteItem = h(DropdownMenuItem, { class: 'text-destructive', onClick: () => openDelete(item) }, () => [
    h(Trash2, { class: 'size-4 mr-2' }),
    'Удалить',
  ])
  const restoreItem = h(DropdownMenuItem, { onClick: () => openRestore(item) }, () => [
    h(Undo2, { class: 'size-4 mr-2' }),
    'Восстановить',
  ])

  const menu = (children: unknown[]) => h('div', { class: 'text-right' }, [
    h(DropdownMenu, {}, () => [
      h(DropdownMenuTrigger, { asChild: true }, () => h(Button, { variant: 'ghost', size: 'icon', class: 'size-8' }, () => h(MoreHorizontal, { class: 'size-4' }))),
      h(DropdownMenuContent, { align: 'end' }, () => children),
    ]),
  ])

  if (item.status === ProductStatus.Active) {
    return menu([archiveItem, deleteItem])
  }

  if (item.status === ProductStatus.Archived) {
    return menu([restoreItem])
  }

  if (item.status === ProductStatus.DeletionPending) {
    return h('span', { class: 'text-xs text-muted-foreground' }, 'Проверяем историю продаж...')
  }

  if (item.status === ProductStatus.DeletionFailed) {
    return menu([restoreItem, archiveItem])
  }

  return null
}

const loadConnections = async (): Promise<void> => {
  isLoadingConnections.value = true
  try {
    connections.value = await integrationsApi.getConnections()
  } catch (error: unknown) {
    connections.value = []
    toast.error(failureMessage(toApiError(error, 'Не удалось загрузить подключения')), {
      id: 'products-connections-error',
    })
  } finally {
    isLoadingConnections.value = false
  }
}

const PRODUCT_IMPORT_TEMPLATE_CODES: readonly string[] = ['wildberries', 'ozon']

const hasEligibleImportConnection = computed<boolean>(() => {
  return connections.value.some(
    c => c.isActive && PRODUCT_IMPORT_TEMPLATE_CODES.includes(c.templateCode)
  )
})

const hasPendingDeletions = computed<boolean>(() =>
  items.value.some(p => p.status === ProductStatus.DeletionPending),
)

const checkDeletionStatus = async (): Promise<boolean> => {
  const pendingProducts = items.value.filter(p => p.status === ProductStatus.DeletionPending)

  if (pendingProducts.length === 0) {
    return true
  }

  let deletedFromPage = false
  let firstError: unknown = null

  for (const product of pendingProducts) {
    try {
      const status = await catalogProductsApi.getDeletionStatus(product.id)

      if (status.status === ProductStatus.Deleted) {
        replaceItems(items.value.filter(p => p.id !== product.id))
        deletedFromPage = true
        toast.success(`Товар "${product.name}" успешно удалён`)
      } else if (status.status === ProductStatus.DeletionFailed) {
        replaceItems(items.value.map(p =>
          p.id === product.id ? { ...p, status: ProductStatus.DeletionFailed } : p,
        ))
        toast.error(`Невозможно удалить товар "${product.name}": есть история продаж`)
      }
    } catch (error: unknown) {
      console.error('Error checking deletion status:', error)
      if (firstError === null) {
        firstError = error
      }
    }
  }

  if (firstError !== null) {
    toast.error(failureMessage(toApiError(firstError, 'Не удалось проверить статус удаления товара')), {
      id: 'product-deletion-status-error',
    })
  }

  // Строка исчезла со страницы, значит и `totalCount` устарел: перезапрашиваем страницу,
  // иначе пагинация будет считать места под уже удалённые товары.
  if (deletedFromPage) {
    await list.reload()
  }

  return firstError === null
}

const {
  start: startDeletionPolling,
  stop: stopDeletionPolling,
} = usePolling(checkDeletionStatus, {
  interval: 2000,
  shouldContinue: () => hasPendingDeletions.value,
})

watch(hasPendingDeletions, (hasPending: boolean) => {
  if (hasPending) {
    startDeletionPolling()
  } else {
    stopDeletionPolling()
  }
}, { immediate: true })

// Смена выборки меняет набор строк под курсором, поэтому выделение сбрасывается: таскать скрытые
// id между страницами — верный путь к «удалил 3, исчезло 40».
watch(
  () => list.stateKey.value,
  () => {
    rowSelection.value = {}
  },
)

onMounted(() => {
  void loadConnections()
})

const openCreate = (): void => {
  createDialogOpen.value = true
}

const handleProductCreated = async (): Promise<void> => {
  await list.reload()
}

const openDelete = (item: ProductItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const openArchive = (item: ProductItem): void => {
  archiveTarget.value = item
  archiveDialogOpen.value = true
}

const openRestore = (item: ProductItem): void => {
  restoreTarget.value = item
  restoreDialogOpen.value = true
}

const handleDelete = async (): Promise<void> => {
  if (!deleteTarget.value) return
  isDeleting.value = true
  try {
    await catalogProductsApi.requestDeletion(deleteTarget.value.id)

    const targetId: string = deleteTarget.value.id
    replaceItems(items.value.map(p =>
      p.id === targetId
        ? { ...p, status: ProductStatus.DeletionPending, deletionRequestedAt: new Date().toISOString() }
        : p,
    ))
    toast.info('Запрос на удаление отправлен, проверяем историю продаж...')
    deleteDialogOpen.value = false
  } catch {
    toast.error('Не удалось удалить товар')
  } finally {
    isDeleting.value = false
  }
}

const handleArchive = async (): Promise<void> => {
  if (!archiveTarget.value) return
  isSaving.value = true
  try {
    await catalogProductsApi.archive(archiveTarget.value.id)
    toast.success('Товар перемещён в архив')
    archiveDialogOpen.value = false
    await list.reload()
  } catch {
    toast.error('Не удалось архивировать товар')
  } finally {
    isSaving.value = false
  }
}

const handleRestore = async (): Promise<void> => {
  if (!restoreTarget.value) return
  isSaving.value = true
  try {
    await catalogProductsApi.restore(restoreTarget.value.id)
    toast.success('Товар восстановлен')
    restoreDialogOpen.value = false
    await list.reload()
  } catch {
    toast.error('Не удалось восстановить товар')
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
          <Package class="size-5 text-primary" />
          Товары
        </h1>
        <p class="text-sm text-muted-foreground">
          Справочник товаров и SKU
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
        placeholder="Поиск по номеру, названию или SKU"
        class="w-full sm:w-80"
      />
      <StatusFilter
        :model-value="statusFilter"
        :options="filterOptions"
        @update:model-value="setStatus"
      />
    </div>

    <!-- Ошибка загрузки перед гридом: иначе недоступный бэкенд читается как «товаров ещё нет» -->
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
      actions-column-id="actions"
      @update:pagination="handlePaginationChange"
      @update:sorting="handleSortingChange"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <div class="size-12 rounded-full bg-muted flex items-center justify-center">
            <Package class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ isSearchActive ? 'Ничего не найдено' : 'Нет товаров' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="isSearchActive">
                Измените запрос или очистите поле поиска
              </template>
              <template v-else>
                {{ statusFilter === 'active' ? 'Добавьте первый товар' : 'В этом разделе пока ничего нет' }}
              </template>
            </p>
          </div>
          <div
            v-if="canWrite && statusFilter === 'active' && !isSearchActive"
            class="flex flex-col sm:flex-row gap-2 mt-2"
          >
            <Button
              variant="outline"
              class="gap-2"
              @click="openCreate"
            >
              <Plus class="size-4" />
              Добавить товар
            </Button>
            <Button
              v-if="!isLoadingConnections && hasEligibleImportConnection"
              variant="default"
              class="gap-2"
              @click="router.push('/catalogs/products/imports')"
            >
              <Download class="size-4" />
              Импортировать карточки
            </Button>
            <Button
              v-else-if="!isLoadingConnections && !hasEligibleImportConnection"
              variant="outline"
              class="gap-2"
              @click="router.push('/catalogs/sales-channels')"
            >
              Настроить интеграцию
            </Button>
          </div>
        </div>
      </template>

      <!--
        Точка расширения под массовые операции: выделение строк уже живёт в `rowSelection`
        (в границах видимой страницы), но действий по нему в этой задаче нет — под них нужны
        отдельные batch-эндпоинты бэкенда.
      -->
    </DataGrid>

    <ProductCreateDialog
      v-model:open="createDialogOpen"
      @created="handleProductCreated"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Удалить товар?"
      confirm-label="Удалить"
      loading-label="Удаление..."
      :loading="isDeleting"
      variant="destructive"
      :icon="AlertTriangle"
      @confirm="handleDelete"
    >
      Вы действительно хотите удалить товар <strong>{{ deleteTarget?.name }}</strong>?
      <br>
      Система проверит историю продаж. Если товар продавался, удаление будет отклонено.
    </ConfirmActionDialog>

    <ConfirmActionDialog
      v-model:open="archiveDialogOpen"
      title="Архивировать товар?"
      confirm-label="Архивировать"
      loading-label="Архивирование..."
      :loading="isSaving"
      :icon="Archive"
      @confirm="handleArchive"
    >
      Товар <strong>{{ archiveTarget?.name }}</strong> будет перемещён в архив.
    </ConfirmActionDialog>

    <ConfirmActionDialog
      v-model:open="restoreDialogOpen"
      title="Восстановить товар?"
      confirm-label="Восстановить"
      loading-label="Восстановление..."
      :loading="isSaving"
      :icon="Undo2"
      @confirm="handleRestore"
    >
      Товар <strong>{{ restoreTarget?.name }}</strong> будет возвращён в активные.
    </ConfirmActionDialog>
  </div>
</template>
