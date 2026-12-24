import { computed, onUnmounted, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { queryValue } from '@/utils/routeQuery'

/**
 * Имена параметров запроса, которыми страница списка описывает своё состояние.
 * Умолчания совпадают с `/finance/products`, чтобы одинаковые выборки выглядели одинаково.
 */
export interface ListQueryKeys {
  search: string
  status: string
  page: string
  size: string
  sort: string
  dir: string
}

export const LIST_QUERY_KEYS: ListQueryKeys = {
  search: 'search',
  status: 'status',
  page: 'page',
  size: 'size',
  sort: 'sort',
  dir: 'dir',
}

const DEFAULT_MAX_SEARCH_LENGTH = 200
const DEFAULT_SEARCH_DEBOUNCE_MS = 300

/** Дополнительный фильтр списка: query-ключ и допустимые значения. */
export interface ListQueryFilter {
  /** Имя параметра в адресе. */
  key: string
  /** Значения, которые страница умеет обрабатывать; остальные откатываются к умолчанию. */
  values: readonly string[]
  defaultValue: string
}

export interface UseListQueryStateOptions<Status extends string, Sort extends string> {
  /** Допустимые значения вкладок: неизвестное значение в адресе откатывается к `defaultStatus`. */
  statuses: readonly Status[]
  defaultStatus: Status
  /** Допустимые ключи сортировки: неизвестный ключ откатывается к `defaultSort`. */
  sorts: readonly Sort[]
  defaultSort: Sort
  defaultDirection: 'asc' | 'desc'
  pageSizes: readonly number[]
  defaultPageSize: number
  maxSearchLength?: number
  searchDebounceMs?: number
  keys?: Partial<ListQueryKeys>
  /** Дополнительные фильтры страницы, живущие в адресе наравне с вкладкой и поиском. */
  filters?: readonly ListQueryFilter[]
}

export interface ListQueryState<Status extends string, Sort extends string> {
  status: ComputedRef<Status>
  /** Нормализованный поиск из адреса; `null` — поиск не задан. */
  search: ComputedRef<string | null>
  /** Значение поля ввода: набор текста не ждёт навигации, адрес обновляется после паузы. */
  searchInput: Ref<string>
  /** Номер страницы, 1-based. */
  page: ComputedRef<number>
  pageSize: ComputedRef<number>
  sort: ComputedRef<Sort>
  direction: ComputedRef<'asc' | 'desc'>
  /** Ключ состояния: меняется ровно тогда, когда нужен новый запрос к серверу. */
  stateKey: ComputedRef<string>
  /** Тот же ключ для страницы, которую вернул сервер. */
  stateKeyFor: (page: number) => string
  /** Смена вкладки всегда снимает номер страницы: он принадлежит прежней выборке. */
  setStatus: (status: string) => void
  /** Текущие дополнительные фильтры; ключи — из `options.filters`. */
  filters: ComputedRef<Record<string, string>>
  /** Смена дополнительного фильтра сбрасывает страницу и не принимает значения вне белого списка. */
  setFilter: (key: string, value: string) => void
  setPage: (page: number, pageSize?: number) => void
  setSort: (sort: string, direction: 'asc' | 'desc') => void
  /**
   * Записать или удалить параметры адреса, которыми владеет страница, а не список
   * (например, контекст перехода). Пишутся тем же снимком, что и состояние списка,
   * иначе две независимые записи затёрли бы друг друга.
   */
  writeQuery: (patch: Record<string, string | undefined>) => void
}

/**
 * Состояние серверного списка, единственным источником которого служит адрес страницы.
 *
 * Так `Back` из карточки возвращает ту же выборку, ссылка открывается у коллеги, а перезагрузка
 * ничего не теряет: читать состояние больше неоткуда. Значения из адреса проверяются здесь же,
 * поэтому мусор в параметрах не ломает запрос, а тихо откатывается к умолчаниям.
 */
export function useListQueryState<Status extends string, Sort extends string>(
  options: UseListQueryStateOptions<Status, Sort>,
): ListQueryState<Status, Sort> {
  const route = useRoute()
  const router = useRouter()

  const keys: ListQueryKeys = {
    search: options.keys?.search ?? LIST_QUERY_KEYS.search,
    status: options.keys?.status ?? LIST_QUERY_KEYS.status,
    page: options.keys?.page ?? LIST_QUERY_KEYS.page,
    size: options.keys?.size ?? LIST_QUERY_KEYS.size,
    sort: options.keys?.sort ?? LIST_QUERY_KEYS.sort,
    dir: options.keys?.dir ?? LIST_QUERY_KEYS.dir,
  }

  const maxSearchLength: number = options.maxSearchLength ?? DEFAULT_MAX_SEARCH_LENGTH
  const searchDebounceMs: number = options.searchDebounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS

  const filterDefs: readonly ListQueryFilter[] = options.filters ?? []
  const filterDefsByKey: Map<string, ListQueryFilter> = new Map<string, ListQueryFilter>(
    filterDefs.map((def: ListQueryFilter) => [def.key, def]),
  )

  /**
   * Снимок запроса между записями в одном тике. `router.replace` асинхронен, а грид на клик по
   * заголовку успевает выпустить и новую сортировку, и сброс страницы: без склейки вторая запись
   * прочитала бы ещё не обновлённый `route.query` и затёрла первую.
   */
  let draftQuery: Record<string, string> | null = null

  const collectQuery = (): Record<string, string> => {
    if (draftQuery !== null) {
      return { ...draftQuery }
    }

    const query: Record<string, string> = {}
    for (const [key, value] of Object.entries(route.query)) {
      if (typeof value === 'string' && value.length > 0) {
        query[key] = value
      }
    }

    return query
  }

  const writeQuery = (patch: Record<string, string | undefined>): void => {
    const next: Record<string, string> = collectQuery()

    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value.length === 0) {
        delete next[key]
      } else {
        next[key] = value
      }
    }

    draftQuery = next
    void router.replace({ query: next })
  }

  // Любая своя или чужая навигация делает снимок неактуальным: новый адрес и есть новое состояние.
  watch(() => route.fullPath, () => {
    draftQuery = null
  })

  const normalizeSearch = (value: string): string => value.trim().slice(0, maxSearchLength)

  const isStatus = (value: string | null): value is Status =>
    value !== null && (options.statuses as readonly string[]).includes(value)

  const isSort = (value: string | null): value is Sort =>
    value !== null && (options.sorts as readonly string[]).includes(value)

  const status: ComputedRef<Status> = computed<Status>(() => {
    const raw: string | null = queryValue(route.query[keys.status])
    return isStatus(raw) ? raw : options.defaultStatus
  })

  const search: ComputedRef<string | null> = computed<string | null>(() => {
    const normalized: string = normalizeSearch(queryValue(route.query[keys.search]) ?? '')
    return normalized.length > 0 ? normalized : null
  })

  const page: ComputedRef<number> = computed<number>(() => {
    const raw: number = Number(queryValue(route.query[keys.page]))
    return Number.isInteger(raw) && raw >= 1 ? raw : 1
  })

  const pageSize: ComputedRef<number> = computed<number>(() => {
    const raw: number = Number(queryValue(route.query[keys.size]))
    return options.pageSizes.includes(raw) ? raw : options.defaultPageSize
  })

  const sort: ComputedRef<Sort> = computed<Sort>(() => {
    const raw: string | null = queryValue(route.query[keys.sort])
    return isSort(raw) ? raw : options.defaultSort
  })

  const direction: ComputedRef<'asc' | 'desc'> = computed<'asc' | 'desc'>(() => {
    const raw: string | null = queryValue(route.query[keys.dir])

    if (raw === 'asc') {
      return 'asc'
    }

    if (raw === 'desc') {
      return 'desc'
    }

    return options.defaultDirection
  })

  const filters: ComputedRef<Record<string, string>> = computed<Record<string, string>>(() => {
    const result: Record<string, string> = {}

    for (const def of filterDefs) {
      const raw: string | null = queryValue(route.query[def.key])
      result[def.key] = raw !== null && def.values.includes(raw) ? raw : def.defaultValue
    }

    return result
  })

  const stateKeyFor = (pageNumber: number): string =>
    JSON.stringify([
      status.value,
      search.value,
      pageNumber,
      pageSize.value,
      sort.value,
      direction.value,
      filters.value,
    ])

  const stateKey: ComputedRef<string> = computed<string>(() => stateKeyFor(page.value))

  const setStatus = (next: string): void => {
    if (!isStatus(next)) {
      return
    }

    writeQuery({
      [keys.status]: next === options.defaultStatus ? undefined : next,
      [keys.page]: undefined,
    })
  }

  const setFilter = (key: string, next: string): void => {
    const def: ListQueryFilter | undefined = filterDefsByKey.get(key)

    if (def === undefined || !def.values.includes(next)) {
      return
    }

    writeQuery({
      [def.key]: next === def.defaultValue ? undefined : next,
      [keys.page]: undefined,
    })
  }

  const setPage = (nextPage: number, nextPageSize?: number): void => {
    const safePage: number = Number.isInteger(nextPage) && nextPage >= 1 ? nextPage : 1
    const safeSize: number = nextPageSize !== undefined && options.pageSizes.includes(nextPageSize)
      ? nextPageSize
      : pageSize.value

    writeQuery({
      [keys.page]: safePage > 1 ? String(safePage) : undefined,
      [keys.size]: safeSize === options.defaultPageSize ? undefined : String(safeSize),
    })
  }

  const setSort = (nextSort: string, nextDirection: 'asc' | 'desc'): void => {
    if (!isSort(nextSort)) {
      return
    }

    // Умолчание не пишется в адрес отдельным ключом: чистый список должен оставаться чистым.
    const isDefault: boolean =
      nextSort === options.defaultSort && nextDirection === options.defaultDirection

    writeQuery({
      [keys.sort]: isDefault ? undefined : nextSort,
      [keys.dir]: isDefault ? undefined : nextDirection,
    })
  }

  const searchInput = ref<string>(search.value ?? '')
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

  // Адрес изменился не набором текста (Back, ссылка), а поле всё ещё показывает старое.
  watch(search, (value: string | null) => {
    if (normalizeSearch(searchInput.value) !== (value ?? '')) {
      searchInput.value = value ?? ''
    }
  })

  watch(searchInput, (value: string) => {
    if (searchDebounceTimer !== null) {
      clearTimeout(searchDebounceTimer)
    }

    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null
      const next: string | null = normalizeSearch(value) || null

      if (next === search.value) {
        return
      }

      writeQuery({ [keys.search]: next ?? undefined, [keys.page]: undefined })
    }, searchDebounceMs)
  })

  onUnmounted(() => {
    if (searchDebounceTimer !== null) {
      clearTimeout(searchDebounceTimer)
      searchDebounceTimer = null
    }
  })

  return {
    status,
    search,
    searchInput,
    page,
    pageSize,
    sort,
    direction,
    stateKey,
    stateKeyFor,
    setStatus,
    filters,
    setFilter,
    setPage,
    setSort,
    writeQuery,
  }
}
