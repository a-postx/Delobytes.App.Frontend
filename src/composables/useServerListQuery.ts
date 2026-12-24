import { computed, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { useListQueryState } from '@/composables/useListQueryState'
import type { UseListQueryStateOptions } from '@/composables/useListQueryState'
import type { ApiError } from '@/types/errors'

/** Состояние выборки, которое уходит на сервер. Собирается из адреса, а не из локальных копий. */
export interface ServerListRequest<Status extends string, Sort extends string> {
  status: Status
  search: string | null
  page: number
  pageSize: number
  sort: Sort
  direction: 'asc' | 'desc'
  /** Дополнительные фильтры страницы; пустой объект, если их нет. */
  filters: Record<string, string>
}

/**
 * Форма ответа, общая для списочных эндпоинтов: строки одной страницы и её метаданные.
 * Различия в именах строк и в наборе счётчиков закрываются параметрами типа.
 */
export interface ServerListPage<Item, Counts> {
  items: Item[]
  totalCount?: number
  page?: number
  statusCounts?: Counts
}

export interface UseServerListQueryOptions<Status extends string, Sort extends string, Item, Counts>
  extends UseListQueryStateOptions<Status, Sort> {
  /** Запрос одной страницы. Адрес — единственный источник аргументов, поэтому их даёт composable. */
  fetchPage: (
    request: ServerListRequest<Status, Sort>,
    signal?: AbortSignal,
  ) => Promise<ServerListPage<Item, Counts>>
  fallbackMessage: string
  /** Счётчики вкладок до первого ответа: подписи рисуются сразу, без «мигания» нулей. */
  initialCounts: Counts
  /** Побочное действие страницы после успешной загрузки (например, раскрыть контекстную строку). */
  onLoaded?: () => void
}

export interface UseServerListQuery<Status extends string, Sort extends string, Item, Counts> {
  status: ComputedRef<Status>
  search: ComputedRef<string | null>
  /** Значение поля поиска: набор текста не ждёт навигации, адрес обновляется после паузы. */
  searchInput: Ref<string>
  page: ComputedRef<number>
  pageSize: ComputedRef<number>
  sort: ComputedRef<Sort>
  direction: ComputedRef<'asc' | 'desc'>
  /** Ключ выборки: меняется ровно тогда, когда нужен новый запрос. */
  stateKey: ComputedRef<string>
  /** Значение вкладки; неизвестное значение отбрасывается белым списком `statuses`. */
  setStatus: (status: string) => void
  /** Дополнительные фильтры из адреса; значения проверены белыми списками страницы. */
  filters: ComputedRef<Record<string, string>>
  setFilter: (key: string, value: string) => void
  setPage: (page: number, pageSize?: number) => void
  setSort: (sort: Sort, direction: 'asc' | 'desc') => void
  writeQuery: (patch: Record<string, string | undefined>) => void
  items: ComputedRef<Item[]>
  totalCount: Ref<number>
  statusCounts: Ref<Counts>
  isInitialLoading: ComputedRef<boolean>
  isRefetching: ComputedRef<boolean>
  /** Момент последнего успешного ответа (ms), null пока данных нет. */
  lastUpdatedAt: Ref<number | null>
  error: Ref<ApiError | null>
  /** Повторить текущую выборку, не меняя адрес. */
  refresh: () => Promise<void>
  /** Обновить список после изменения данных: пустая последняя страница откатывается назад. */
  reload: () => Promise<void>
  /** Подменить строки уже загруженной страницы без нового запроса. */
  replaceItems: (items: Item[]) => void
}

/**
 * Серверный список, состояние которого живёт в адресе страницы.
 *
 * Повторяет один инвариант на всех страницах: `search`/`status`/`page`/`size`/`sort` читаются
 * из query, каждая смена выборки — один запрос, а страница, которую реально отдал сервер,
 * записывается обратно в адрес. Локальных копий этих значений держать нельзя: Back, ссылка
 * и перезагрузка должны восстанавливать ту же выборку.
 */
export function useServerListQuery<Status extends string, Sort extends string, Item, Counts>(
  options: UseServerListQueryOptions<Status, Sort, Item, Counts>,
): UseServerListQuery<Status, Sort, Item, Counts> {
  const state = useListQueryState<Status, Sort>(options)

  const resource = useAsyncResource<ServerListPage<Item, Counts>>({
    fetcher: (signal) => options.fetchPage({
      status: state.status.value,
      search: state.search.value,
      page: state.page.value,
      pageSize: state.pageSize.value,
      sort: state.sort.value,
      direction: state.direction.value,
      filters: state.filters.value,
    }, signal),
    fallbackMessage: options.fallbackMessage,
  })

  const items: ComputedRef<Item[]> = computed<Item[]>(() => resource.data.value?.items ?? [])
  const totalCount = ref<number>(0)
  const statusCounts = ref<Counts>(options.initialCounts) as Ref<Counts>

  /**
   * Выборка, под которую уже сходил запрос. Сравнение с ней отделяет наши же записи в адрес
   * (нормализация страницы) от настоящей смены фильтров.
   */
  let appliedStateKey: string | null = null

  const refresh = async (): Promise<void> => {
    const requestedPage: number = state.page.value
    appliedStateKey = state.stateKeyFor(requestedPage)

    const response: ServerListPage<Item, Counts> | null = await resource.load()

    // Устаревший ответ не должен ни перезаписать счётчики, ни сбить учёт состояния.
    if (response === null) {
      return
    }

    totalCount.value = response.totalCount ?? response.items.length

    if (response.statusCounts !== undefined) {
      statusCounts.value = response.statusCounts
    }

    // Сервер мог отдать последнюю существующую страницу вместо запрошенной: записываем факт,
    // но не перезапрашиваем те же строки — адрес изменится, ключ совпадёт, запрос не уйдёт.
    const servedPage: number = response.page ?? requestedPage
    if (servedPage !== requestedPage) {
      appliedStateKey = state.stateKeyFor(servedPage)
      state.setPage(servedPage)
    }

    options.onLoaded?.()
  }

  const reload = async (): Promise<void> => {
    await refresh()

    // Последняя строка страницы могла исчезнуть: без шага назад грид показал бы «ничего не найдено»
    // при непустом справочнике.
    if (items.value.length === 0 && state.page.value > 1) {
      state.setPage(state.page.value - 1)
    }
  }

  const replaceItems = (next: Item[]): void => {
    const current: ServerListPage<Item, Counts> | null = resource.data.value
    if (current === null) {
      return
    }
    // `items` — вычисляемое значение, а shallowRef внутри ресурса замечает только замену ответа.
    resource.data.value = { ...current, items: next }
  }

  watch(
    () => state.stateKey.value,
    () => {
      if (state.stateKey.value === appliedStateKey) {
        return
      }
      void refresh()
    },
    { immediate: true },
  )

  return {
    status: state.status,
    search: state.search,
    searchInput: state.searchInput,
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort,
    direction: state.direction,
    stateKey: state.stateKey,
    setStatus: state.setStatus,
    filters: state.filters,
    setFilter: state.setFilter,
    setPage: state.setPage,
    setSort: state.setSort,
    writeQuery: state.writeQuery,
    items,
    totalCount,
    statusCounts,
    isInitialLoading: resource.isInitialLoading,
    isRefetching: resource.isRefetching,
    lastUpdatedAt: resource.lastUpdatedAt,
    error: resource.error,
    refresh,
    reload,
    replaceItems,
  }
}
