import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'

vi.mock('@/services/api', () => ({
  productWorkRatesApi: {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  catalogProductsApi: {
    getAll: vi.fn(),
  },
  workRatesApi: {
    getAll: vi.fn(),
  },
  PRODUCT_WORK_RATE_SORT_KEYS: ['productName', 'updatedAt', 'validFrom'],
  isProductWorkRateSortKey: (value: unknown): boolean =>
    value === 'productName' || value === 'updatedAt' || value === 'validFrom',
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

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({
    currentUser: { value: null },
    canWrite: computed(() => true),
  }),
}))

/**
 * Страница читает query, чтобы открыться в контексте товара из карточки себестоимости.
 * Здесь контекста нет: обычный вход без параметров.
 */
vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  const { routerMock } = await import('../helpers/listRoute')
  return { ...actual, ...routerMock }
})

import { productWorkRatesApi, workRatesApi } from '@/services/api'
import { resetRoute } from '../helpers/listRoute'
import AppErrorBoundary from '@/components/feedback/AppErrorBoundary.vue'
import ProductWorkRatesView from '@/views/ProductWorkRatesView.vue'

const getRates = productWorkRatesApi.getAll as ReturnType<typeof vi.fn>
const getWorkRates = workRatesApi.getAll as ReturnType<typeof vi.fn>

const PassthroughStub = defineComponent({ template: '<div><slot /></div>' })
const DialogRootStub = defineComponent({
  props: { open: Boolean },
  template: '<div v-if="open"><slot /></div>',
})

const stubs = {
  DataGrid: defineComponent({ name: 'DataGrid', template: '<div data-test="data-grid"><slot name="empty" /></div>' }),
  ProductCombobox: defineComponent({ name: 'ProductCombobox', template: '<div data-test="product-combobox" />' }),
  SearchInput: defineComponent({ name: 'SearchInput', template: '<div data-test="search-input" />' }),
  StatusFilter: defineComponent({ name: 'StatusFilter', template: '<div data-test="status-filter" />' }),
  Skeleton: PassthroughStub,
  /**
   * `emits` обязателен: без него Vue считает `click` обычным атрибутом, обработчик приходит
   * fallthrough'ом на корневой <button> и вызывается второй раз вместе с `$emit`. Один клик
   * по retry давал два запроса, и счётчик вызовов в тесте был завышен вдвое.
   */
  Button: defineComponent({
    emits: ['click'],
    template: '<button @click="$emit(\'click\')"><slot /></button>',
  }),
  Input: defineComponent({ template: '<input />' }),
  Label: defineComponent({ template: '<label><slot /></label>' }),
  Badge: PassthroughStub,
  Spinner: defineComponent({ template: '<span>Loading...</span>' }),
  DialogRoot: DialogRootStub,
  DialogPortal: PassthroughStub,
  DialogOverlay: PassthroughStub,
  DialogContent: PassthroughStub,
  DialogTitle: PassthroughStub,
  DialogDescription: PassthroughStub,
  DialogClose: PassthroughStub,
  AlertDialogRoot: DialogRootStub,
  AlertDialogPortal: PassthroughStub,
  AlertDialogOverlay: PassthroughStub,
  AlertDialogContent: PassthroughStub,
  AlertDialogTitle: PassthroughStub,
  AlertDialogDescription: PassthroughStub,
  AlertDialogAction: PassthroughStub,
  AlertDialogCancel: PassthroughStub,
  RouterLink: PassthroughStub,
}

/**
 * R5.3: productWorkRatesApi.getAll отклоняется отдельно от остальных загрузок страницы.
 * До исправления единый Promise.all в onMounted связывал загрузки: отказ одной рушил
 * другую. Теперь на монтировании грузятся только сами нормы: справочник ставок нужен
 * лишь диалогам, а каталог товаров страница не запрашивает вовсе — его подгружает
 * ProductCombobox при открытии списка.
 */
const mountInsideBoundary = () =>
  mount(AppErrorBoundary, {
    global: { stubs },
    slots: { default: () => h(ProductWorkRatesView) },
  })

describe('ProductWorkRatesView — деградация при недоступном backend', () => {
  beforeEach(() => {
    resetRoute('/catalogs/product-work-rates')
    vi.clearAllMocks()
    getWorkRates.mockResolvedValue({ items: [{ id: 'wr-1', name: 'Сборщик', activeVersion: { id: 'v1', dailyWage: 2000, validFrom: '2024-01-01' }, isActive: true, createdAt: '2024-01-01T00:00:00Z' }] })
  })

  it('не схлопывается в AppErrorBoundary, когда падает только загрузка норм выработки', async () => {
    getRates.mockRejectedValue({ message: 'Network Error' })

    const wrapper = mountInsideBoundary()
    await flushPromises()

    expect(wrapper.text()).not.toContain('Не удалось отобразить раздел')
    expect(wrapper.text()).toContain('Нормы выработки')
  })

  it('отказ норм не запускает загрузку справочника ставок', async () => {
    getRates.mockRejectedValue({ message: 'Network Error' })

    mountInsideBoundary()
    await flushPromises()

    expect(getRates).toHaveBeenCalledTimes(1)
    expect(getWorkRates).not.toHaveBeenCalled()
  })

  it('показывает встроенный блок ошибки с retry вместо тихого отказа', async () => {
    getRates.mockRejectedValue({ message: 'Network Error' })

    const wrapper = mountInsideBoundary()
    await flushPromises()

    expect(wrapper.text()).toContain('Нет связи с сервером')
    const retryButton = wrapper.findAll('button').find(b => b.text().trim() === 'Повторить')
    expect(retryButton).toBeTruthy()
  })

  it('восстанавливается после повторного запроса без перезагрузки страницы', async () => {
    getRates.mockRejectedValueOnce({ message: 'Network Error' })
    getRates.mockResolvedValueOnce({
      items: [{
        id: 'rate-1', productId: 'product-1', productName: 'Товар', productSku: 'SKU-1',
        workRateId: 'wr-1', assemblyRatePerDay: 100, validFrom: '2024-01-01', status: 'Active',
        removedFrom: null, createdAt: '2024-01-01', updatedAt: null,
      }],
      totalCount: 1, page: 1, pageSize: 25,
      statusCounts: { active: 1, inactive: 0, all: 1 },
    })

    const wrapper = mountInsideBoundary()
    await flushPromises()

    const retryButton = wrapper.findAll('button').find(b => b.text().trim() === 'Повторить')
    await retryButton!.trigger('click')
    await flushPromises()

    expect(getRates).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Нет связи с сервером')
  })
})

