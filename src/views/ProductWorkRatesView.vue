<script setup lang="ts">
import { ref, onMounted, computed, watch, onUnmounted, h, type VNode } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus, Tag, Gauge, Pencil, Trash2, X, ChevronDown, ChevronRight, SearchX } from 'lucide-vue-next'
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
import { Skeleton } from '@/components/ui/skeleton'
import { SearchInput } from '@/components/ui/search-input'
import {
  DataGrid,
  type ColumnDef,
  type ExpandedState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import { StatusFilter } from '@/components/ui/status-filter'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import ProductCombobox from '@/components/products/ProductCombobox.vue'
import { toast } from 'vue-sonner'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { productWorkRatesApi, workRatesApi } from '@/services/api'
import type {
  ProductWorkRateItem,
  ProductWorkRateStatusCounts,
  CreateProductWorkRateRequest,
  UpdateProductWorkRateRequest,
  WorkRateItem,
  GetWorkRatesResponse,
  GetProductWorkRatesResponse,
} from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useTenantToday } from '@/composables/useTenantToday'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useApiCall } from '@/composables/useApiCall'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { ErrorCodes } from '@/types/errors'
import type { ApiError } from '@/types/errors'
import {
  expandedGroupsWithHistory,
  isDateTaken,
  filterOptionsFromCounts,
  formatIsoDate,
  groupWorkRates,
  nextFreeDate,
  statusBadge,
  validateCreateForm,
  validateEditForm,
} from '@/utils/productWorkRates'
import type { WorkRateGroup } from '@/utils/productWorkRates'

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

const totalCount = ref<number>(0)
const statusCounts = ref<ProductWorkRateStatusCounts>({ active: 0, inactive: 0, all: 0 })

const createDialogOpen = ref<boolean>(false)
const editDialogOpen = ref<boolean>(false)
const deleteDialogOpen = ref<boolean>(false)

const editTarget = ref<ProductWorkRateItem | null>(null)
const deleteTarget = ref<ProductWorkRateItem | null>(null)
const isSaving = ref<boolean>(false)
const isDeleting = ref<boolean>(false)
/** Диалог, открытый кнопкой «Новая версия» строки, привязан к товару этой строки: менять его нельзя. */
const isProductLocked = ref<boolean>(false)
const lockedProductName = ref<string>('')

type StatusFilterValue = 'all' | 'active' | 'inactive'

const STATUS_FILTERS: readonly StatusFilterValue[] = ['all', 'active', 'inactive']

/**
 * Переход из карточки себестоимости несёт контекст товара: productId для подсветки строки,
 * search (SKU) для серверного поиска и статус all, чтобы снятая или вытесненная норма тоже нашлась.
 */
const route = useRoute()
const router = useRouter()

const queryString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const deepLinkProductId = computed<string>(() => queryString(route.query.productId))

const initialStatusFilter = (): StatusFilterValue => {
  const requested: string = queryString(route.query.status)
  return (STATUS_FILTERS as readonly string[]).includes(requested)
    ? requested as StatusFilterValue
    : 'active'
}

const statusFilter = ref<StatusFilterValue>(initialStatusFilter())

/**
 * Поиск из адреса приходит двумя разными по смыслу значениями. С `productId` это контекст входа
 * из карточки себестоимости — он живёт отдельным чипом и не занимает поле поиска. Без `productId`
 * это обычный текстовый запрос, который и должен стоять в поле.
 */
const querySearch = queryString(route.query.search).slice(0, 200)
const skuContext = ref<string>(deepLinkProductId.value !== '' ? querySearch : '')
const searchQuery = ref<string>(deepLinkProductId.value !== '' ? '' : querySearch)

/**
 * Срез списка считает сервер, поэтому состояние пагинации живёт на странице, а не внутри грида:
 * грид отсутствует, остаётся только футер грида.
 */
const pagination = ref<{ pageIndex: number; pageSize: number }>({ pageIndex: 0, pageSize: 25 })
const sorting = ref<SortingState>([{ id: 'updatedAt', desc: true }])
const columnVisibility = ref<VisibilityState>({})
const rowSelection = ref<RowSelectionState>({})
const expanded = ref<ExpandedState>({})

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

const SEARCH_DEBOUNCE_MS = 300

const statusByFilter: Record<'all' | 'active' | 'inactive', 'Active' | 'All' | 'Inactive'> = {
  active: 'Active',
  all: 'All',
  inactive: 'Inactive',
}

const { todayIso } = useTenantToday()

const today = (): string => todayIso()

const form = ref({ productId: '', workRateId: '', assemblyRatePerDay: 0, validFrom: today() })
const editForm = ref({ workRateId: '', assemblyRatePerDay: 0, validFrom: '' })

const groups = computed(() => groupWorkRates(items.value))

const filterOptions = computed(() => filterOptionsFromCounts(statusCounts.value))

const isSearchActive = computed<boolean>(
  () => searchQuery.value.trim().length > 0 || skuContext.value !== '',
)

const isNewRateDateInPast = computed<boolean>(() => {
  if (!form.value.validFrom) {
    return false
  }
  return form.value.validFrom < today()
})

const ratesResource = useAsyncResource<GetProductWorkRatesResponse>({
  fetcher: () => {
    const sort = sorting.value[0]
    return productWorkRatesApi.getAll({
      status: statusByFilter[statusFilter.value],
      search: searchQuery.value.trim() || skuContext.value || undefined,
      page: pagination.value.pageIndex + 1,
      pageSize: pagination.value.pageSize,
      sortBy: toWorkRateSortKey(sort?.id),
      sortDir: sort?.desc ? 'desc' : 'asc',
      includeCounts: true,
    })
  },
  fallbackMessage: 'Не удалось загрузить данные',
})

const items: ComputedRef<ProductWorkRateItem[]> = computed<ProductWorkRateItem[]>(
  () => ratesResource.data.value?.items ?? [],
)
const isLoading = ratesResource.isInitialLoading
const isRefetching = ratesResource.isRefetching

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  ratesResource.error.value
    ? describeFailure(ratesResource.error.value, 'Не удалось загрузить данные')
    : null,
)

/**
 * Подписи строк приходят с сервера (`workRateName`/`workRateDailyWage`), поэтому на открытии
 * страницы справочник ставок не грузится: пользователь пришёл смотреть нормы, а не менять ставки.
 * Список нужен только диалогам, и запрашивается по факту их открытия — один раз за жизнь страницы.
 * 50 — стандартная страница справочника; ставки короткие, дальше неё он не растёт.
 */
const ACTIVE_WORK_RATES_PAGE_SIZE = 50

const workRatesResource = useAsyncResource<GetWorkRatesResponse>({
  fetcher: () => workRatesApi.getAll({
    isActive: true,
    page: 1,
    pageSize: ACTIVE_WORK_RATES_PAGE_SIZE,
    sortBy: 'name',
    sortDir: 'asc',
  }),
  fallbackMessage: 'Не удалось загрузить ставки работ',
  immediate: false,
})

const activeRates = computed<WorkRateItem[]>(() => workRatesResource.data.value?.items ?? [])
const isRatesLoading = computed<boolean>(
  () => workRatesResource.fetching.value && workRatesResource.data.value === null,
)
const ratesError = computed<ApiError | null>(() => workRatesResource.error.value)

/** Ставка, к которой привязана открытая версия: её подпись известна из строки до загрузки списка. */
const formRateFallback = ref<{ id: string; name: string; dailyWage: number } | null>(null)

/**
 * Намеренная подгрузка при открытии диалога, без ожидания: диалог показывается сразу, поле
 * «Ставка работы» на это время disabled с текстом «Загрузка…». Повторное открытие ничего не
 * перезапрашивает — `data` уже заполнена.
 */
const ensureActiveRates = (): void => {
  if (workRatesResource.data.value !== null || workRatesResource.fetching.value) {
    return
  }
  void workRatesResource.load()
}

const reloadActiveRates = (): void => {
  void workRatesResource.load()
}

const rateLabel = (rate: WorkRateItem): string =>
  `${rate.name} · ${formatMoney(rate.activeVersion?.dailyWage ?? 0)}/день`

const rateById = (id: string): WorkRateItem | undefined =>
  activeRates.value.find(rate => rate.id === id)

/**
 * Текст триггера Select. Пока список не пришёл, значение может быть известно из строки —
 * тогда показываем его, а не «Загрузка…»: это и есть частый сценарий «из строки».
 */
const selectedRateLabel = computed<string>(() => {
  const id = form.value.workRateId
  if (id === '') {
    return ''
  }
  const rate = rateById(id)
  if (rate) {
    return rateLabel(rate)
  }
  if (formRateFallback.value && formRateFallback.value.id === id) {
    return `${formRateFallback.value.name} · ${formatMoney(formRateFallback.value.dailyWage)}/день`
  }
  return ''
})

const editRateLabel = computed<string>(() => {
  const id = editForm.value.workRateId
  if (id === '') {
    return ''
  }
  const rate = rateById(id)
  if (rate) {
    return rateLabel(rate)
  }
  const target = editTarget.value
  if (target && target.workRateId === id) {
    const name = target.workRateName ?? `${id.slice(0, 8)}...`
    return `${name} · ${formatMoney(target.workRateDailyWage ?? 0)}/день`
  }
  return ''
})

/** Пока список грузится, триггер не открывается: пустой поповер выглядел бы как «ставок нет». */
const ratesUnavailable = computed<boolean>(
  () => isRatesLoading.value || activeRates.value.length === 0,
)

const ratePlaceholder = computed<string>(() => {
  if (isRatesLoading.value) {
    return 'Загрузка…'
  }
  if (ratesError.value) {
    return 'Не удалось загрузить'
  }
  return 'Нет активных ставок'
})

const conflictMessage = 'Запись была изменена другим пользователем. Закройте диалог и попробуйте снова.'

const { execute: createRate } = useApiCall({
  fallbackMessage: 'Не удалось создать запись нормы выработки',
  errorHandlers: {
    [ErrorCodes.Catalog.ProductWorkRateValidFromConflict]: (error: ApiError) => {
      toast.error(error.message || 'Версия с такой датой начала уже существует')
    },
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      createDialogOpen.value = false
      void loadRates()
    },
  },
})

const { execute: updateRate } = useApiCall({
  fallbackMessage: 'Не удалось сохранить изменения',
  errorHandlers: {
    [ErrorCodes.Catalog.ProductWorkRateValidFromConflict]: (error: ApiError) => {
      toast.error(error.message || 'Версия с такой датой начала уже существует')
    },
    [ErrorCodes.Catalog.ProductWorkRateValidFromNotLatest]: (error: ApiError) => {
      toast.error(error.message || 'Дата начала действия должна быть позже даты предыдущей версии')
    },
    [ErrorCodes.Catalog.ProductWorkRateNotFound]: () => {
      toast.error('Запись больше не активна и не может быть отредактирована')
      editDialogOpen.value = false
      void loadRates()
    },
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      editDialogOpen.value = false
      void loadRates()
    },
  },
})

const { execute: deleteRate } = useApiCall({
  fallbackMessage: 'Не удалось снять норму',
  errorHandlers: {
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      deleteDialogOpen.value = false
      void loadRates()
    },
  },
})

const loadRates = async (): Promise<void> => {
  const response: GetProductWorkRatesResponse | null = await ratesResource.load()
  totalCount.value = response?.totalCount ?? response?.items.length ?? 0
  if (response?.statusCounts) {
    statusCounts.value = {
      active: response.statusCounts.active,
      inactive: response.statusCounts.inactive,
      all: response.statusCounts.all,
    }
  }
}

onMounted(async () => {
  // На открытии страницы грузятся только сами нормы: справочник ставок нужен лишь диалогам
  // (ensureActiveRates), а каталог товаров запрашивает сам диалог при открытии списка.
  await loadRates()
  expandDeepLinkedProduct()
})

/**
 * Раскрываем историю товара, к которому пришёл пользователь. Только на входе: дальше раскрытие
 * принадлежит пользователю, и перезагрузка списка не должна возвращать его к исходному состоянию.
 */
function expandDeepLinkedProduct(): void {
  const productId: string = deepLinkProductId.value
  if (productId === '' || !groups.value.some(group => group.productId === productId)) {
    return
  }
  expanded.value = { [productId]: true }
}

const isDeepLinkedProduct = (productId: string): boolean =>
  deepLinkProductId.value !== '' && productId === deepLinkProductId.value

/** Убирает из адреса параметры контекстного входа, сохраняя остальные (например, статус). */
const removeContextParams = (): void => {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string') {
      query[key] = value
    }
  }
  delete query.productId
  delete query.search
  void router.replace({ query })
}

/**
 * Снятие чипа возвращает полный список. Статус не трогаем: он виден в фильтре, и сбрасывать
 * выбранное пользователем значение молча нельзя.
 */
const clearSkuContext = (): void => {
  if (skuContext.value === '') {
    return
  }
  skuContext.value = ''
  expanded.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  removeContextParams()
  void loadRates()
}

watch(statusFilter, () => {
  rowSelection.value = {}
  expanded.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  void loadRates().then(() => {
    if (statusFilter.value === 'inactive') {
      expanded.value = expandedGroupsWithHistory(groups.value)
    }
  })
})

watch(
  [() => pagination.value.pageIndex, () => pagination.value.pageSize],
  ([pageIndex, pageSize], [previousPageIndex, previousPageSize]) => {
    if (pageIndex === previousPageIndex && pageSize === previousPageSize) {
      return
    }
    expanded.value = {}
    void loadRates()
  },
)

/**
 * Порядок строк считает сервер, поэтому смена ключа — это новый запрос, а не перестановка
 * загруженного набора. Страница при этом сбрасывается: старая относилась к прежнему порядку.
 */
watch(sorting, () => {
  expanded.value = {}
  pagination.value = { ...pagination.value, pageIndex: 0 }
  void loadRates()
})

watch(searchQuery, () => {
  // Бэкенд принимает единственный `search`: два текстовых фильтра одновременно он выразить не может,
  // поэтому ввод в поле заменяет контекст входа, а не складывается с ним.
  if (skuContext.value !== '') {
    skuContext.value = ''
    expanded.value = {}
    removeContextParams()
  }
  pagination.value = { ...pagination.value, pageIndex: 0 }
  expanded.value = {}
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
  }
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    void loadRates()
  }, SEARCH_DEBOUNCE_MS)
})

onUnmounted(() => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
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

/**
 * id колонки грида → ключ сортировки API. Для неизвестного id возвращаем undefined: запрос уйдёт
 * без sortBy, и сервер применит порядок по умолчанию, а не отсортирует не по тому полю.
 */
const toWorkRateSortKey = (columnId: string | undefined): 'productName' | 'updatedAt' | 'validFrom' | undefined => {
  if (columnId === 'productName' || columnId === 'updatedAt' || columnId === 'validFrom') {
    return columnId
  }
  return undefined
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

const resetCreateForm = (): void => {
  formRateFallback.value = null
  form.value = {
    productId: '',
    workRateId: activeRates.value[0]?.id ?? '',
    assemblyRatePerDay: 0,
    validFrom: nextFreeDate(items.value, undefined, today()),
  }
}

const openCreate = (): void => {
  ensureActiveRates()
  resetCreateForm()
  isProductLocked.value = false
  lockedProductName.value = ''
  createDialogOpen.value = true
}

/** Новая версия по строке: товар и текущая ставка подставляются, дата — первая свободная. */
const openNewRate = (item: ProductWorkRateItem): void => {
  ensureActiveRates()
  formRateFallback.value = {
    id: item.workRateId,
    name: item.workRateName ?? `${item.workRateId.slice(0, 8)}...`,
    dailyWage: item.workRateDailyWage ?? 0,
  }
  form.value = {
    productId: item.productId,
    workRateId: item.workRateId,
    assemblyRatePerDay: item.assemblyRatePerDay,
    validFrom: nextFreeDate(items.value, item.productId, today()),
  }
  isProductLocked.value = true
  lockedProductName.value = `${item.productSku} · ${item.productName}`
  createDialogOpen.value = true
}

/** Завод нормы товару без действующей версии: дата тоже подставляется, чтобы не ловить 409. */
const openCreateForProduct = (productId: string, label: string): void => {
  ensureActiveRates()
  resetCreateForm()
  form.value = {
    ...form.value,
    productId,
    validFrom: nextFreeDate(items.value, productId, today()),
  }
  isProductLocked.value = true
  lockedProductName.value = label
  createDialogOpen.value = true
}

const openEdit = (item: ProductWorkRateItem): void => {
  ensureActiveRates()
  editTarget.value = item
  editForm.value = {
    workRateId: item.workRateId,
    assemblyRatePerDay: item.assemblyRatePerDay,
    validFrom: item.validFrom,
  }
  editDialogOpen.value = true
}

/**
 * Первая активная ставка подставляется, когда справочник пришёл уже после открытия диалога —
 * но только если пользователь ещё ничего не выбрал.
 */
watch(activeRates, (rates: WorkRateItem[]) => {
  if (createDialogOpen.value && form.value.workRateId === '' && rates.length > 0) {
    form.value.workRateId = rates[0].id
  }
})

const openDelete = (item: ProductWorkRateItem): void => {
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const handleCreate = async (): Promise<void> => {
  const validationError = validateCreateForm(form.value)
  if (validationError) {
    toast.error(validationError)
    return
  }
  // Занятая дата отклоняется сервером; здесь она отсекается до запроса, чтобы отказ не приходил
  // тостом после круга до сервера.
  if (isDateTaken(items.value, form.value.productId, form.value.validFrom)) {
    toast.error('Версия с такой датой начала уже существует')
    return
  }
  isSaving.value = true
  try {
    const payload: CreateProductWorkRateRequest = {
      productId: form.value.productId,
      workRateId: form.value.workRateId,
      assemblyRatePerDay: Number(form.value.assemblyRatePerDay),
      validFrom: form.value.validFrom,
    }
    await createRate(() => productWorkRatesApi.create(payload))
    toast.success('Норма выработки добавлена')
    createDialogOpen.value = false
    await loadRates()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const handleUpdate = async (): Promise<void> => {
  if (!editTarget.value) {
    return
  }
  const validationError = validateEditForm(
    items.value,
    editTarget.value.id,
    editTarget.value.productId,
    editForm.value,
  )
  if (validationError) {
    toast.error(validationError)
    return
  }
  isSaving.value = true
  try {
    const payload: UpdateProductWorkRateRequest = {
      workRateId: editForm.value.workRateId,
      assemblyRatePerDay: Number(editForm.value.assemblyRatePerDay),
      validFrom: editForm.value.validFrom,
    }
    await updateRate(() => productWorkRatesApi.update(editTarget.value!.id, payload))
    toast.success('Норма выработки обновлена')
    editDialogOpen.value = false
    await loadRates()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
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
    await loadRates()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isDeleting.value = false
  }
}

/**
 * `overflow-y-auto` в одиночку переводит ось X в `auto`, поэтому любое переполнение по ширине давало
 * горизонтальную полосу. По ширине контент диалога обязан ужиматься, а не прокручиваться.
 */
const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto overflow-x-hidden'
/**
 * Поповер Select портируется в body и по умолчанию идёт с z-50, то есть оказывается под
 * панелью диалога (z-[100]) и под модальным затемнением: список открывается, но его не видно.
 * Модальный диалог к тому же глушит pointer-events у всего, что вне его панели, поэтому
 * всплывающему слою нужно вернуть их явно. Тот же приём уже используется в TaxProfileCard
 * и ProductImportsView.
 */
const selectContentClass = 'z-[110] pointer-events-auto'
const fieldClass = 'flex min-w-0 flex-col gap-1'
const inputClass = 'mt-1'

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
        v-model="searchQuery"
        placeholder="Название или SKU"
        class="w-full sm:w-80"
      />
      <StatusFilter
        v-model="statusFilter"
        :options="filterOptions"
      />
    </div>

    <!-- Контекстный вход из карточки себестоимости: применённый фильтр виден и снимается одной кнопкой -->
    <div
      v-if="skuContext !== ''"
      class="-mt-3 flex flex-wrap items-center gap-2"
    >
      <Badge
        variant="secondary"
        class="gap-1.5 py-1 pl-2.5 pr-1"
      >
        <span class="font-mono text-foreground">{{ skuContext }}</span>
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
      @retry="loadRates"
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
          {{ skuContext !== '' ? 'Измените запрос или снимите фильтр' : 'Измените запрос или очистите поле поиска' }}
        </p>
      </div>
    </div>

    <!-- Grid: one row per product, versions as sub-rows -->
    <DataGrid
      v-else
      v-model:pagination="pagination"
      v-model:sorting="sorting"
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      v-model:expanded="expanded"
      :data="gridRows"
      :columns="columns"
      :total-count="totalCount"
      :is-loading="isLoading"
      :aria-busy="isRefetching"
      :selectable="false"
      :get-sub-rows="subRowsOf"
      actions-column-id="actions"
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
    <DialogRoot v-model:open="createDialogOpen">
      <DialogPortal>
        <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <DialogContent :class="dialogContentClass">
          <div class="flex items-center justify-between mb-4">
            <DialogTitle class="text-lg font-semibold">
              Новая норма
            </DialogTitle>
            <DialogClose as-child>
              <Button
                variant="ghost"
                size="icon"
                class="size-8"
              >
                <X class="size-4" />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription class="text-sm text-muted-foreground mb-4">
            Запись добавляется как новая версия, предыдущая активная норма по этому товару становится вытесненной.
          </DialogDescription>

          <div class="flex flex-col gap-4">
            <div :class="fieldClass">
              <Label>Товар *</Label>
              <p
                v-if="isProductLocked"
                class="text-sm font-medium mt-1"
              >
                {{ lockedProductName }}
              </p>
              <ProductCombobox
                v-else
                v-model="form.productId"
              />
            </div>

            <div :class="fieldClass">
              <Label>Ставка работы *</Label>
              <Select
                v-model="form.workRateId"
                :disabled="ratesUnavailable"
              >
                <SelectTrigger
                  class="mt-1"
                  aria-label="Ставка работы"
                >
                  <span
                    data-slot="select-value"
                    class="min-w-0 truncate text-sm"
                    :class="selectedRateLabel ? '' : 'text-muted-foreground'"
                  >
                    {{ selectedRateLabel || ratePlaceholder }}
                  </span>
                </SelectTrigger>
                <SelectContent :class="selectContentClass">
                  <SelectItem
                    v-for="r in activeRates"
                    :key="r.id"
                    :value="r.id"
                  >
                    {{ r.name }} · {{ formatMoney(r.activeVersion?.dailyWage ?? 0) }}/день
                  </SelectItem>
                </SelectContent>
              </Select>
              <p
                v-if="ratesError"
                class="text-xs text-destructive"
              >
                Не удалось загрузить ставки.
                <button
                  type="button"
                  class="underline underline-offset-2 hover:text-foreground"
                  @click="reloadActiveRates"
                >
                  Повторить
                </button>
              </p>
              <p
                v-else-if="!isRatesLoading && activeRates.length === 0"
                class="text-xs text-destructive"
              >
                Сначала добавьте ставку работы в справочнике «Нормы выработки».
              </p>
            </div>

            <div :class="fieldClass">
              <Label>Норма в день (шт.)</Label>
              <Input
                v-model.number="form.assemblyRatePerDay"
                :class="inputClass"
                type="number"
                min="1"
                step="1"
                placeholder="100"
              />
            </div>

            <div :class="fieldClass">
              <Label>Действует с</Label>
              <Input
                v-model="form.validFrom"
                :class="inputClass"
                type="date"
              />
              <p
                v-if="isNewRateDateInPast"
                class="text-xs text-warning mt-1"
              >
                Дата в прошлом изменит расчёты себестоимости задним числом
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2 mt-6">
            <DialogClose as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </DialogClose>
            <Button
              :disabled="isSaving || !form.workRateId || !form.productId"
              class="gap-2"
              @click="handleCreate"
            >
              <Spinner
                v-if="isSaving"
                class="size-4"
              />
              Добавить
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
                Изменить норму
              </DialogTitle>
              <DialogDescription class="text-sm text-muted-foreground mt-1">
                Исправление ставки, нормы или даты в текущей версии без создания новой записи истории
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
              <Label>Товар</Label>
              <p class="text-sm font-medium mt-1">
                {{ editTarget ? editTarget.productName : '' }}
              </p>
            </div>

            <div :class="fieldClass">
              <Label for="edit-work-rate">Ставка работы *</Label>
              <Select
                v-model="editForm.workRateId"
                :disabled="isRatesLoading"
              >
                <SelectTrigger
                  id="edit-work-rate"
                  class="mt-1"
                  aria-label="Ставка работы"
                >
                  <span
                    data-slot="select-value"
                    class="min-w-0 truncate text-sm"
                    :class="editRateLabel ? '' : 'text-muted-foreground'"
                  >
                    {{ editRateLabel || ratePlaceholder }}
                  </span>
                </SelectTrigger>
                <SelectContent :class="selectContentClass">
                  <SelectItem
                    v-if="editTarget && !rateById(editTarget.workRateId)"
                    :value="editTarget.workRateId"
                  >
                    {{ editTarget.workRateName ?? `${editTarget.workRateId.slice(0, 8)}...` }}
                    · {{ formatMoney(editTarget.workRateDailyWage ?? 0) }}/день (неактивна)
                  </SelectItem>
                  <SelectItem
                    v-for="r in activeRates"
                    :key="r.id"
                    :value="r.id"
                  >
                    {{ r.name }} · {{ formatMoney(r.activeVersion?.dailyWage ?? 0) }}/день
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div :class="fieldClass">
              <Label for="edit-rate-per-day">Норма в день (шт.)</Label>
              <Input
                id="edit-rate-per-day"
                v-model.number="editForm.assemblyRatePerDay"
                :class="inputClass"
                type="number"
                min="1"
                step="1"
              />
            </div>

            <div :class="fieldClass">
              <Label for="edit-valid-from">Действует с</Label>
              <Input
                id="edit-valid-from"
                v-model="editForm.validFrom"
                :class="inputClass"
                type="date"
              />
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
              @click="handleUpdate"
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

    <!-- Removal Confirmation -->
    <AlertDialogRoot v-model:open="deleteDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
        <AlertDialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] w-[90vw] max-w-[400px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]">
          <AlertDialogTitle class="text-lg font-semibold mb-2">
            Снять норму?
          </AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mb-6">
            {{ deletionSummary }}
          </AlertDialogDescription>
          <div class="flex justify-end gap-2">
            <AlertDialogCancel as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction as-child>
              <Button
                variant="destructive"
                :disabled="isDeleting"
                class="gap-2"
                @click="handleDelete"
              >
                <Spinner
                  v-if="isDeleting"
                  class="size-4"
                />
                Снять
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </div>
</template>


