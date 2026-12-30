<script setup lang="ts">
import { ref, onMounted, computed, watch, h } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Plus, RefreshCw, Download, ArrowRightLeft } from 'lucide-vue-next'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import {
  DataGrid,
  DATA_GRID_PAGE_SIZES,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from '@/components/ui/data-grid'
import { toast } from 'vue-sonner'
import { integrationsApi } from '@/services/api'
import type {
  ProductImportJob,
  Connection,
  ProductImportJobType,
  ProductImportSortKey,
} from '@/types'
import {
  ProductImportStatus,
  PRODUCTS_IMPORT_JOB_TYPE,
  OZON_PRODUCTS_IMPORT_JOB_TYPE,
  PRODUCT_IMPORT_SORT_KEYS,
  isProductImportSortKey,
} from '@/types'
import { usePermissions } from '@/composables/usePermissions'
import { usePolling } from '@/composables/usePolling'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useServerListQuery } from '@/composables/useServerListQuery'
import { useServerListGrid } from '@/composables/useServerListGrid'
import { useColumnVisibilityPreference } from '@/composables/useColumnVisibilityPreference'
import { describeFailure, failureMessage } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import { toApiError } from '@/services/api/errors'
import type { ApiError } from '@/types/errors'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { useRouter } from 'vue-router'
import { channelDisplay } from '@/utils/channelBadges'

const router = useRouter()
const { isAdministrator } = usePermissions()

/**
 * Шаблоны каналов, из которых возможен импорт карточек. Публикуемые задания ограничены администратором
 * (StartJobCommand), поэтому права на запись товаров здесь не дают права на запуск импорта.
 */
const IMPORTABLE_TEMPLATE_CODES: readonly string[] = ['wildberries', 'ozon']

const jobTypeByTemplateCode: Record<string, ProductImportJobType> = {
  wildberries: PRODUCTS_IMPORT_JOB_TYPE,
  ozon: OZON_PRODUCTS_IMPORT_JOB_TYPE,
}

const marketplaceByJobType: Record<string, string> = {
  [PRODUCTS_IMPORT_JOB_TYPE]: 'Wildberries',
  [OZON_PRODUCTS_IMPORT_JOB_TYPE]: 'Ozon',
}

/** Код канала для цвета бейджа. Неизвестный тип остаётся нейтральным (null → default). */
const channelCodeByJobType: Record<string, string | null> = {
  [PRODUCTS_IMPORT_JOB_TYPE]: 'wildberries',
  [OZON_PRODUCTS_IMPORT_JOB_TYPE]: 'ozon',
}

type JobStatusFilterValue = 'all' | 'pending' | 'running' | 'success' | 'failed' | 'cancelled'

const STATUS_FILTERS: readonly JobStatusFilterValue[] = [
  'all',
  'pending',
  'running',
  'success',
  'failed',
  'cancelled',
]

const STATUS_OPTIONS: readonly { value: JobStatusFilterValue; label: string }[] = [
  { value: 'all', label: 'Все статусы' },
  { value: 'pending', label: 'Ожидание' },
  { value: 'running', label: 'Выполняется' },
  { value: 'success', label: 'Успешно' },
  { value: 'failed', label: 'Ошибка' },
  { value: 'cancelled', label: 'Отменено' },
]

const STATUS_API_BY_FILTER: Record<Exclude<JobStatusFilterValue, 'all'>, ProductImportStatus> = {
  pending: ProductImportStatus.Pending,
  running: ProductImportStatus.Running,
  success: ProductImportStatus.Success,
  failed: ProductImportStatus.Failed,
  cancelled: ProductImportStatus.Cancelled,
}

type MarketplaceFilterValue = 'all' | 'wildberries' | 'ozon'

const MARKETPLACE_FILTERS: readonly MarketplaceFilterValue[] = ['all', 'wildberries', 'ozon']

const MARKETPLACE_OPTIONS: readonly { value: MarketplaceFilterValue; label: string }[] = [
  { value: 'all', label: 'Все маркетплейсы' },
  { value: 'wildberries', label: 'Wildberries' },
  { value: 'ozon', label: 'Ozon' },
]

/** Фильтр маркетплейса — это выбор типов заданий: чужие задачи (заказы) сюда не попадают. */
const MARKETPLACE_TYPES: Record<MarketplaceFilterValue, ProductImportJobType[]> = {
  all: [PRODUCTS_IMPORT_JOB_TYPE, OZON_PRODUCTS_IMPORT_JOB_TYPE],
  wildberries: [PRODUCTS_IMPORT_JOB_TYPE],
  ozon: [OZON_PRODUCTS_IMPORT_JOB_TYPE],
}

/**
 * Фильтры, страница и сортировка живут в адресе: Back, ссылка и перезагрузка возвращают
 * ту же выборку, а сервер получает ровно те параметры, что видит пользователь.
 */
const list = useServerListQuery<JobStatusFilterValue, ProductImportSortKey, ProductImportJob, undefined>({
  statuses: STATUS_FILTERS,
  defaultStatus: 'all',
  sorts: PRODUCT_IMPORT_SORT_KEYS,
  defaultSort: 'createdAt',
  defaultDirection: 'desc',
  pageSizes: DATA_GRID_PAGE_SIZES,
  defaultPageSize: 25,
  filters: [
    { key: 'marketplace', values: MARKETPLACE_FILTERS, defaultValue: 'all' },
  ],
  fetchPage: async ({
    status,
    page,
    pageSize,
    sort,
    direction,
    filters,
  }, signal) => {
    const marketplace: MarketplaceFilterValue = (MARKETPLACE_FILTERS as readonly string[]).includes(filters.marketplace)
      ? filters.marketplace as MarketplaceFilterValue
      : 'all'

    const response = await integrationsApi.getProductImports({
      types: MARKETPLACE_TYPES[marketplace],
      status: status === 'all' ? undefined : STATUS_API_BY_FILTER[status],
      page,
      pageSize,
      sortBy: sort,
      sortDir: direction,
    }, signal)

    return {
      items: response.jobs,
      totalCount: response.totalCount,
      page: response.page,
    }
  },
  fallbackMessage: 'Не удалось загрузить задачи импорта',
  initialCounts: undefined,
})

const connectionsResource = useAsyncResource<Connection[]>({
  fetcher: (signal) => integrationsApi.getConnections(signal),
  fallbackMessage: 'Не удалось загрузить подключения',
})

const jobs: ComputedRef<ProductImportJob[]> = list.items
const totalCount = list.totalCount
const connections: ComputedRef<Connection[]> = computed<Connection[]>(
  () => connectionsResource.data.value ?? [],
)
const statusFilter: ComputedRef<JobStatusFilterValue> = list.status
const marketplace: ComputedRef<MarketplaceFilterValue> = computed<MarketplaceFilterValue>(() => {
  const raw: string = list.filters.value.marketplace
  return (MARKETPLACE_FILTERS as readonly string[]).includes(raw)
    ? raw as MarketplaceFilterValue
    : 'all'
})

const statusSelectModel = computed<string>({
  get: () => statusFilter.value,
  set: (value: string) => list.setStatus(value),
})

const marketplaceSelectModel = computed<string>({
  get: () => marketplace.value,
  set: (value: string) => list.setFilter('marketplace', value),
})

const {
  paginationModel,
  sortingModel,
  handlePaginationChange,
  handleSortingChange,
} = useServerListGrid(list, isProductImportSortKey)

const columnVisibility: Ref<VisibilityState> = useColumnVisibilityPreference('delobytes.product-imports.columns')
const rowSelection = ref<RowSelectionState>({})

/**
 * Скелетон показываем только пока данных нет вовсе: при фоновом опросе таблица обязана
 * оставаться на месте, иначе каждая итерация размонтирует её.
 */
const isInitialLoading: ComputedRef<boolean> = computed<boolean>(
  () => list.isInitialLoading.value || connectionsResource.isInitialLoading.value,
)
/** Сбой задач без данных: показываем блок ошибки на месте таблицы. */
const jobsFailureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() => {
  const error: ApiError | null = list.error.value
  return error && list.items.value.length === 0
    ? describeFailure(error, 'Не удалось загрузить задачи импорта')
    : null
})

/** Сбой подключений: своей таблицы у них нет, поэтому показываем отдельным баннером. */
const connectionsFailureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() => {
  const error: ApiError | null = connectionsResource.error.value
  return error && connectionsResource.isLoadingError.value
    ? describeFailure(error, 'Не удалось загрузить подключения')
    : null
})

const connectionsLoaded: ComputedRef<boolean> = computed<boolean>(
  () => connectionsResource.status.value === 'success',
)

const selectContentClass = 'z-[110] pointer-events-auto'

const isManualRefreshing = ref<boolean>(false)
const isLaunchDialogOpen = ref<boolean>(false)
const isStarting = ref<boolean>(false)
const selectedConnectionId = ref<string>('')

/** Время последнего успешного опроса в формате ЧЧ:ММ:СС. */
const lastUpdatedLabel: ComputedRef<string | null> = computed<string | null>(() => {
  const updatedAt: number | null = list.lastUpdatedAt.value
  if (updatedAt === null) {
    return null
  }
  return new Date(updatedAt).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
})

const isJobActive = (job: ProductImportJob): boolean =>
  job.status === ProductImportStatus.Pending || job.status === ProductImportStatus.Running

const hasActiveJobs = computed<boolean>(() => jobs.value.some(isJobActive))

const hasActiveFilters: ComputedRef<boolean> = computed<boolean>(
  () => statusFilter.value !== 'all' || marketplace.value !== 'all',
)

const activeEligibleConnections = computed<Connection[]>(() =>
  connections.value.filter(
    c => c.isActive && IMPORTABLE_TEMPLATE_CODES.includes(c.templateCode),
  ),
)

const jobTypeForConnection = (connection: Connection): ProductImportJobType | null =>
  jobTypeByTemplateCode[connection.templateCode] ?? null

/** Задание этого подключения и его типа импорта уже в работе — запускать второе нельзя. */
const hasRunningJobFor = (connection: Connection): boolean => {
  const type = jobTypeForConnection(connection)
  if (!type) {
    return false
  }
  return jobs.value.some(job => job.connectionId === connection.id && job.type === type && isJobActive(job))
}

const selectedConnection = computed<Connection | null>(() =>
  activeEligibleConnections.value.find(c => c.id === selectedConnectionId.value) ?? null,
)

const selectedJobType = computed<ProductImportJobType | null>(() =>
  selectedConnection.value ? jobTypeForConnection(selectedConnection.value) : null,
)

const canSubmitLaunch = computed<boolean>(() =>
  isAdministrator.value
  && !isStarting.value
  && selectedConnection.value !== null
  && selectedJobType.value !== null
  && !hasRunningJobFor(selectedConnection.value),
)

const connectionOptionLabel = (connection: Connection): string => {
  const marketplaceLabel = connection.templateDisplayName || connection.templateCode
  return `${marketplaceLabel} · ${connection.id.slice(0, 8)}`
}

const recordsProcessed = (job: ProductImportJob): number => {
  return job.recordsCreated + job.recordsUpdated + job.recordsSkipped + job.recordsFailed
}

const formatDate = (dateStr: string | null): string => {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const getStatusBadgeVariant = (
  status: string,
): 'default' | 'secondary' | 'destructive' | 'success' | 'warning' => {
  switch (status) {
    case ProductImportStatus.Success:
      return 'success'
    case ProductImportStatus.Running:
      return 'secondary'
    case ProductImportStatus.Failed:
      return 'destructive'
    default:
      return 'secondary'
  }
}

const getStatusLabel = (job: ProductImportJob): string => {
  if (job.status === ProductImportStatus.Pending && job.notBefore) {
    return 'Отложено'
  }
  switch (job.status) {
    case ProductImportStatus.Pending: return 'Ожидание'
    case ProductImportStatus.Running: return 'Выполняется'
    case ProductImportStatus.Success: return 'Успешно'
    case ProductImportStatus.Failed: return 'Ошибка'
    case ProductImportStatus.Cancelled: return 'Отменено'
    default: return job.status
  }
}

/** Неизвестный тип не выдаём за Wildberries: показываем сам токен. */
const marketplaceForJob = (job: ProductImportJob): string =>
  marketplaceByJobType[job.type] ?? job.type

const columns = computed<ColumnDef<ProductImportJob, unknown>[]>(() => [
  {
    id: 'createdAt',
    accessorKey: 'createdAt',
    enableSorting: true,
    enableHiding: true,
    meta: { title: 'Создана' },
    header: 'Создана',
    cell: ({ row }) => h(
      'span',
      { class: 'font-medium whitespace-nowrap' },
      formatDate(row.original.createdAt),
    ),
  },
  {
    id: 'marketplace',
    accessorFn: (job: ProductImportJob) => job.type,
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Маркетплейс' },
    header: 'Маркетплейс',
    cell: ({ row }) => h(
      Badge,
      { variant: channelDisplay(channelCodeByJobType[row.original.type]).variant },
      () => marketplaceForJob(row.original),
    ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Статус' },
    header: 'Статус',
    cell: ({ row }) => h('div', { class: 'flex items-center gap-2' }, [
      isJobActive(row.original)
        ? h(Spinner, { class: 'size-3.5 shrink-0' })
        : null,
      h(
        Badge,
        { variant: getStatusBadgeVariant(row.original.status) },
        () => getStatusLabel(row.original),
      ),
    ]),
  },
  {
    id: 'completedAt',
    accessorKey: 'completedAt',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Завершена' },
    header: 'Завершена',
    cell: ({ row }) => h(
      'span',
      { class: 'whitespace-nowrap text-sm text-muted-foreground' },
      formatDate(row.original.completedAt),
    ),
  },
  {
    id: 'processed',
    accessorFn: (job: ProductImportJob) => recordsProcessed(job),
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Обработано' },
    header: () => h('span', { class: 'block w-full text-right' }, 'Обработано'),
    cell: ({ row }) => h(
      'div',
      { class: 'text-right tabular-nums text-sm' },
      String(recordsProcessed(row.original)),
    ),
  },
  {
    id: 'recordsCreated',
    accessorKey: 'recordsCreated',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Создано' },
    header: () => h('span', { class: 'block w-full text-right' }, 'Создано'),
    cell: ({ row }) => h(
      'div',
      { class: 'text-right tabular-nums text-sm' },
      String(row.original.recordsCreated),
    ),
  },
  {
    id: 'recordsUpdated',
    accessorKey: 'recordsUpdated',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Обновлено' },
    header: () => h('span', { class: 'block w-full text-right' }, 'Обновлено'),
    cell: ({ row }) => h(
      'div',
      { class: 'text-right tabular-nums text-sm' },
      String(row.original.recordsUpdated),
    ),
  },
  {
    id: 'recordsSkipped',
    accessorKey: 'recordsSkipped',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Пропущено' },
    header: () => h('span', { class: 'block w-full text-right' }, 'Пропущено'),
    cell: ({ row }) => h(
      'div',
      { class: 'text-right tabular-nums text-sm' },
      String(row.original.recordsSkipped),
    ),
  },
  {
    id: 'recordsFailed',
    accessorKey: 'recordsFailed',
    enableSorting: false,
    enableHiding: true,
    meta: { title: 'Ошибок' },
    header: () => h('span', { class: 'block w-full text-right' }, 'Ошибок'),
    cell: ({ row }) => h(
      'span',
      {
        class: row.original.recordsFailed > 0
          ? 'block text-right text-destructive font-medium tabular-nums text-sm'
          : 'block text-right tabular-nums text-sm',
      },
      String(row.original.recordsFailed),
    ),
  },
])

const loadConnections = async (): Promise<void> => {
  await connectionsResource.load()
}

/**
 * Возвращает признак успеха для usePolling: загрузчик резолвится без исключения,
 * поэтому бэкофф и остановку опроса можно включить только по явному результату.
 */
const loadJobs = async (): Promise<boolean> => {
  await list.refresh()
  return list.error.value === null
}

const loadData = async (): Promise<void> => {
  await Promise.all([loadConnections(), loadJobs()])
}

// Polling останавливается сам: когда на странице нет активных задач, после серии неудачных
// запросов и при размонтировании компонента (onUnmounted внутри usePolling).
const { start: startPolling } = usePolling(loadJobs, {
  interval: 2000,
  shouldContinue: () => hasActiveJobs.value,
  onError: (err) => console.error('Polling error:', err),
})

watch(hasActiveJobs, (active: boolean) => {
  if (active) {
    startPolling()
  }
})

const openLaunchDialog = (): void => {
  if (!isAdministrator.value || activeEligibleConnections.value.length === 0) {
    return
  }
  // Выбор всегда начинается пустым: целевой маркетплейс должен быть явным.
  selectedConnectionId.value = ''
  isLaunchDialogOpen.value = true
}

const handleLaunchDialogOpenChange = (open: boolean): void => {
  // Пока POST в полёте, диалог не закрываем: иначе пользователь потеряет контекст ошибки.
  if (isStarting.value && !open) {
    return
  }
  isLaunchDialogOpen.value = open
  if (!open) {
    selectedConnectionId.value = ''
  }
}

const startImport = async (): Promise<void> => {
  const connection = selectedConnection.value
  const type = selectedJobType.value

  if (!connection || !type || !canSubmitLaunch.value) {
    return
  }

  isStarting.value = true
  try {
    await integrationsApi.createProductImport(type, { connectionId: connection.id })
    toast.success(`Импорт карточек ${marketplaceByJobType[type] ?? connection.templateDisplayName} запущен`)
    isLaunchDialogOpen.value = false
    selectedConnectionId.value = ''
    await loadJobs()
  } catch (error: unknown) {
    toast.error(failureMessage(toApiError(error, 'Не удалось запустить импорт')))
  } finally {
    isStarting.value = false
  }
}

const refreshJobs = async (): Promise<void> => {
  isManualRefreshing.value = true
  try {
    await loadJobs()
  } finally {
    isManualRefreshing.value = false
  }
}

onMounted(async () => {
  await loadConnections()
  if (hasActiveJobs.value) {
    startPolling()
  }
})
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <!-- Шапка -->
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold">
          Импорт товаров
        </h1>
        <p class="text-sm text-muted-foreground">
          История задач импорта карточек из Wildberries и Ozon.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <span
          v-if="lastUpdatedLabel"
          class="text-xs text-muted-foreground tabular-nums"
        >
          Обновлено в {{ lastUpdatedLabel }}
        </span>
        <Button
          variant="outline"
          size="icon"
          :disabled="isInitialLoading || isManualRefreshing"
          aria-label="Обновить"
          @click="refreshJobs"
        >
          <RefreshCw
            class="size-4"
            :class="{ 'animate-spin': isManualRefreshing }"
          />
        </Button>
        <Button
          v-if="isAdministrator"
          :disabled="isInitialLoading || activeEligibleConnections.length === 0"
          class="gap-2"
          @click="openLaunchDialog"
        >
          <Plus class="size-4" />
          Запустить импорт
        </Button>
      </div>
    </div>

    <!-- Сбой подключений: их список грузится отдельно от задач, поэтому показываем баннером -->
    <div
      v-if="connectionsFailureCopy"
      class="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex items-center justify-between gap-4"
    >
      <div class="flex flex-col gap-1">
        <p class="text-sm font-medium">
          {{ connectionsFailureCopy.title }}
        </p>
        <p class="text-sm text-muted-foreground">
          {{ connectionsFailureCopy.description }}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        class="shrink-0"
        @click="loadConnections"
      >
        Повторить
      </Button>
    </div>

    <!-- Баннер: нет ни одного активного подключения с поддержкой импорта карточек -->
    <div
      v-else-if="!isInitialLoading && connectionsLoaded && activeEligibleConnections.length === 0"
      class="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4"
    >
      <p class="text-sm text-muted-foreground">
        Для запуска импорта необходимо активное подключение Wildberries или Ozon.
      </p>
      <Button
        variant="outline"
        size="sm"
        class="shrink-0 gap-2"
        @click="router.push({ name: 'sales-channels' })"
      >
        <ArrowRightLeft class="size-4" />
        Настроить интеграцию
      </Button>
    </div>

    <!-- Фильтры -->
    <div class="flex flex-wrap items-center gap-2">
      <Select v-model="marketplaceSelectModel">
        <SelectTrigger
          class="w-full sm:w-56"
          aria-label="Маркетплейс"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent :class="selectContentClass">
          <SelectItem
            v-for="option in MARKETPLACE_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </SelectItem>
        </SelectContent>
      </Select>
      <Select v-model="statusSelectModel">
        <SelectTrigger
          class="w-full sm:w-52"
          aria-label="Статус"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent :class="selectContentClass">
          <SelectItem
            v-for="option in STATUS_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <!-- Ошибка загрузки: важнее пустого состояния, иначе недоступный бэкенд выглядит как «задач ещё нет» -->
    <ErrorState
      v-if="jobsFailureCopy && jobs.length === 0"
      variant="embedded"
      :title="jobsFailureCopy.title"
      :description="jobsFailureCopy.description"
      retry-label="Повторить"
      @retry="loadData"
    />

    <DataGrid
      v-else
      v-model:column-visibility="columnVisibility"
      v-model:row-selection="rowSelection"
      :pagination="paginationModel"
      :sorting="sortingModel"
      :data="jobs"
      :columns="columns"
      :total-count="totalCount"
      :is-loading="list.isInitialLoading.value"
      :aria-busy="list.isRefetching.value"
      :selectable="false"
      @update:pagination="handlePaginationChange"
      @update:sorting="handleSortingChange"
    >
      <template #empty>
        <div class="flex flex-col items-center justify-center gap-3 text-center">
          <div class="size-12 rounded-full bg-muted flex items-center justify-center">
            <Download class="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 class="font-semibold">
              {{ hasActiveFilters ? 'Ничего не найдено' : 'Задач импорта ещё нет' }}
            </h3>
            <p class="text-sm text-muted-foreground">
              <template v-if="hasActiveFilters">
                Измените фильтры маркетплейса или статуса
              </template>
              <template v-else>
                Запустите первый импорт карточек из Wildberries или Ozon.
              </template>
            </p>
          </div>
          <Button
            v-if="!hasActiveFilters && isAdministrator && activeEligibleConnections.length > 0"
            :disabled="isInitialLoading"
            variant="outline"
            class="gap-2 mt-2"
            @click="openLaunchDialog"
          >
            <Plus class="size-4" />
            Запустить импорт
          </Button>
          <Button
            v-else-if="!hasActiveFilters && isAdministrator && connectionsLoaded"
            variant="outline"
            class="gap-2 mt-2"
            @click="router.push({ name: 'sales-channels' })"
          >
            <ArrowRightLeft class="size-4" />
            Настроить интеграцию
          </Button>
        </div>
      </template>
    </DataGrid>

    <!-- Диалог запуска импорта -->
    <DialogRoot
      :open="isLaunchDialogOpen"
      @update:open="handleLaunchDialogOpenChange"
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogContent
          class="data-[state=open]:animate-contentShow bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[85vh] w-[90vw] max-w-[500px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]"
          @escape-key-down="isStarting ? $event.preventDefault() : undefined"
        >
          <DialogTitle class="text-foreground m-0 text-lg font-semibold">
            Запустить импорт карточек
          </DialogTitle>
          <DialogDescription class="text-muted-foreground mt-2 mb-4 text-sm leading-normal">
            Импорт карточек из выбранного подключения. Задача выполняется в фоне, прогресс и результат
            появятся в истории ниже.
          </DialogDescription>

          <div class="flex flex-col gap-1">
            <Label for="import-connection">Подключение</Label>
            <Select v-model="selectedConnectionId">
              <SelectTrigger
                id="import-connection"
                class="mt-1 w-full"
              >
                <SelectValue placeholder="Выберите подключение" />
              </SelectTrigger>
              <SelectContent :class="selectContentClass">
                <SelectItem
                  v-for="connection in activeEligibleConnections"
                  :key="connection.id"
                  :value="connection.id"
                  :disabled="hasRunningJobFor(connection)"
                >
                  <span class="flex flex-col">
                    <span>{{ connectionOptionLabel(connection) }}</span>
                    <span
                      v-if="hasRunningJobFor(connection)"
                      class="text-xs text-muted-foreground"
                    >
                      Импорт уже выполняется
                    </span>
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
            <p
              v-if="selectedConnection && selectedConnection.templateCode === 'ozon'"
              class="text-xs text-muted-foreground mt-1"
            >
              Будут импортированы только видимые карточки, доступные к продаже на Ozon.
            </p>
            <p
              v-if="selectedConnection && hasRunningJobFor(selectedConnection)"
              class="text-xs text-warning mt-1"
            >
              Для этого подключения импорт уже выполняется. Дождитесь завершения текущей задачи.
            </p>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <DialogClose as-child>
              <Button
                variant="outline"
                :disabled="isStarting"
              >
                Отмена
              </Button>
            </DialogClose>
            <Button
              :disabled="!canSubmitLaunch"
              class="gap-2"
              @click="startImport"
            >
              <Spinner
                v-if="isStarting"
                class="size-4"
              />
              Запустить импорт
            </Button>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
