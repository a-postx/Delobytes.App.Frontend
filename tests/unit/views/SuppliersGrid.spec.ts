import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, enableAutoUnmount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { computed, ref } from 'vue'
import type { GetSuppliersParams, GetSuppliersResponse, SupplierItem } from '@/services/api'

const canWrite = ref(true)

vi.mock('@/services/api', () => ({
  suppliersApi: {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  SUPPLIER_SORT_KEYS: ['name', 'inn', 'createdAt'],
  isSupplierSortKey: (value: unknown): boolean =>
    typeof value === 'string' && ['name', 'inn', 'createdAt'].includes(value),
}))
vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ canWrite: computed(() => canWrite.value) }),
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  const { routerMock } = await import('../helpers/listRoute')
  return { ...actual, ...routerMock }
})

import { suppliersApi } from '@/services/api'
import { applyRouteQuery, resetRoute, routeState } from '../helpers/listRoute'
import SuppliersView from '@/views/SuppliersView.vue'

/** Компонент живёт в общем адресе: неснятая копия продолжила бы писать в него. */
enableAutoUnmount(afterEach)

const getSuppliers = suppliersApi.getAll as ReturnType<typeof vi.fn>

/** Последний вызов `getAll`: аргумент — это то, что реально ушло на сервер. */
const lastCall = (): GetSuppliersParams | undefined =>
  getSuppliers.mock.calls.at(-1)?.[0] as GetSuppliersParams | undefined

const supplier = (overrides: Partial<SupplierItem> = {}): SupplierItem => ({
  id: 'supplier-1',
  inn: '7743013902',
  name: 'ООО Ромашка',
  description: 'Упаковка',
  phone: '+7 495 123-45-67',
  email: 'info@romashka.ru',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  ...overrides,
})

const response = (
  items: SupplierItem[],
  overrides: Partial<GetSuppliersResponse> = {},
): GetSuppliersResponse => ({
  items,
  totalCount: items.length,
  page: 1,
  pageSize: 25,
  statusCounts: { active: 2, inactive: 1, all: 3 },
  ...overrides,
})

const factory = (): VueWrapper => mount(SuppliersView, { attachTo: document.body })

const sortButton = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('thead button')
    .filter(button => button.attributes('role') !== 'checkbox')
    .find(candidate => candidate.text().includes(title))

const sortHeader = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('thead th').find(cell => cell.text().includes(title))

const searchField = (wrapper: VueWrapper) =>
  wrapper.find('[data-slot="search-input"] input')

/**
 * Список поставщиков живёт на сервере: фильтр по статусу, поиск, порядок и нарезка уходят
 * в запрос, а счётчики вкладок берутся из ответа. Клиентского фильтра по загруженной странице
 * больше нет, иначе пагинация показывала бы числа только для видимых строк.
 */
describe('SuppliersView status tabs', () => {
  beforeEach(() => {
    resetRoute('/catalogs/suppliers')
    vi.clearAllMocks()
    canWrite.value = true
    getSuppliers.mockResolvedValue(response([supplier()]))
  })

  it('renders the counts returned by the server', async () => {
    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Активные (2)')
    expect(wrapper.text()).toContain('Все (3)')
    expect(wrapper.text()).toContain('Неактивные (1)')
  })

  it('requests the counts together with the first page', async () => {
    factory()
    await flushPromises()

    expect(lastCall()).toMatchObject({
      isActive: true,
      page: 1,
      pageSize: 25,
      sortBy: 'name',
      sortDir: 'asc',
      includeCounts: true,
    })
  })

  it('drops the status parameter for the all tab', async () => {
    const wrapper = factory()
    await flushPromises()

    const allTab = wrapper.findAll('button').find(button => button.text().includes('Все'))
    await allTab?.trigger('click')
    await flushPromises()

    expect(lastCall()?.isActive).toBeUndefined()
  })

  it('requests inactive suppliers from the inactive tab', async () => {
    const wrapper = factory()
    await flushPromises()

    const inactiveTab = wrapper.findAll('button').find(button => button.text().includes('Неактивные'))
    await inactiveTab?.trigger('click')
    await flushPromises()

    expect(lastCall()).toMatchObject({ isActive: false })
  })
})

describe('SuppliersView server-side paging and sorting', () => {
  beforeEach(() => {
    resetRoute('/catalogs/suppliers')
    vi.clearAllMocks()
    canWrite.value = true
    getSuppliers.mockResolvedValue(response([supplier()], { totalCount: 60 }))
  })

  it('opens on the Название column, ascending', async () => {
    const wrapper = factory()
    await flushPromises()

    expect(sortHeader(wrapper, 'Название')?.attributes('aria-sort')).toBe('ascending')
  })

  it('reloads with the next page number when the page changes', async () => {
    // Сервер отвечает той страницей, которую попросили: иначе страница справедливо
    // откатилась бы к номеру из ответа.
    getSuppliers.mockImplementation((params?: GetSuppliersParams) => Promise.resolve(
      response([supplier()], { totalCount: 60, page: params?.page ?? 1 }),
    ))

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()

    expect(lastCall()).toMatchObject({ page: 2 })
    expect(wrapper.text()).toContain('26–50 из 60')
  })

  it('reloads with the new sortBy/sortDir when the ИНН header is clicked', async () => {
    const wrapper = factory()
    await flushPromises()

    await sortButton(wrapper, 'ИНН')?.trigger('click')
    await flushPromises()

    expect(lastCall()).toMatchObject({ sortBy: 'inn', sortDir: 'asc', page: 1 })
  })

  it('sends no request when a non-sortable header is clicked', async () => {
    const wrapper = factory()
    await flushPromises()

    const callsBefore = getSuppliers.mock.calls.length

    for (const title of ['Телефон', 'Email', 'Статус']) {
      expect(sortButton(wrapper, title)).toBeUndefined()
    }

    await flushPromises()

    expect(getSuppliers).toHaveBeenCalledTimes(callsBefore)
  })

  it('keeps the actions column out of the server query', async () => {
    const wrapper = factory()
    await flushPromises()

    expect(wrapper.find('[aria-label="Настроить колонки"]').exists()).toBe(true)
    expect(sortHeader(wrapper, 'Действия')).toBeUndefined()
    expect(lastCall()).toMatchObject({ sortBy: 'name' })
  })
})

describe('SuppliersView server-side search', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    canWrite.value = true
    getSuppliers.mockResolvedValue(response([supplier()]))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('sends the trimmed search to the server after the debounce', async () => {
    const wrapper = factory()
    await flushPromises()
    expect(getSuppliers).toHaveBeenCalledTimes(1)

    await searchField(wrapper).setValue('  ромашка  ')
    expect(getSuppliers).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(getSuppliers).toHaveBeenCalledTimes(2)
    expect(lastCall()).toMatchObject({ search: 'ромашка' })
  })

  it('sends one request for a burst of keystrokes', async () => {
    const wrapper = factory()
    await flushPromises()

    const field = searchField(wrapper)
    await field.setValue('р')
    await field.setValue('ро')
    await field.setValue('ром')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(getSuppliers).toHaveBeenCalledTimes(2)
  })

  it('drops a whitespace-only search', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('   ')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(lastCall()?.search).toBeUndefined()
  })

  it('does not claim the catalog is empty when the search found nothing', async () => {
    getSuppliers.mockResolvedValue(response([], { totalCount: 0 }))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Поставщики не добавлены')
    expect(wrapper.text()).toContain('Добавить первого')

    await searchField(wrapper).setValue('нет-такого-поставщика')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(wrapper.text()).toContain('Ничего не найдено')
    expect(wrapper.text()).not.toContain('Добавить первого')
  })
})

/**
 * Адрес — единственный источник выборки: поиск, вкладка, страница и порядок живут в query,
 * поэтому ссылку можно передать коллеге, а Back возвращает прежний набор.
 */
describe('SuppliersView list state in the address', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRoute('/catalogs/suppliers')
    canWrite.value = true
    getSuppliers.mockResolvedValue(response([supplier()]))
  })

  it('writes the trimmed search and the first page into the address', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = factory()
      await flushPromises()

      await searchField(wrapper).setValue('  ромашка  ')
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()

      expect(routeState.query.search).toBe('ромашка')
      expect(lastCall()).toMatchObject({ search: 'ромашка', page: 1 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('restores the selection from the address with a single request', async () => {
    applyRouteQuery('/catalogs/suppliers', {
      search: 'ромашка',
      status: 'inactive',
      page: '2',
      sort: 'inn',
      dir: 'desc',
    })

    const wrapper = factory()
    await flushPromises()

    expect(searchField(wrapper).element.value).toBe('ромашка')
    expect(getSuppliers).toHaveBeenCalledTimes(1)
    expect(lastCall()).toMatchObject({
      search: 'ромашка',
      isActive: false,
      page: 2,
      sortBy: 'inn',
      sortDir: 'desc',
    })
  })
})