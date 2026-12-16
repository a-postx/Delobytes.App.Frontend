import { computed, reactive, ref } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { ProductStatus } from '@/types/products'
import type { GetProductsParams, GetProductsResponse, ProductItem } from '@/types/products'

// Компонент живёт в общем адресе: не снятая после теста копия продолжила бы писать в него.
enableAutoUnmount(afterEach)

const canWrite = ref(true)

/** Адрес страницы, который видит компонент: мок повторяет поведение `router.replace`. */
const routeState = reactive<{ query: Record<string, string>; fullPath: string }>({
  query: {},
  fullPath: '/catalogs/products',
})

const applyQuery = (query: Record<string, string>): void => {
  routeState.query = query
  const search = new URLSearchParams(query).toString()
  routeState.fullPath = search.length > 0 ? `/catalogs/products?${search}` : '/catalogs/products'
}

const routerReplace = vi.fn((location: { query?: Record<string, string> }): Promise<void> => {
  applyQuery(location.query ?? {})
  return Promise.resolve()
})

const routerPush = vi.fn((): Promise<void> => Promise.resolve())

vi.mock('@/services/api', () => ({
  catalogProductsApi: {
    getAll: vi.fn(),
    getDeletionStatus: vi.fn(),
    create: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
    requestDeletion: vi.fn(),
  },
  integrationsApi: { getConnections: vi.fn() },
}))
vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ canWrite: computed(() => canWrite.value) }),
}))
vi.mock('vue-router', () => ({
  useRoute: () => routeState,
  useRouter: () => ({ push: routerPush, replace: routerReplace }),
  RouterLink: {
    props: ['to'],
    template: '<a :href="href"><slot /></a>',
    computed: {
      href(): string {
        const to = this.to as {
          name?: string
          params?: Record<string, string>
          query?: Record<string, string>
        } | string
        if (typeof to === 'string') {
          return to
        }
        const params = to.params ?? {}
        const path = Object.keys(params).length > 0 ? `/${to.name}/${params.id}` : `/${to.name}`
        const query = Object.entries(to.query ?? {}).map(([key, value]) => `${key}=${value}`).join('&')
        return query ? `${path}?${query}` : path
      },
    },
  },
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

import { catalogProductsApi, integrationsApi } from '@/services/api'
import { toast } from 'vue-sonner'
import ProductsView from '@/views/ProductsView.vue'

const getProducts = catalogProductsApi.getAll as ReturnType<typeof vi.fn>
const getConnections = integrationsApi.getConnections as ReturnType<typeof vi.fn>

/** Последний вызов `getAll`: аргументы — это то, что реально ушло на сервер. */
const lastCall = (): [ProductStatus | undefined, GetProductsParams | undefined] =>
  getProducts.mock.calls.at(-1) as [ProductStatus | undefined, GetProductsParams | undefined]

const product = (overrides: Partial<ProductItem> = {}): ProductItem => ({
  id: 'product-1',
  code: 'P-000001',
  sku: 'SKU-001',
  name: 'Товар со связью',
  status: ProductStatus.Active,
  createdAt: '2024-01-01T00:00:00Z',
  creationSource: 'Import',
  ...overrides,
})

const productWithLink = product({
  channelLinks: [{
    channelId: 'channel-wb',
    channelName: 'Wildberries',
    channelCode: 'wildberries',
    externalProductId: '123456789',
    isActive: true,
  }],
})

const productWithBothLinks = product({
  channelLinks: [
    {
      channelId: 'channel-wb',
      channelName: 'Wildberries',
      channelCode: 'wildberries',
      externalProductId: '123456789',
      externalSku: 'WB-VENDOR',
      isActive: true,
    },
    {
      channelId: 'channel-oz',
      channelName: 'Ozon',
      channelCode: 'ozon',
      externalProductId: 'OZ-SKU-1',
      externalSku: 'OZ-OFFER',
      isActive: true,
    },
  ],
})

const response = (
  items: ProductItem[],
  overrides: Partial<GetProductsResponse> = {},
): GetProductsResponse => ({
  items,
  totalCount: items.length,
  page: 1,
  pageSize: 25,
  statusCounts: { active: 2, archived: 1, all: 3 },
  ...overrides,
})

const factory = (): VueWrapper => mount(ProductsView, {
  attachTo: document.body,
})

/**
 * Сервер отвечает той страницей, которую попросили. Фиксированный `page: 1` в ответе читался бы
 * страницей как «выдача урезана до первой», и она честно откатывала бы адрес назад.
 */
const respondWithRequestedPage = (totalCount: number): void => {
  getProducts.mockImplementation((
    _status: ProductStatus | undefined,
    params: GetProductsParams | undefined,
  ): Promise<GetProductsResponse> => Promise.resolve(response([product()], {
    totalCount,
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? 25,
  })))
}

beforeEach(() => {
  applyQuery({})
})

const sortButton = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('thead button')
    .filter(button => button.attributes('role') !== 'checkbox')
    .find(candidate => candidate.text().includes(title))

/** `aria-sort` живёт на самом `th`, а кликабельный заголовок — кнопка внутри него. */
const sortHeader = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('thead th').find(cell => cell.text().includes(title))

/** `data-slot` висит на обёртке, а ввод идёт в сам `input` внутри неё. */
const searchField = (wrapper: VueWrapper) =>
  wrapper.find('[data-slot="search-input"] input')

/** Ожидаемую строку считаем тем же Intl-вызовом, что и компонент: тест не зависит от формата локали. */
const ruDateTime = (date: Date): string => date.toLocaleString('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * Regression guards for the /catalogs/products status tabs.
 *
 * The counters used to be computed on the client from a single list that contained products
 * of every status -- the backend returned Active-only when no status filter was sent, which
 * made the "Все" and "Архив" tabs show (0) right after a product was archived. With paging the
 * loaded list no longer holds every status at once, so the counters come from `statusCounts`
 * of the same response, and that is what these tests pin down.
 */
describe('ProductsView status tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
  })

  it('renders the tabs from the server-provided statusCounts', async () => {
    getProducts.mockResolvedValue(response([product()], {
      statusCounts: { active: 2, archived: 1, all: 3 },
    }))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Активные (2)')
    expect(wrapper.text()).toContain('Все (3)')
    expect(wrapper.text()).toContain('Архив (1)')
  })

  it('requests the counts together with the first page', async () => {
    getProducts.mockResolvedValue(response([product()]))

    factory()
    await flushPromises()

    const [status, params] = lastCall()

    expect(status).toBe(ProductStatus.Active)
    expect(params).toMatchObject({
      page: 1,
      pageSize: 25,
      sortBy: 'updatedAt',
      sortDir: 'desc',
      includeCounts: true,
    })
  })

  it('drops the status parameter for the all tab', async () => {
    getProducts.mockResolvedValue(response([product()]))

    const wrapper = factory()
    await flushPromises()

    const allTab = wrapper.findAll('button').find(button => button.text().includes('Все'))
    await allTab?.trigger('click')
    await flushPromises()

    expect(lastCall()[0]).toBeUndefined()
  })
})

describe('ProductsView server-side paging and sorting', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
    getProducts.mockResolvedValue(response([product()], { totalCount: 60 }))
  })

  it('opens on the Изменено column, newest first', async () => {
    getProducts.mockResolvedValue(response([product({ updatedAt: '2024-05-06T10:20:00Z' })]))

    const wrapper = factory()
    await flushPromises()

    expect(lastCall()[1]).toMatchObject({ sortBy: 'updatedAt', sortDir: 'desc' })
    expect(sortHeader(wrapper, 'Изменено')?.attributes('aria-sort')).toBe('descending')
  })

  it('shows the creation moment in the Изменено column for a never-edited product', async () => {
    const createdAt = new Date('2024-03-04T07:05:00Z')
    getProducts.mockResolvedValue(response([
      product({ createdAt: createdAt.toISOString() }),
    ]))

    const wrapper = factory()
    await flushPromises()

    // Товар без правок «изменён» в момент создания: колонка не должна оставаться пустой.
    expect(wrapper.text()).toContain(ruDateTime(createdAt))
  })

  it('shows the last modification moment in the Изменено column', async () => {
    const updatedAt = new Date('2024-06-07T15:45:00Z')
    getProducts.mockResolvedValue(response([
      product({ createdAt: '2024-01-01T00:00:00Z', updatedAt: updatedAt.toISOString() }),
    ]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain(ruDateTime(updatedAt))
  })

  it('reloads with the new sortBy/sortDir when a sortable header is clicked', async () => {
    const wrapper = factory()
    await flushPromises()

    await sortButton(wrapper, 'SKU')?.trigger('click')
    await flushPromises()

    expect(lastCall()[1]).toMatchObject({ sortBy: 'sku', sortDir: 'asc', page: 1 })

    await sortButton(wrapper, 'SKU')?.trigger('click')
    await flushPromises()

    expect(lastCall()[1]).toMatchObject({ sortBy: 'sku', sortDir: 'desc' })
  })

  it('reloads with the next page number when the page changes', async () => {
    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()

    expect(lastCall()[1]).toMatchObject({ page: 2 })
  })

  it('clears the row selection when the page changes', async () => {
    const wrapper = factory()
    await flushPromises()

    await wrapper.find('tbody button[role="checkbox"]').trigger('click')
    await flushPromises()

    // Сводку по выбору показывает только футер: верхняя панель с дублем удалена.
    expect(wrapper.text()).toContain('1 из 60 выбрано')

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('0 из 60 выбрано')
  })

  it('shows the server total in the footer range', async () => {
    const wrapper = factory()
    await flushPromises()

    // Диапазон считает DataGridPagination от pageSize (25), а не от числа строк
    // в моке ответа: на первой странице это всегда "1–pageSize из totalCount".
    expect(wrapper.text()).toContain('1–25 из 60')
  })
})

/**
 * Regression guards for browser navigation over the catalog list.
 *
 * Search, tab, page and sort used to live only in the component, so the page the user left was
 * not in the address: Back from a product card re-rendered the full list. These tests pin down
 * that the selection is read from the URL and that every change is written back into it.
 */
describe('ProductsView address state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
    getProducts.mockResolvedValue(response([product()], { totalCount: 60 }))
  })

  it('restores the selection from the address with a single request', async () => {
    applyQuery({ search: 'носки', status: 'archived', page: '2', sort: 'sku', dir: 'asc' })

    const wrapper = factory()
    await flushPromises()

    expect(searchField(wrapper).element.value).toBe('носки')
    expect(getProducts).toHaveBeenCalledTimes(1)
    expect(lastCall()[0]).toBe(ProductStatus.Archived)
    expect(lastCall()[1]).toMatchObject({
      search: 'носки',
      page: 2,
      sortBy: 'sku',
      sortDir: 'asc',
    })
  })

  it('writes the page into the address', async () => {
    respondWithRequestedPage(60)

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()

    expect(routeState.query.page).toBe('2')
  })

  it('writes the sort and the tab into the address, dropping the page', async () => {
    applyQuery({ page: '2' })

    const wrapper = factory()
    await flushPromises()

    await sortButton(wrapper, 'SKU')?.trigger('click')
    await flushPromises()

    expect(routeState.query).toMatchObject({ sort: 'sku', dir: 'asc' })
    expect(routeState.query.page).toBeUndefined()

    const allTab = wrapper.findAll('button').find(button => button.text().includes('Все'))
    await allTab?.trigger('click')
    await flushPromises()

    expect(routeState.query.status).toBe('all')
  })

  it('reloads when the address changes back to a previous selection', async () => {
    const wrapper = factory()
    await flushPromises()
    expect(lastCall()[1]).toMatchObject({ page: 1, search: undefined })

    applyQuery({ search: 'носки', page: '2' })
    await flushPromises()

    expect(searchField(wrapper).element.value).toBe('носки')
    expect(lastCall()[1]).toMatchObject({ search: 'носки', page: 2 })
  })
})

describe('ProductsView channel links', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
  })

  it('renders one channels column and none of the removed article columns', async () => {
    getProducts.mockResolvedValue(response([productWithBothLinks]))

    const wrapper = factory()
    await flushPromises()

    const header = wrapper.find('thead').text()

    expect(header.match(/Каналы/g)?.length ?? 0).toBe(1)
    expect(header).not.toContain('Артикул продавца WB')
    expect(header).not.toContain('Артикул продавца Ozon')
    expect(header).not.toContain('Артикул WB')
    expect(header).not.toContain('Артикул Ozon')
    expect(header).not.toContain('Баркоды')
  })

  it('renders one marketplace link per channel, in the order the API returned them', async () => {
    getProducts.mockResolvedValue(response([productWithBothLinks]))

    const wrapper = factory()
    await flushPromises()

    const links = wrapper.findAll('tbody a[target="_blank"]')

    expect(links).toHaveLength(2)
    expect(links[0].attributes('href')).toBe('https://www.wildberries.ru/catalog/123456789/detail.aspx')
    expect(links[1].attributes('href')).toBe('https://www.ozon.ru/product/OZ-SKU-1/')
    expect(links[0].text()).toBe('123456789')
    expect(links[1].text()).toBe('OZ-SKU-1')
  })

  it('renders a dash for a product without channel links', async () => {
    getProducts.mockResolvedValue(response([product({ channelLinks: [] })]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.findAll('tbody a[target="_blank"]')).toHaveLength(0)
    expect(wrapper.findAll('tbody td').map(cell => cell.text())).toContain('—')
    expect(wrapper.text()).not.toContain('123456789')
  })

  it('does not render the actions column for read-only users', async () => {
    canWrite.value = false
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.find('tbody [data-slot="dropdown-menu-trigger"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Изменить')
  })

  it('renders the actions menu for writers', async () => {
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.find('tbody [data-slot="dropdown-menu-trigger"]').exists()).toBe(true)
  })

  it('renders the product code as a monospace link to the edit page', async () => {
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    const link = wrapper.find('tbody a[href="/product-edit/product-1"]')

    expect(link.exists()).toBe(true)
    expect(link.text()).toBe('P-000001')
    expect(link.classes()).toContain('font-mono')
    expect(link.classes()).toContain('no-underline')
    expect(link.classes()).toContain('hover:text-primary')
  })

  it('keeps the sku column next to the code column', async () => {
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('SKU-001')
  })

  it('keeps the code link for read-only users', async () => {
    canWrite.value = false
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.find('tbody a[href="/product-edit/product-1"]').exists()).toBe(true)
  })

  it('does not offer the edit action in the row menu', async () => {
    getProducts.mockResolvedValue(response([productWithLink]))

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('tbody [data-slot="dropdown-menu-trigger"]').trigger('click')

    const menu = document.body.querySelector('[role="menu"]')
    expect(menu).not.toBeNull()
    expect(menu!.textContent).not.toContain('Изменить')
    expect(menu!.textContent).toContain('Архивировать')
  })
})

/**
 * Поиск по названию и SKU.
 *
 * Ввод уходит на сервер, поэтому проверяем три вещи: запрос отправляется только после паузы
 * (а не на каждую букву), обрезка пробелов делает пустой запрос обычным списком, а сама строка
 * поиска живёт отдельно от вкладок и сортировки и не сбрасывается вместе с ними.
 */
describe('ProductsView search', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
    getProducts.mockResolvedValue(response([product()]))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('names the code field in the search hint', async () => {
    const wrapper = factory()
    await flushPromises()

    expect(searchField(wrapper).attributes('placeholder')).toBe('Поиск по номеру, названию или SKU')
  })

  it('writes the search and the first page into the address', async () => {
    respondWithRequestedPage(60)
    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()
    expect(routeState.query.page).toBe('2')

    await searchField(wrapper).setValue('  носки  ')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(routeState.query.search).toBe('носки')
    expect(routeState.query.page).toBeUndefined()
  })

  it('не пишет «Обновление» и помечает список занятым на время refetch', async () => {
    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).not.toContain('Обновление')
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false)

    let finish: (value: GetProductsResponse) => void = () => {}
    getProducts.mockReturnValue(new Promise<GetProductsResponse>((resolve) => {
      finish = resolve
    }))

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    // Строки прежней выборки остаются на месте: вместо текста состояние несут только ARIA.
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)

    finish(response([product()]))
    await flushPromises()

    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false)
  })

  it('sends the trimmed search to the server after the debounce', async () => {
    const wrapper = factory()
    await flushPromises()
    expect(getProducts).toHaveBeenCalledTimes(1)

    await searchField(wrapper).setValue('  носки  ')
    expect(getProducts).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(getProducts).toHaveBeenCalledTimes(2)
    expect(lastCall()[1]).toMatchObject({ search: 'носки' })
  })

  it('sends the search together with the active status and sort', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('SKU-42')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(lastCall()[0]).toBe(ProductStatus.Active)
    expect(lastCall()[1]).toMatchObject({
      page: 1,
      pageSize: 25,
      sortBy: 'updatedAt',
      sortDir: 'desc',
      includeCounts: true,
      search: 'SKU-42',
    })
  })

  it('sends one request for a burst of keystrokes', async () => {
    const wrapper = factory()
    await flushPromises()

    const field = searchField(wrapper)
    await field.setValue('н')
    await vi.advanceTimersByTimeAsync(100)
    await field.setValue('но')
    await vi.advanceTimersByTimeAsync(100)
    await field.setValue('нос')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(getProducts).toHaveBeenCalledTimes(2)
    expect(lastCall()[1]).toMatchObject({ search: 'нос' })
  })

  it('drops the search for an empty string', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()
    expect(lastCall()[1]).toMatchObject({ search: 'носки' })

    await searchField(wrapper).setValue('')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(lastCall()[1].search).toBeUndefined()
  })

  it('drops the search for a whitespace-only string', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('   ')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(lastCall()[1].search).toBeUndefined()
  })

  it('resets the page to the first one when the search changes', async () => {
    getProducts.mockResolvedValue(response([product()], { totalCount: 60 }))

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()
    expect(lastCall()[1]).toMatchObject({ page: 2 })

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(lastCall()[1]).toMatchObject({ page: 1, search: 'носки' })
  })

  it('clears the row selection when the search changes', async () => {
    getProducts.mockResolvedValue(response([product()], { totalCount: 60 }))

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('tbody button[role="checkbox"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('1 из 60 выбрано')

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(wrapper.text()).not.toContain('1 из 60 выбрано')
  })

  it('keeps the typed search when a status tab is switched', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    const allTab = wrapper.findAll('button').find(button => button.text().includes('Все'))
    await allTab?.trigger('click')
    await flushPromises()

    expect(searchField(wrapper).element.value).toBe('носки')
    expect(lastCall()[0]).toBeUndefined()
    expect(lastCall()[1]).toMatchObject({ search: 'носки' })
  })

  it('keeps the typed search when the sorting is changed', async () => {
    const wrapper = factory()
    await flushPromises()

    await searchField(wrapper).setValue('носки')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    await sortButton(wrapper, 'SKU')?.trigger('click')
    await flushPromises()

    expect(searchField(wrapper).element.value).toBe('носки')
    expect(lastCall()[1]).toMatchObject({ sortBy: 'sku', search: 'носки' })
  })

  it('does not claim the catalog is empty when the search found nothing', async () => {
    getProducts.mockResolvedValue(response([], { totalCount: 0 }))

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Нет товаров')
    expect(wrapper.text()).toContain('Добавьте первый товар')

    await searchField(wrapper).setValue('нет-такого-товара')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(wrapper.text()).toContain('Ничего не найдено')
    expect(wrapper.text()).not.toContain('Добавьте первый товар')
  })
})

describe('ProductsView: опрос статуса удаления', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getConnections.mockResolvedValue([])
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('опрашивает статус через usePolling и останавливается после удаления', async () => {
    const pending = product({
      id: 'pending-1',
      name: 'Удаляемый товар',
      status: ProductStatus.DeletionPending,
    })
    getProducts
      .mockResolvedValueOnce(response([pending]))
      .mockResolvedValueOnce(response([]))
    const getDeletionStatus = vi.mocked(catalogProductsApi.getDeletionStatus)
    getDeletionStatus.mockResolvedValue({
      productId: 'pending-1',
      status: ProductStatus.Deleted,
      statusMessage: '',
    })

    factory()
    await flushPromises()

    expect(getDeletionStatus).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()

    expect(getDeletionStatus).toHaveBeenCalledWith('pending-1')
    expect(getProducts).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()

    expect(getDeletionStatus).toHaveBeenCalledTimes(1)
  })

  it('показывает тост, если не удалось проверить статус удаления', async () => {
    const pending = product({
      id: 'pending-1',
      name: 'Удаляемый товар',
      status: ProductStatus.DeletionPending,
    })
    getProducts.mockResolvedValue(response([pending]))
    const getDeletionStatus = vi.mocked(catalogProductsApi.getDeletionStatus)
    getDeletionStatus.mockRejectedValue(new Error('Network Error'))

    factory()
    await flushPromises()

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(
      'Нет связи с сервером. Проверьте подключение и повторите попытку.',
      { id: 'product-deletion-status-error' },
    )
  })
})

describe('ProductsView: ошибки вспомогательных запросов', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    canWrite.value = true
    getProducts.mockResolvedValue(response([product()]))
  })

  it('показывает тост, если подключения не загрузились', async () => {
    getConnections.mockRejectedValue(new Error('Network Error'))

    factory()
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(
      'Нет связи с сервером. Проверьте подключение и повторите попытку.',
      { id: 'products-connections-error' },
    )
  })
})