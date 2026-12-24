import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  integrationsApi: {
    getProductImports: vi.fn(),
    getConnections: vi.fn(),
    createProductImport: vi.fn(),
  },
  PRODUCT_IMPORT_SORT_KEYS: ['createdAt', 'completedAt'],
  isProductImportSortKey: (value: unknown): boolean =>
    typeof value === 'string' && ['createdAt', 'completedAt'].includes(value),
}))

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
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
import { OZON_PRODUCTS_IMPORT_JOB_TYPE } from '@/types'
import { resetRoute } from '../helpers/listRoute'

enableAutoUnmount(afterEach)

const getProductImports = integrationsApi.getProductImports as ReturnType<typeof vi.fn>
const getConnections = integrationsApi.getConnections as ReturnType<typeof vi.fn>

const connection = {
  id: 'conn-1',
  isActive: true,
  templateCode: 'wildberries',
  templateDisplayName: 'Wildberries',
}

const runningJob = {
  id: 'job-1',
  type: 'products-import',
  connectionId: 'conn-1',
  status: 'Running',
  recordsCreated: 0,
  recordsUpdated: 0,
  recordsSkipped: 0,
  recordsFailed: 0,
  createdAt: '2026-01-01T10:00:00Z',
  startedAt: '2026-01-01T10:00:01Z',
  completedAt: null,
  error: null,
}

const finishedJob = { ...runningJob, status: 'Success', completedAt: '2026-01-01T10:05:00Z' }

const respondWith = (jobs: unknown[]) => ({
  jobs,
  totalCount: jobs.length,
  page: 1,
  pageSize: 25,
})

describe('ProductImportsView: фоновый опрос не скрывает таблицу', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRoute('/catalogs/products/imports')
    vi.useFakeTimers()
    getConnections.mockResolvedValue([connection])
    getProductImports.mockResolvedValue(respondWith([runningJob]))
  })

  it('держит таблицу в DOM в момент запроса обновления статуса', async () => {
    const wrapper = mount(ProductImportsView, {
      global: { stubs: { RouterLink: true } },
    })

    await flushPromises()

    expect(wrapper.text()).toContain('Выполняется')

    // Ответ на следующую итерацию опроса задерживаем — это и есть окно мерцания.
    let releaseRefresh: (value: unknown) => void = () => {}
    getProductImports.mockImplementationOnce(
      () => new Promise(resolve => { releaseRefresh = resolve }),
    )

    // Интервал опроса 2000 мс; сдвигаем время, чтобы итерация стартовала.
    await vi.advanceTimersByTimeAsync(2100)
    await flushPromises()

    expect(wrapper.text()).toContain('Выполняется')
    // Скелетон не подменил таблицу.
    expect(wrapper.html()).toContain('Завершена')

    releaseRefresh(respondWith([finishedJob]))
    await flushPromises()

    expect(wrapper.text()).toContain('Успешно')
  })

  it('не вращает иконку Обновить во время фонового опроса', async () => {
    const wrapper = mount(ProductImportsView, {
      global: { stubs: { RouterLink: true } },
    })
    await flushPromises()

    const refreshButton = (): ReturnType<typeof wrapper.find> =>
      wrapper.find('button[aria-label="Обновить"]')

    expect(refreshButton().html()).not.toContain('animate-spin')

    // Задерживаем ответ, чтобы застать опрос в полёте.
    let releaseRefresh: (value: unknown) => void = () => {}
    getProductImports.mockImplementationOnce(
      () => new Promise(resolve => { releaseRefresh = resolve }),
    )

    await vi.advanceTimersByTimeAsync(2100)
    await flushPromises()

    // Иконка не должна реагировать на фоновые запросы: иначе она
    // начинает и бросает вращение каждые 2 секунды.
    expect(refreshButton().html()).not.toContain('animate-spin')

    releaseRefresh(respondWith([finishedJob]))
    await flushPromises()

    expect(refreshButton().html()).not.toContain('animate-spin')
  })

  it('оставляет таблицу при сбое фонового обновления', async () => {
    const wrapper = mount(ProductImportsView, {
      global: { stubs: { RouterLink: true } },
    })
    await flushPromises()

    getProductImports.mockRejectedValue({ response: { status: 500, data: { message: 'Сбой' } } })

    await vi.advanceTimersByTimeAsync(2100)
    await flushPromises()

    // Данные предыдущего успеха остались, полноэкранной ошибки нет.
    expect(wrapper.text()).toContain('Выполняется')
    expect(wrapper.text()).not.toContain('Не удалось загрузить задачи импорта')
  })

  it('показывает блок ошибки, если первая загрузка упала', async () => {
    getProductImports.mockRejectedValue({
      response: { status: 500, data: { message: 'Сбой' } },
    })

    const wrapper = mount(ProductImportsView, {
      global: { stubs: { RouterLink: true } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Сервер вернул ошибку')
  })

  it('подписывает маркетплейс по типу задания и запрашивает оба типа', async () => {
    const ozonJob = {
      ...finishedJob,
      id: 'job-2',
      type: OZON_PRODUCTS_IMPORT_JOB_TYPE,
      connectionId: 'conn-deleted',
      createdAt: '2026-01-02T10:00:00Z',
    }
    // Порядок задаёт сервер (сортировка по createdAt desc), клиент его не пересортировывает.
    getProductImports.mockResolvedValue(respondWith([ozonJob, finishedJob]))

    const wrapper = mount(ProductImportsView, {
      global: { stubs: { RouterLink: true } },
    })
    await flushPromises()

    expect(getProductImports).toHaveBeenCalledTimes(1)
    expect(getProductImports.mock.calls[0][0]).toMatchObject({
      types: ['products-import', 'ozon-products-import'],
      page: 1,
      pageSize: 25,
      sortBy: 'createdAt',
      sortDir: 'desc',
    })

    const text = wrapper.text()
    expect(text).toContain('Wildberries')
    expect(text).toContain('Ozon')
    expect(wrapper.find('thead').text()).not.toContain('Подключение')

    const rows = wrapper.findAll('tbody tr')
    expect(rows.length).toBe(2)
    expect(rows[0].text()).toContain('Ozon')
    expect(rows[1].text()).toContain('Wildberries')
  })
})
