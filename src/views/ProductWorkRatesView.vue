<script setup lang="ts">
import { ref, computed, watch, h, type VNode } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus, Tag, Gauge, Pencil, Trash2, X, ChevronDown, ChevronRight, SearchX } from 'lucide-vue-next'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import ProductWorkRateCreateDialog from '@/components/features/ProductWorkRateCreateDialog.vue'
import ProductWorkRateEditDialog from '@/components/features/ProductWorkRateEditDialog.vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { SearchInput } from '@/components/ui/search-input'
import {
  DataGrid,
  DATA_GRID_PAGE_SIZES,
  type ColumnDef,
  type DataGridPaginationState,
  type ExpandedState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import { StatusFilter } from '@/components/ui/status-filter'
import { toast } from 'vue-sonner'
import { RouterLink, useRoute } from 'vue-router'
import {
  PRODUCT_WORK_RATE_SORT_KEYS,
  isProductWorkRateSortKey,
  productWorkRatesApi,
} from '@/services/api'
import type {
  ProductWorkRateItem,
  ProductWorkRateSortKey,
  ProductWorkRateStatusCounts,
} from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useTenantToday } from '@/composables/useTenantToday'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useApiCall } from '@/composables/useApiCall'
import { useServerListQuery } from '@/composables/useServerListQuery'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { ErrorCodes } from '@/types/errors'
import {
  expandedGroupsWithHistory,
  filterOptionsFromCounts,
  formatIsoDate,
  groupWorkRates,
  statusBadge,
} from '@/utils/productWorkRates'
import type { ProductWorkRateCreatePreset, WorkRateGroup } from '@/utils/productWorkRates'

const { canWrite } = useCurrentUser()
const { formatMoney } = useTenantMoney()

/**
 * Строка грида. Родительская строка — товар: значения колонок берутся у действующей версии, а
 * вложенные строки приходят из `history`. Поля версии нужны и на подстроке, поэтому тип включает
 * их сразу, а не описывает два разных вида строк.
 */
interface GridRow {
  id: string
  productId: string
  productName: string
  productSku: string
  workRateId: string
  workRateName?: string
  workRateDailyWage?: number
  assemblyRatePerDay: number
  validFrom: string
  status: ProductWorkRateItem['status']
  removedFrom?: string | null
  /** Действующая версия товара или null — источник строчных действий. */
  current: ProductWorkRateItem | null
  /** История товара; у подстроки всегда пуста. */
  history: ProductWorkRateItem[]
  /** Подстрока, у которой нет собственной истории. */
  isVersionRow?: boolean
}

const createDialogOpen = ref<boolean>(false)
const editDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)

const createPreset = ref<ProductWorkRateCreatePreset | null>(null)
const editTarget = ref<ProductWorkRateItem | null>(null)
const deleteTarget = ref<ProductWorkRateItem | null>(null)
const isDeleting = ref<boolean>(false)

type StatusFilterValue = 'all' | 'active' | 'inactive'

const STATUS_FILTERS: readonly StatusFilterValue[] = ['all', 'active', 'inactive']

/**
 * Переход из карточки себестоимости несёт точный контекст: productId — серверный фильтр по
 * товару, versionId — версия нормы, по которой посчитана работа, status=all — чтобы снятая или
 * вытесненная версия тоже нашлась. sku остаётся только подписью чипа, а не поиском: подстрока
 * SKU находила и соседние артикулы. Контекст живёт отдельными ключами адреса: `search` занят
 * обычным полем поиска.
 */
const route = useRoute()

const queryString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const deepLinkProductId = computed<string>(() => queryString(route.query.productId))

const deepLinkVersionId = computed<string>(() => queryString(route.query.versionId))

const skuContext = computed<string>(() => queryString(route.query.sku).slice(0, 200))

const statusByFilter: Record<StatusFilterValue, 'Active' | 'All' | 'Inactive'> = {
  active: 'Active',
  all: 'All',
  inactive: 'Inactive',
}

/**
 * Поиск, вкладка, страница и порядок живут в адресе: Back, ссылка и перезагрузка возвращают
 * ту же выборку, а сервер получает ровно те параметры, что видит пользователь.
 */
const list = useServerListQuery<StatusFilterValue, ProductWorkRateSortKey, ProductWorkRateItem, ProductWorkRateStatusCounts>({
  statuses: STATUS_FILTERS,
  defaultStatus: 'active',
  sorts: PRODUCT_WORK_RATE_SORT_KEYS,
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
  }, signal) => productWorkRatesApi.getAll({
    status: statusByFilter[status],
    // Ввод в поле поиска заменяет контекст входа, а не складывается с ним.
    search: search ?? undefined,
    productId: search === null && deepLinkProductId.value !== '' ? deepLinkProductId.value : undefined,
    page,
    pageSize,
    sortBy: sort,
    sortDir: direction,
    includeCounts: true,
  }, signal),
  fallbackMessage: 'Не удалось загрузить данные',
  initialCounts: { active: 0, inactive: 0, all: 0 },
  onLoaded: () => {
    expandOnLoad()
  },
})

const items: ComputedRef<ProductWorkRateItem[]> = list.items
const totalCount = list.totalCount
const statusCounts = list.statusCounts
const isLoading = list.isInitialLoading
const isRefetching = list.isRefetching
const statusFilter = list.status
const searchInput = list.searchInput
const setStatus = list.setStatus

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
  if (first === undefined || !isProductWorkRateSortKey(first.id)) {
    return
  }
  list.setSort(first.id, first.desc ? 'desc' : 'asc')
}

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  list.error.value
    ? describeFailure(list.error.value, 'Не удалось загрузить данные')
    : null,
)

const columnVisibility = ref<VisibilityState>({})
const rowSelection = ref<RowSelectionState>({})
/** Раскрытые товары: история версий живёт подстрокой и не страничится отдельно. */
const expanded = ref<ExpandedState>({})

const { todayIso } = useTenantToday()

const today = (): string => todayIso()

const groups = computed(() => groupWorkRates(items.value))

const filterOptions = computed(() => filterOptionsFromCounts(statusCounts.value))

const isContextActive = computed<boolean>(
  () => deepLinkProductId.value !== '' || skuContext.value !== '',
)

const isSearchActive = computed<boolean>(
  () => list.search.value !== null || isContextActive.value,
)

const contextLabel = computed<string>(() => skuContext.value || deepLinkProductId.value)

const conflictMessage = 'Запись была изменена другим пользователем. Закройте диалог и попробуйте снова.'

const { execute: deleteRate } = useApiCall({
  fallbackMessage: 'Не удалось снять норму',
  errorHandlers: {
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      deleteDialogOpen.value = false
      void list.reload()
    },
  },
})

/** Раскрытие истории на вкладке «Неактивные» ждёт ответа: до него строк ещё нет. */
let expandHistoryOnLoad = false
/** Контекстную строку раскрываем один раз на входе, дальше раскрытие принадлежит пользователю. */
let deepLinkExpanded = false

function expandOnLoad(): void {
  if (expandHistoryOnLoad) {
    expandHistoryOnLoad = false
    // Пользователь мог уйти с вкладки, пока страница грузилась: раскрываем только там, где это уместно.
    if (list.status.value === 'inactive') {
      expanded.value = expandedGroupsWithHistory(groups.value)
    }
    return
  }

  if (deepLinkExpanded) {
    return
  }

  const productId: string = deepLinkProductId.value
  if (productId === '' || !groups.value.some(group => group.productId === productId)) {
    return
  }

  deepLinkExpanded = true
  expanded.value = { [productId]: true }
}

const isDeepLinkedProduct = (productId: string): boolean =>
  deepLinkProductId.value !== '' && productId === deepLinkProductId.value

/** Подсветка именно той версии нормы, по которой посчитана работа в карточке товара. */
const rowClassName = (row: GridRow): string | undefined => {
  const versionId: string = deepLinkVersionId.value
  if (versionId === '') {
    return undefined
  }
  const rowVersionId: string = row.isVersionRow ? row.id : (row.current?.id ?? '')
  return rowVersionId === versionId ? 'bg-primary/5 ring-1 ring-inset ring-primary/20' : undefined
}

/**
 * Снятие чипа возвращает полный список. Статус не трогаем: он виден в фильтре, и сбрасывать
 * выбранное пользователем значение молча нельзя.
 */
const clearSkuContext = (): void => {
  if (!isContextActive.value) {
    return
  }

  expanded.value = {}
  list.writeQuery({ productId: undefined, versionId: undefined, sku: undefined })
}

/**
 * Контекст не входит в ключ выборки: смена productId (в том числе снятие чипа) должна
 * перезапросить список уже с новым фильтром, после того как адрес обновился.
 */
watch(deepLinkProductId, () => {
  expanded.value = {}
  if (list.search.value !== null) {
    // Ввод поиска уже меняет ключ выборки и снимает контекст тем же запросом.
    return
  }
  if (list.page.value !== 1) {
    list.setPage(1)
  } else {
    void list.refresh()
  }
})

/** Вкладка «Неактивные» показывает историю товаров, поэтому её раскрываем после ответа. */
watch(list.status, (status) => {
  rowSelection.value = {}
  expanded.value = {}
  if (status === 'inactive') {
    expandHistoryOnLoad = true
  }
})

/** Смена выборки меняет набор строк под курсором: раскрытие относится к прежнему набору. */
watch(list.stateKey, () => {
  expanded.value = {}
})

/**
 * Ввод в поле поиска заменяет контекст входа: бэкенд принимает единственный `search`.
 * Снимаем контекст, когда новый запрос уже записан в адрес, — тогда чип исчезает вместе
 * с результатами, а не раньше их.
 */
watch(list.search, (value: string | null) => {
  if (value === null || !isContextActive.value) {
    return
  }
  expanded.value = {}
  list.writeQuery({ productId: undefined, versionId: undefined, sku: undefined })
})

/**
 * Строки грида: одна родительская строка на товар, версии — её подстроки. Отдельная строка-переключатель
 * истории не нужна, поэтому раскрытие живёт в `expanded` и в модели строк TanStack.
 */
const gridRows = computed<GridRow[]>(() => groups.value.map((group: WorkRateGroup) => {
  const current = group.current[0] ?? null
  const newest = current ?? group.history[0]
  return {
    id: group.productId,
    productId: group.productId,
    productName: group.productName,
    productSku: group.productSku,
    workRateId: newest?.workRateId ?? '',
    workRateName: newest?.workRateName,
    workRateDailyWage: newest?.workRateDailyWage,
    assemblyRatePerDay: newest?.assemblyRatePerDay ?? 0,
    validFrom: newest?.validFrom ?? '',
    status: newest?.status ?? 'Active',
    removedFrom: newest?.removedFrom ?? null,
    current,
    history: group.history,
  }
}))

const subRowsOf = (row: GridRow): GridRow[] | undefined => {
  if (row.isVersionRow || row.history.length === 0) {
    return undefined
  }
  return row.history.map(version => ({
    id: version.id,
    productId: version.productId,
    productName: version.productName,
    productSku: version.productSku,
    workRateId: version.workRateId,
    workRateName: version.workRateName,
    workRateDailyWage: version.workRateDailyWage,
    assemblyRatePerDay: version.assemblyRatePerDay,
    validFrom: version.validFrom,
    status: version.status,
    removedFrom: version.removedFrom,
    current: null,
    history: [],
    isVersionRow: true,
  }))
}

const renderProductName = (row: GridRow): VNode => {
  // Подстрока — версия товара, а не товар: имя в ней уже названо родителем, ссылка на карточку
  // товара повторялась бы в каждой строке истории.
  if (row.isVersionRow) {
    return h('span', { class: 'px-2 text-xs text-muted-foreground/60' }, '↳')
  }
  const content: VNode = h('div', { class: 'flex flex-col gap-0.5' }, [
    h(RouterLink, {
      to: { name: 'product-edit', params: { id: row.productId } },
      class: 'font-medium hover:underline leading-snug',
    }, () => row.productName),
    h('span', { class: 'font-mono text-xs text-muted-foreground' }, row.productSku),
  ])
  // Товар, из карточки которого пришёл пользователь, выделен: иначе после серверного поиска
  // и сортировки неочевидно, какая строка соответствует открытой себестоимости.
  if (!isDeepLinkedProduct(row.productId)) {
    return content
  }
  return h(
    'div',
    { class: 'rounded-md bg-primary/5 px-2 py-1 ring-1 ring-primary/20' },
    [content],
  )
}

const rateLabelOf = (row: GridRow): string => {
  if (!row.workRateId) {
    return '—'
  }
  const name = row.workRateName ?? `${row.workRateId.slice(0, 8)}...`
  return `${name} (${formatMoney(row.workRateDailyWage ?? 0)}/день)`
}

const actionsFor = (row: GridRow): VNode | null => {
  if (!canWrite.value || row.isVersionRow) {
    return null
  }
  const current = row.current
  if (!current) {
    return h('div', { class: 'flex items-center justify-end gap-1' }, [
      h(Button, {
        variant: 'ghost',
        size: 'icon-sm',
        title: 'Добавить норму',
        onClick: () => openCreateForProduct(row.productId, `${row.productName} · ${row.productSku}`),
      }, () => h(Plus, { class: 'size-4' })),
    ])
  }
  // Снятая версия не возвращается в силу, а вытесненная не влияет на расчёт, поэтому снятие
  // предлагается только действующей версии; товару без неё — завод новой нормы.
  return h('div', { class: 'flex items-center justify-end gap-1' }, [
    h(Button, {
      variant: 'ghost',
      size: 'icon-sm',
      title: 'Изменить',
      onClick: () => openEdit(current),
    }, () => h(Pencil, { class: 'size-4' })),
    h(Button, {
      variant: 'ghost',
      size: 'icon-sm',
      title: 'Новая норма',
      onClick: () => openNewRate(current),
    }, () => h(Tag, { class: 'size-4' })),
    h(Button, {
      variant: 'ghost',
      size: 'icon-sm',
      title: 'Снять норму',
      onClick: () => openDelete(current),
    }, () => h(Trash2, { class: 'size-4 text-destructive' })),
  ])
}

const columns = computed<ColumnDef<GridRow, unknown>[]>(() => [
  {
    id: 'productName',
    accessorKey: 'productName',
    enableSorting: true,
    enableHiding: false,
    meta: { title: 'Товар' },
    header: 'Товар',
    cell: ({ row }) => {
      const toggle = row.getCanExpand()
        ? h('button', {
          type: 'button',
          class: 'flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground',
          'aria-expanded': row.getIsExpanded(),
          // У иконки нет текста: без aria-label экранный диктор не назовёт назначение кнопки.
          'aria-label': row.getIsExpanded() ? 'Скрыть историю' : 'Показать историю',
          onClick: (event: Event) => {
            event.stopPropagation()
            row.toggleExpanded()
          },
        }, [h(row.getIsExpanded() ? ChevronDown : ChevronRight, { class: 'size-4' })])
        : h('span', { class: 'size-6 shrink-0', 'aria-hidden': 'true' })
      return h('div', { class: 'flex items-center gap-2' }, [toggle, renderProductName(row.original)])
    },
  },
  {
    id: 'workRateId',
    accessorKey: 'workRateId',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Ставка работы' },
    header: 'Ставка работы',
    cell: ({ row }) => h('span', { class: 'text-muted-foreground' }, rateLabelOf(row.original)),
  },
  {
    id: 'assemblyRatePerDay',
    accessorKey: 'assemblyRatePerDay',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Норма / день (шт.)' },
    header: 'Норма / день (шт.)',
    cell: ({ row }) => h('div', { class: 'text-right tabular-nums font-medium' }, String(row.original.assemblyRatePerDay)),
  },
  {
    id: 'validFrom',
    accessorKey: 'validFrom',
    enableSorting: true,
    enableHiding: true,
    meta: { title: 'Действует с' },
    header: 'Действует с',
    cell: ({ row }) => h(
      'span',
      { class: 'tabular-nums text-muted-foreground' },
      row.original.validFrom ? formatIsoDate(row.original.validFrom) : '—',
    ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Статус' },
    header: 'Статус',
    cell: ({ row }) => {
      if (row.original.isVersionRow) {
        const badge = statusBadge(row.original)
        return h(Badge, { variant: badge.variant }, () => badge.label)
      }
      if (row.original.current) {
        const badge = statusBadge({ status: 'Active', removedFrom: null })
        return h(Badge, { variant: badge.variant }, () => badge.label)
      }
      // У товара нет действующей версии: показывать статус снятой истории в колонке товара
      // значило бы утверждать, что норма действует.
      return h(Badge, { variant: 'secondary' }, () => 'Нет активной')
    },
  },
  {
    id: 'actions',
    enableSorting: false,
    enableHiding: false,
    meta: { title: 'Действия' },
    header: () => h('span', { class: 'sr-only' }, 'Действия'),
    cell: ({ row }) => actionsFor(row.original),
  },
])

/**
 * Прибавляет к `YYYY-MM-DD` указанное число дней. Арифметика идёт в UTC: локальная полночь
 * сдвигала бы результат на день назад в отрицательных часовых поясах.
 */
const addDaysIso = (isoDate: string, days: number): string => {
  const parts: string[] = isoDate.split('-')
  if (parts.length !== 3) {
    return isoDate
  }
  const shifted = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + days))
  return shifted.toISOString().slice(0, 10)
}

const effectiveRemovalDate = computed<string>(() => {
  const target = deleteTarget.value
  if (!target) {
    return today()
  }
  // Зеркало серверного правила: версия может выйти из силы только с даты, на которой она уже
  // начала действовать, иначе снятие заявило бы, что её никогда не было.
  const now = today()
  return now > target.validFrom ? now : addDaysIso(target.validFrom, 1)
})

const deletionSummary = computed<string>(() => {
  if (!deleteTarget.value) {
    return ''
  }
  return `Норма выработки для ${deleteTarget.value.productName} будет снята с ${formatIsoDate(effectiveRemovalDate.value)}. С этой даты трудозатраты товара не рассчитываются.`
})

const openCreate = (): void => {
  createPreset.value = {
    productId: '',
    lockedProductName: '',
    workRateId: '',
    rateFallback: null,
    assemblyRatePerDay: 0,
  }
  createDialogOpen.value = true
}

/** Новая версия по строке: товар и текущая ставка подставляются, дата — первая свободная. */
const openNewRate = (item: ProductWorkRateItem): void => {
  createPreset.value = {
    productId: item.productId,
    lockedProductName: `${item.productSku} · ${item.productName}`,
    workRateId: item.workRateId,
    rateFallback: {
      id: item.workRateId,
      name: item.workRateName ?? `${item.workRateId.slice(0, 8)}...`,
      dailyWage: item.workRateDailyWage ?? 0,
    },
    assemblyRatePerDay: item.assemblyRatePerDay,
  }
  createDialogOpen.value = true
}

/** Завод нормы товару без действующей версии: дата тоже подставляется, чтобы не ловить 409. */
const openCreateForProduct = (productId: string, label: string): void => {
  createPreset.value = {
    productId,
    lockedProductName: label,
    workRateId: '',
    rateFallback: null,
    assemblyRatePerDay: 0,
  }
  createDialogOpen.value = true
}

const openEdit = (item: ProductWorkRateItem): void => {
  editTarget.value = item
  editDialogOpen.value = true
}

const openDelete = (item: ProductWorkRateItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const reloadList = (): void => {
  void list.reload()
}

const handleDelete = async (): Promise<void> => {
  if (!deleteTarget.value) {
    return
  }
  isDeleting.value = true
  try {
    await deleteRate(() => productWorkRatesApi.delete(deleteTarget.value!.id))
    toast.success('Норма снята')
    deleteDialogOpen.value = false
    await list.reload()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isDeleting.value = false
  }
}

/**
 * Заголовок и описание пустого состояния нужны и пропсам грида, и его слоту `#empty`:
 * кастомный слот полностью замещает дефолтный, вместе с иконкой и текстами.
 * Текст нейтрален: есть ли товары в каталоге, страница не проверяет — это объясняет
 * поиск товара в диалоге создания, когда пользователь до него дойдёт.
 */
const emptyText = computed<string>(() =>
  statusFilter.value === 'inactive' ? 'Нет товаров с историей норм' : 'Норм выработки пока нет',
)

</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold flex items-center gap-2">
          <Gauge class="size-5 text-primary" />
          Нормы выработки
        </h1>
        <p class="text-sm text-muted-foreground">
          Количество единиц товара в день на одного сотрудника по товару
        </p>
      </div>
      <Button
        v-if="canWrite"
        class="gap-2"
        @click="openCreate"
      >
        <Plus class="size-4" />
        Добавить запись
      </Button>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <SearchInput
        v-model="searchInput"
        placeholder="Название или SKU"
        class="w-full sm:w-80"
      />
      <StatusFilter
        :model-value="statusFilter"
        :options="filterOptions"
        @update:model-value="setStatus"
      />
    </div>

    <!-- Контекстный вход из карточки себестоимости: применённый фильтр виден и снимается одной кнопкой -->
    <div
      v-if="isContextActive"
      class="-mt-3 flex flex-wrap items-center gap-2"
    >
      <Badge
        variant="secondary"
        class="gap-1.5 py-1 pl-2.5 pr-1"
      >
        <span class="font-mono text-foreground">{{ contextLabel }}</span>
        <button
          type="button"
          class="flex size-4 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/[var(--focus-ring-alpha)]"
          aria-label="Сбросить контекстный фильтр"
          @click="clearSkuContext"
        >
          <X class="size-3" />
        </button>
      </Badge>
    </div>

    <!-- Фильтры считают товары и пересекаются: товар с действующей нормой и историей есть в обоих срезах -->
    <p
      v-if="statusFilter === 'inactive'"
      class="-mt-3 text-xs text-muted-foreground"
    >
      Показаны товары, у которых есть вытесненные или снятые версии. Действующая норма у них может сохраняться,
      поэтому счётчики фильтров не складываются.
    </p>

    <!-- Loading -->
    <div
      v-if="isLoading"
      class="rounded-xl border border-border bg-card overflow-hidden"
    >
      <div class="p-4 flex flex-col gap-3">
        <Skeleton
          v-for="n in 4"
          :key="n"
          class="h-10 w-full rounded-lg"
        />
      </div>
    </div>

    <!-- Ошибка загрузки: важнее пустого состояния, иначе недоступный бэкенд выглядит как «норм ещё нет» -->
    <ErrorState
      v-else-if="failureCopy && gridRows.length === 0"
      variant="embedded"
      :title="failureCopy.title"
      :description="failureCopy.description"
      retry-label="Повторить"
      @retry="list.refresh"
    />

    <!-- Empty: search returned nothing -->
    <div
      v-else-if="gridRows.length === 0 && isSearchActive"
      class="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card py-16 text-center"
    >
      <SearchX class="size-10 text-muted-foreground/40" />
      <div>
        <p class="text-sm font-medium">
          Ничего не найдено
        </p>
        <p class="text-sm text-muted-foreground">
          {{ isContextActive ? 'Измените запрос или снимите фильтр' : 'Измените запрос или очистите поле поиска' }}
        </p>
      </div>
    </div>

    <!-- Grid: one row per product, versions as sub-rows -->
    <DataGrid
      v-else
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      v-model:expanded="expanded"
      :pagination="paginationModel"
      :sorting="sortingModel"
      :data="gridRows"
      :columns="columns"
      :total-count="totalCount"
      :is-loading="isLoading"
      :aria-busy="isRefetching"
      :selectable="false"
      :get-sub-rows="subRowsOf"
      :get-row-class-name="rowClassName"
      actions-column-id="actions"
      @update:pagination="handlePaginationChange"
      @update:sorting="handleSortingChange"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <Gauge class="size-10 text-muted-foreground/40" />
          <p class="text-sm text-muted-foreground">
            {{ emptyText }}
          </p>
          <Button
            v-if="canWrite && statusFilter !== 'inactive'"
            variant="outline"
            size="sm"
            class="gap-2"
            @click="openCreate"
          >
            <Plus class="size-4" /> Добавить первую
          </Button>
          <p class="text-xs text-muted-foreground">
            Если товаров ещё нет, начните с
            <RouterLink
              to="/catalogs/products"
              class="text-primary hover:underline"
            >
              каталога товаров
            </RouterLink>.
          </p>
        </div>
      </template>
    </DataGrid>

    <!-- Create / New Version Dialog -->
    <ProductWorkRateCreateDialog
      v-model:open="createDialogOpen"
      :items="items"
      :preset="createPreset"
      @saved="reloadList"
      @conflict="reloadList"
    />

    <!-- Edit Dialog -->
    <ProductWorkRateEditDialog
      v-model:open="editDialogOpen"
      :items="items"
      :target="editTarget"
      @saved="reloadList"
      @reload="reloadList"
    />

    <!-- Removal Confirmation -->
    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Снять норму?"
      confirm-label="Снять"
      variant="destructive"
      :loading="isDeleting"
      @confirm="handleDelete"
    >
      {{ deletionSummary }}
    </ConfirmActionDialog>
  </div>
</template>



