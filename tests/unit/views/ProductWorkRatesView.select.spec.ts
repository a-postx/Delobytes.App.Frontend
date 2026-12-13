import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, defineComponent } from 'vue'
import type { VueWrapper } from '@vue/test-utils'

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

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  const { routerMock } = await import('../helpers/listRoute')
  return { ...actual, ...routerMock }
})

import { productWorkRatesApi, catalogProductsApi, workRatesApi } from '@/services/api'
import { resetRoute } from '../helpers/listRoute'
import ProductWorkRatesView from '@/views/ProductWorkRatesView.vue'

const getRates = productWorkRatesApi.getAll as ReturnType<typeof vi.fn>
const createRate = productWorkRatesApi.create as ReturnType<typeof vi.fn>
const getWorkRates = workRatesApi.getAll as ReturnType<typeof vi.fn>

const PassthroughStub = defineComponent({ template: '<div><slot /></div>' })
const DialogRootStub = defineComponent({
  props: { open: Boolean },
  template: '<div v-if="open"><slot /></div>',
})

const stubs = {
  DataGrid: defineComponent({
    props: ['data'],
    template: '<div data-test="grid">{{ JSON.stringify(data) }}</div>',
  }),
  ProductCombobox: defineComponent({
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<button type="button" data-test="pick-product" @click="$emit(\'update:modelValue\', \'product-1\')">pick</button>',
  }),
  SearchInput: defineComponent({ name: 'SearchInput', template: '<div data-test="search-input" />' }),
  StatusFilter: defineComponent({ name: 'StatusFilter', template: '<div data-test="status-filter" />' }),
  Skeleton: PassthroughStub,
  Button: defineComponent({
    emits: ['click'],
    template: '<button @click="$emit(\'click\')"><slot /></button>',
  }),
  Input: defineComponent({
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.type === \'number\' ? Number($event.target.value) : $event.target.value)" />',
  }),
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

const ACTIVE_RATES = [
  {
    id: 'wr-1',
    name: 'Сборщик',
    activeVersion: { id: 'v1', dailyWage: 2500, validFrom: '2026-01-01' },
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'wr-2',
    name: 'Упаковщик',
    activeVersion: { id: 'v2', dailyWage: 2100, validFrom: '2026-01-01' },
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
]

const emptyRatesPage = () => ({
  items: [],
  totalCount: 0,
  page: 1,
  pageSize: 25,
  statusCounts: { active: 0, inactive: 0, all: 0 },
})

const mountView = (): VueWrapper => mount(ProductWorkRatesView, { global: { stubs } })

const buttonByText = (wrapper: VueWrapper, text: string) =>
  wrapper.findAll('button').find(button => button.text().trim() === text)

const openCreateDialog = async (wrapper: VueWrapper): Promise<void> => {
  await buttonByText(wrapper, 'Добавить запись')!.trigger('click')
  await flushPromises()
}

const rateTrigger = (wrapper: VueWrapper) => wrapper.find('[aria-label="Ставка работы"]')

describe('ProductWorkRatesView — загрузка справочника ставок в диалоге', () => {
  beforeEach(() => {
    resetRoute('/catalogs/product-work-rates')
    vi.clearAllMocks()
    getRates.mockResolvedValue(emptyRatesPage())
    getWorkRates.mockResolvedValue({ items: ACTIVE_RATES })
    createRate.mockResolvedValue({})
  })

  it('не запрашивает ставки при открытии страницы', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(getWorkRates).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="grid"]').exists()).toBe(true)
  })

  it('запрашивает активные ставки при открытии диалога и подставляет первую', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)

    expect(getWorkRates).toHaveBeenCalledTimes(1)
    expect(getWorkRates).toHaveBeenCalledWith({
      isActive: true,
      page: 1,
      pageSize: 50,
      sortBy: 'name',
      sortDir: 'asc',
    }, expect.anything())
    expect(rateTrigger(wrapper).text()).toContain('Сборщик')
    expect(rateTrigger(wrapper).text()).toContain('день')
  })

  it('повторно открытый диалог не перезапрашивает справочник', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)
    await buttonByText(wrapper, 'Отмена')!.trigger('click')
    await flushPromises()
    await openCreateDialog(wrapper)

    expect(getWorkRates).toHaveBeenCalledTimes(1)
  })

  it('показывает «Загрузка…» и не даёт открыть список, пока справочник не пришёл', async () => {
    getWorkRates.mockReturnValue(new Promise(() => {}))
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)

    expect(rateTrigger(wrapper).text()).toContain('Загрузка…')
    expect(rateTrigger(wrapper).attributes('disabled')).toBeDefined()
  })

  it('показывает ошибку и повторяет запрос по кнопке «Повторить»', async () => {
    getWorkRates.mockRejectedValueOnce({ message: 'Network Error' })
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)

    expect(wrapper.text()).toContain('Не удалось загрузить ставки')

    await buttonByText(wrapper, 'Повторить')!.trigger('click')
    await flushPromises()

    expect(getWorkRates).toHaveBeenCalledTimes(2)
    expect(rateTrigger(wrapper).text()).toContain('Сборщик')
  })

  it('при отсутствии активных ставок блокирует выбор и отправку', async () => {
    getWorkRates.mockResolvedValue({ items: [] })
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)

    expect(rateTrigger(wrapper).text()).toContain('Нет активных ставок')
    expect(rateTrigger(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Сначала добавьте ставку работы')
    expect(buttonByText(wrapper, 'Добавить')!.attributes('disabled')).toBeDefined()
  })

  it('берёт подпись ставки строки из ответа сервера, не загружая справочник', async () => {
    getRates.mockResolvedValue({
      items: [{
        id: 'rate-1',
        productId: 'product-1',
        productName: 'Товар',
        productSku: 'SKU-1',
        workRateId: 'wr-1',
        workRateName: 'Сборщик',
        workRateDailyWage: 2500,
        assemblyRatePerDay: 100,
        validFrom: '2026-01-01',
        status: 'Active',
        removedFrom: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: null,
      }],
      totalCount: 1,
      page: 1,
      pageSize: 25,
      statusCounts: { active: 1, inactive: 0, all: 1 },
    })

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Сборщик')
    expect(getWorkRates).not.toHaveBeenCalled()
  })

  it('отправляет выбранную ставку в запросе создания нормы', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openCreateDialog(wrapper)
    await wrapper.find('[data-test="pick-product"]').trigger('click')
    await wrapper.find('input[type="number"]').setValue('120')
    await buttonByText(wrapper, 'Добавить')!.trigger('click')
    await flushPromises()

    expect(createRate).toHaveBeenCalledWith(expect.objectContaining({
      productId: 'product-1',
      workRateId: 'wr-1',
    }))
  })
})

describe('ProductWorkRatesView — пустое состояние без запроса каталога', () => {
  const emptyStateStubs = {
    ...stubs,
    DataGrid: defineComponent({
      props: ['data'],
      template: '<div data-test="grid"><slot name="empty" /></div>',
    }),
    RouterLink: defineComponent({
      props: ['to'],
      template: '<a :href="to"><slot /></a>',
    }),
  }

  it('показывает подсказку со ссылкой в каталог и не запрашивает товары', async () => {
    resetRoute('/catalogs/product-work-rates')
    vi.clearAllMocks()
    getRates.mockResolvedValue(emptyRatesPage())

    const wrapper = mount(ProductWorkRatesView, { global: { stubs: emptyStateStubs } })
    await flushPromises()

    expect(wrapper.text()).toContain('Норм выработки пока нет')
    expect(wrapper.find('a[href="/catalogs/products"]').exists()).toBe(true)
    expect(catalogProductsApi.getAll).not.toHaveBeenCalled()
  })
})
