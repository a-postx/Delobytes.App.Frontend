import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  integrationsApi: {
    getProductImports: vi.fn(),
    getConnections: vi.fn(),
    createProductImport: vi.fn(),
  },
  PRODUCT_IMPORT_SORT_KEYS: ['createdAt'],
  isProductImportSortKey: (value: unknown): boolean =>
    typeof value === 'string' && ['createdAt'].includes(value),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  const { routerMock } = await import('../helpers/listRoute')
  return { ...actual, ...routerMock }
})

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ isAdministrator: ref(true) }),
}))

import { integrationsApi } from '@/services/api'
import ProductImportsView from '@/views/ProductImportsView.vue'
import { applyRouteQuery, resetRoute, routeState } from '../helpers/listRoute'

enableAutoUnmount(afterEach)

const getProductImports = integrationsApi.getProductImports as ReturnType<typeof vi.fn>
const getConnections = integrationsApi.getConnections as ReturnType<typeof vi.fn>

const job = (overrides: Record<string, unknown> = {}) => ({
  id: 'job-1',
  type: 'products-import',
  connectionId: 'conn-1',
  status: 'Success',
  recordsCreated: 1,
  recordsUpdated: 0,
  recordsSkipped: 0,
  recordsFailed: 0,
  createdAt: '2026-01-01T10:00:00Z',
  startedAt: '2026-01-01T10:00:01Z',
  completedAt: '2026-01-01T10:05:00Z',
  error: null,
  ...overrides,
})

const response = (jobs: unknown[], overrides: Record<string, unknown> = {}) => ({
  jobs,
  totalCount: jobs.length,
  page: 1,
  pageSize: 25,
  ...overrides,
})

const lastCall = (): Record<string, unknown> | undefined =>
  getProductImports.mock.calls.at(-1)?.[0] as Record<string, unknown> | undefined

const factory = (): VueWrapper => mount(ProductImportsView, {
  global: { stubs: { RouterLink: true } },
})

const sortButton = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('thead button')
    .find(button => button.text().includes(title))

describe('ProductImportsView: постраничная загрузка, сортировка и фильтры', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRoute('/catalogs/products/imports')
    getConnections.mockResolvedValue([
      { id: 'conn-1', isActive: true, templateCode: 'wildberries', templateDisplayName: 'Wildberries' },
    ])
    getProductImports.mockImplementation((params?: { page?: number }) =>
      Promise.resolve(response([job()], { totalCount: 60, page: params?.page ?? 1 })),
    )
  })

  it('запрашивает первую страницу обоих типов импорта с сортировкой по созданию', async () => {
    factory()
    await flushPromises()

    expect(lastCall()).toMatchObject({
      types: ['products-import', 'ozon-products-import'],
      page: 1,
      pageSize: 25,
      sortBy: 'createdAt',
      sortDir: 'desc',
    })
    expect(lastCall()?.status).toBeUndefined()
  })

  it('перезагружает следующую страницу при переходе вперёд', async () => {
    const wrapper = factory()
    await flushPromises()

    await wrapper.find('[aria-label="Следующая страница"]').trigger('click')
    await flushPromises()

    expect(lastCall()).toMatchObject({ page: 2 })
    expect(routeState.query.page).toBe('2')
    expect(wrapper.text()).toContain('26–50 из 60')
  })

  it('меняет направление сортировки при клике по заголовку Создана', async () => {
    const wrapper = factory()
    await flushPromises()

    await sortButton(wrapper, 'Создана')?.trigger('click')
    await flushPromises()

    expect(lastCall()).toMatchObject({ sortBy: 'createdAt', sortDir: 'asc', page: 1 })
    expect(routeState.query.sort).toBe('createdAt')
    expect(routeState.query.dir).toBe('asc')
  })

  it('не сортирует по несерверным колонкам', async () => {
    const wrapper = factory()
    await flushPromises()

    for (const title of ['Маркетплейс', 'Статус', 'Завершена', 'Обработано']) {
      expect(sortButton(wrapper, title)).toBeUndefined()
    }
  })

  it('восстанавливает фильтры, страницу и сортировку из адреса', async () => {
    applyRouteQuery('/catalogs/products/imports', {
      status: 'failed',
      marketplace: 'ozon',
      page: '2',
      dir: 'asc',
    })

    factory()
    await flushPromises()

    expect(getProductImports).toHaveBeenCalledTimes(1)
    expect(lastCall()).toMatchObject({
      types: ['ozon-products-import'],
      status: 'Failed',
      page: 2,
      pageSize: 25,
      sortBy: 'createdAt',
      sortDir: 'asc',
    })
  })

  it('показывает «Ничего не найдено» при активном фильтре и пустом ответе', async () => {
    getProductImports.mockResolvedValue(response([], { totalCount: 0 }))
    applyRouteQuery('/catalogs/products/imports', { status: 'running' })

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Ничего не найдено')
    expect(wrapper.text()).not.toContain('Задач импорта ещё нет')
  })
})
