import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, defineComponent } from 'vue'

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

const routerMock = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  replace: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRoute: () => ({ query: routerMock.query }),
    useRouter: () => ({ replace: routerMock.replace }),
  }
})

import { productWorkRatesApi, catalogProductsApi, workRatesApi } from '@/services/api'
import ProductWorkRatesView from '@/views/ProductWorkRatesView.vue'

const getRates = productWorkRatesApi.getAll as ReturnType<typeof vi.fn>
const getCatalogProbe = catalogProductsApi.getAll as ReturnType<typeof vi.fn>
const getWorkRates = workRatesApi.getAll as ReturnType<typeof vi.fn>

const PassthroughStub = defineComponent({ template: '<div><slot /></div>' })

const DataGridStub = defineComponent({
  name: 'DataGrid',
  props: {
    data: { type: Array, default: () => [] },
    expanded: { type: [Object, Boolean], default: () => ({}) },
  },
  template: '<div data-test="data-grid"><slot name="empty" /></div>',
})

const stubs = {
  DataGrid: DataGridStub,
  ProductCombobox: defineComponent({ name: 'ProductCombobox', template: '<div />' }),
  SearchInput: defineComponent({ name: 'SearchInput', template: '<div />' }),
  StatusFilter: defineComponent({ name: 'StatusFilter', template: '<div />' }),
  Skeleton: PassthroughStub,
  Button: defineComponent({
    emits: ['click'],
    template: '<button @click="$emit(\'click\')"><slot /></button>',
  }),
  Input: defineComponent({ template: '<input>' }),
  Label: defineComponent({ template: '<label><slot /></label>' }),
  Badge: PassthroughStub,
  Spinner: defineComponent({ template: '<span>Loading...</span>' }),
  DialogRoot: defineComponent({ props: { open: Boolean }, template: '<div><slot /></div>' }),
  DialogPortal: PassthroughStub,
  DialogOverlay: PassthroughStub,
  DialogContent: PassthroughStub,
  DialogTitle: PassthroughStub,
  DialogDescription: PassthroughStub,
  DialogClose: PassthroughStub,
  AlertDialogRoot: defineComponent({ props: { open: Boolean }, template: '<div><slot /></div>' }),
  AlertDialogPortal: PassthroughStub,
  AlertDialogOverlay: PassthroughStub,
  AlertDialogContent: PassthroughStub,
  AlertDialogTitle: PassthroughStub,
  AlertDialogDescription: PassthroughStub,
  AlertDialogAction: PassthroughStub,
  AlertDialogCancel: PassthroughStub,
  RouterLink: PassthroughStub,
}

const RATE = {
  id: 'rate-1',
  productId: 'product-1',
  productName: 'Товар',
  productSku: 'SKU-1',
  workRateId: 'wr-1',
  assemblyRatePerDay: 100,
  validFrom: '2024-01-01',
  status: 'Active' as const,
  removedFrom: null,
  createdAt: '2024-01-01',
  updatedAt: null,
}

describe('ProductWorkRatesView — вход из карточки себестоимости', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routerMock.query = {}
    getRates.mockResolvedValue({
      items: [RATE],
      totalCount: 1,
      page: 1,
      pageSize: 25,
      statusCounts: { active: 1, inactive: 0, all: 1 },
    })
    getCatalogProbe.mockResolvedValue({ items: [], statusCounts: { active: 1, inactive: 0, all: 1 } })
    getWorkRates.mockResolvedValue({ items: [{ id: 'wr-1', name: 'Сборщик', dailyWage: 2000, isActive: true, createdAt: '2024-01-01' }] })
  })

  it('ищет товар по SKU и снимает фильтр статуса из query', async () => {
    routerMock.query = { productId: 'product-1', search: 'SKU-1', status: 'all' }

    const wrapper = mount(ProductWorkRatesView, { global: { stubs } })
    await flushPromises()

    expect(getRates).toHaveBeenCalledTimes(1)
    expect(getRates).toHaveBeenCalledWith(expect.objectContaining({
      status: 'All',
      search: 'SKU-1',
      page: 1,
    }))
    wrapper.unmount()
  })

  it('раскрывает историю и подсвечивает строку товара из query', async () => {
    routerMock.query = { productId: 'product-1', search: 'SKU-1', status: 'all' }

    const wrapper = mount(ProductWorkRatesView, { global: { stubs } })
    await flushPromises()

    const grid = wrapper.findComponent(DataGridStub)
    expect(grid.props('expanded')).toEqual({ 'product-1': true })
    expect(wrapper.text()).toContain('Показана норма выработки товара')
    wrapper.unmount()
  })

  it('без productId в query ведёт себя как обычный список', async () => {
    const wrapper = mount(ProductWorkRatesView, { global: { stubs } })
    await flushPromises()

    expect(getRates).toHaveBeenCalledWith(expect.objectContaining({ status: 'Active', search: undefined }))
    const grid = wrapper.findComponent(DataGridStub)
    expect(grid.props('expanded')).toEqual({})
    expect(wrapper.text()).not.toContain('Показана норма выработки товара')
    wrapper.unmount()
  })

  it('«Показать все нормы» убирает параметры контекста из адреса', async () => {
    routerMock.query = { productId: 'product-1', search: 'SKU-1', status: 'all' }

    const wrapper = mount(ProductWorkRatesView, { global: { stubs } })
    await flushPromises()

    const reset = wrapper.findAll('button').find(button => button.text() === 'Показать все нормы')
    expect(reset).toBeTruthy()
    await reset!.trigger('click')
    await flushPromises()

    expect(routerMock.replace).toHaveBeenCalledWith({ query: {} })
    wrapper.unmount()
  })
})
