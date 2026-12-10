import { computed, ref } from 'vue'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { GetProductResponse } from '@/types/products'
import { ProductStatus } from '@/types/products'

vi.mock('@/services/api', () => ({
  catalogProductsApi: {
    getById: vi.fn(),
    getChannelLinks: vi.fn(),
    update: vi.fn(),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ canWrite: computed(() => true) }),
}))

vi.mock('@/composables/useApi', () => ({
  // Mirrors the real priority: the server message wins over the fallback.
  extractErrorCode: () => undefined,
  extractErrorMessage: (error: any, fallback: string): string =>
    error?.response?.data?.message || fallback,
  extractFieldErrors: () => undefined,
}))

const routeParams = ref<Record<string, string>>({ id: 'product-1' })
const routeQuery = ref<Record<string, string>>({})
const routerBack = vi.fn()
const routerPush = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: routeParams.value, query: routeQuery.value }),
  useRouter: () => ({ push: routerPush, back: routerBack }),
  // The view registers a leave guard for unsaved changes through the shared composable, so the
  // module mock has to expose the hook. Navigation itself is not under test here, and the stub
  // simply never blocks the (nonexistent) transitions.
  onBeforeRouteLeave: vi.fn(),
}))

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { catalogProductsApi } from '@/services/api'
import ProductEditView from '@/views/ProductEditView.vue'

const getById = catalogProductsApi.getById as ReturnType<typeof vi.fn>
const getChannelLinks = catalogProductsApi.getChannelLinks as ReturnType<typeof vi.fn>
const update = catalogProductsApi.update as ReturnType<typeof vi.fn>

const baseProduct: GetProductResponse = {
  id: 'product-1',
  code: 'P-000001',
  sku: 'SKU-001',
  name: 'Товар',
  description: 'Описание',
  status: ProductStatus.Active,
  createdAt: '2024-01-01T00:00:00Z',
  creationSource: 'Manual',
  barcodes: [{ value: '4600000000001', type: 'wildberries', isDefault: true }],
  packingUnit: { lengthCm: 10, widthCm: 20, heightCm: 30, weightKg: 1 },
  photos: [],
}

const linkedProduct: GetProductResponse = {
  ...baseProduct,
  sku: 'WB-VENDOR-CODE',
  creationSource: 'WildberriesImport',
  channelLinks: [{
    channelId: 'channel-wb',
    channelName: 'Wildberries',
    channelCode: 'wildberries',
    externalProductId: '123456789',
    externalSku: 'WB-VENDOR-CODE',
    name: 'Название на WB',
    description: 'Описание на WB',
    packingUnit: { lengthCm: 1, widthCm: 2, heightCm: 3, weightKg: 0.5 },
    lastSyncedAt: '2024-02-01T10:00:00Z',
    isActive: true,
  }],
}

const factory = () => mount(ProductEditView, {
  global: {
    stubs: {
      ProductPhotoGallery: true,
      ProductBomEditor: true,
      ProductChannelSummaryRow: {
        props: ['link'],
        template: '<div class="product-channel-summary-row">{{ link.externalProductId }}</div>',
      },
      ProductChannelBadges: {
        props: ['links'],
        template: '<div class="product-channel-badges">{{ links.length }}</div>',
      },
      Button: {
        props: ['disabled'],
        template: '<button :disabled="disabled"><slot /></button>',
      },
      CopyButton: true,
      Spinner: true,
      Skeleton: true,
    },
  },
})

const mountWith = async (product: GetProductResponse) => {
  getById.mockResolvedValue(product)
  const wrapper = factory()
  await flushPromises()
  return wrapper
}

const saveButton = (wrapper: ReturnType<typeof factory>) =>
  wrapper.findAll('button').find(b => b.text().includes('Сохранить'))

// Содержимое каналов читается отдельным запросом при активации вкладки: по умолчанию его нет,
// а тест, которому оно нужно, открывает вкладку через query и подставляет ответ.
beforeEach(() => {
  routeQuery.value = {}
  getChannelLinks.mockResolvedValue({ items: [] })
})

describe('ProductEditView: канонические поля связанного товара', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeParams.value = { id: 'product-1' }
  })

  it('оставляет редактируемыми все поля связанного товара', async () => {
    // Импорт больше не перезаписывает канонические поля после создания, поэтому блокировка снята.
    const wrapper = await mountWith(linkedProduct)

    expect((wrapper.find('#sku').element as HTMLInputElement).disabled).toBe(false)
    expect((wrapper.find('#name').element as HTMLInputElement).disabled).toBe(false)
    expect((wrapper.find('#description').element as HTMLTextAreaElement).disabled).toBe(false)
    expect((wrapper.find('input[placeholder="Длина"]').element as HTMLInputElement).disabled).toBe(false)

    // Бар сохранения появляется вместе с несохранённой правкой, а не до неё.
    expect(saveButton(wrapper)).toBeFalsy()
    await wrapper.find('#name').setValue('Товар после правки')
    expect(saveButton(wrapper)).toBeTruthy()
  })

  it('показывает код товара только для чтения и карточку канала', async () => {
    routeQuery.value = { tab: 'channels' }
    getChannelLinks.mockResolvedValue({ items: linkedProduct.channelLinks ?? [] })

    const wrapper = await mountWith(linkedProduct)

    const code = wrapper.find('#code').element as HTMLInputElement
    expect(code.value).toBe('P-000001')
    expect(code.disabled).toBe(true)

    expect(wrapper.find('.product-channel-summary-row').exists()).toBe(true)
    expect(wrapper.find('.product-channel-summary-row').text()).toBe('123456789')
  })

  it('отправляет канонические поля вместе с изменённым SKU', async () => {
    const wrapper = await mountWith(linkedProduct)
    update.mockResolvedValue(undefined)

    await wrapper.find('#sku').setValue('NEW-INTERNAL-SKU')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith('product-1', {
      sku: 'NEW-INTERNAL-SKU',
      name: 'Товар',
      description: 'Описание',
      barcodes: [{ value: '4600000000001', type: 'wildberries', isDefault: true }],
      packingUnit: { lengthCm: 10, widthCm: 20, heightCm: 30, weightKg: 1 },
    })
  })

  it('не отправляет SKU, если он не менялся', async () => {
    // Сохранение без правок не должно поднимать SKU, а вместе с ним UpdatedAt.
    const wrapper = await mountWith(linkedProduct)
    update.mockResolvedValue(undefined)

    await wrapper.find('#description').setValue('Описание с правкой')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    const payload = update.mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(payload).not.toHaveProperty('sku')
    expect(payload.name).toBe('Товар')
  })

  it('отклоняет пустой SKU без запроса к API', async () => {
    const wrapper = await mountWith(linkedProduct)

    await wrapper.find('#sku').setValue('   ')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(update).not.toHaveBeenCalled()
  })

  it('показывает сообщение сервера при конфликте SKU', async () => {
    const wrapper = await mountWith(linkedProduct)

    update.mockRejectedValue({
      response: {
        status: 409,
        data: {
          code: 'catalog.product.sku_conflict',
          message: 'Товар с таким артикулом уже существует.',
        },
      },
    })

    const { toast } = await import('vue-sonner')

    await wrapper.find('#sku').setValue('TAKEN-SKU')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith('Товар с таким артикулом уже существует.')
  })
})

describe('ProductEditView: габариты упаковки', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeParams.value = { id: 'product-1' }
  })

  it('не отправляет нулевые габариты, если размеры не заполнены', async () => {
    // Ноль означает «неизвестно»: пустая форма не должна создавать каноническую строку 0×0×0.
    const wrapper = await mountWith({
      ...baseProduct,
      packingUnit: undefined,
      channelLinks: [],
    })
    update.mockResolvedValue(undefined)

    await wrapper.find('#name').setValue('Товар без габаритов')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    const payload = update.mock.calls.at(-1)?.[1] as Record<string, unknown>
    expect(payload).not.toHaveProperty('packingUnit')
  })

  it('не подставляет нули вместо незаполненного размера', async () => {
    const wrapper = await mountWith({
      ...baseProduct,
      packingUnit: undefined,
      channelLinks: [],
    })
    update.mockResolvedValue(undefined)

    await wrapper.find('input[placeholder="Длина"]').setValue('12')
    await wrapper.find('input[placeholder="Ширина"]').setValue('8')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    const payload = update.mock.calls.at(-1)?.[1] as { packingUnit?: Record<string, number> }
    // Неполный набор уходит как есть, и сервер отклоняет его вместо молчаливой записи нуля.
    expect(Number.isNaN(payload.packingUnit?.heightCm)).toBe(true)
    expect(payload.packingUnit?.lengthCm).toBe(12)
  })

  it('отправляет полный набор размеров', async () => {
    const wrapper = await mountWith({
      ...baseProduct,
      packingUnit: undefined,
      channelLinks: [],
    })
    update.mockResolvedValue(undefined)

    await wrapper.find('input[placeholder="Длина"]').setValue('12')
    await wrapper.find('input[placeholder="Ширина"]').setValue('8')
    await wrapper.find('input[placeholder="Высота"]').setValue('4')
    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    const payload = update.mock.calls.at(-1)?.[1] as { packingUnit?: Record<string, number> }
    expect(payload.packingUnit).toEqual({ lengthCm: 12, widthCm: 8, heightCm: 4 })
  })
})

describe('ProductEditView: символика баркодов', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeParams.value = { id: 'product-1' }
  })

  it('renders a canonical barcode as a neutral badge, never in the channel colour', async () => {
    const wrapper = await mountWith(baseProduct)

    const badge = wrapper.findAll('span').find(node => node.text() === '4600000000001')

    expect(badge).toBeTruthy()
    expect(badge!.classes()).toContain('bg-muted')
    expect(badge!.classes()).not.toContain('bg-badge-wb')
    expect(wrapper.html()).not.toContain('bg-badge-wb')
  })

  it('offers a symbology selector with exactly one option', async () => {
    const wrapper = await mountWith(baseProduct)

    const select = wrapper.find('select[aria-label="Символика баркода"]')

    expect(select.exists()).toBe(true)
    expect((select.element as HTMLSelectElement).value).toBe('EAN13')

    const options = select.findAll('option')
    expect(options).toHaveLength(1)
    expect(options[0].text()).toBe('EAN13')
  })

  it('saves a newly added barcode as EAN13', async () => {
    const wrapper = await mountWith(baseProduct)
    update.mockResolvedValue(undefined)

    await wrapper.find('input[aria-label="Значение баркода"]').setValue('4600000000002')

    const addButton = wrapper.find('select[aria-label="Символика баркода"]')
      .element
      .parentElement!
      .querySelector('button')

    addButton!.dispatchEvent(new MouseEvent('click'))
    await flushPromises()

    await saveButton(wrapper)!.trigger('click')
    await flushPromises()

    const payload = update.mock.calls.at(-1)?.[1] as { barcodes: Array<Record<string, unknown>> }
    expect(payload.barcodes).toContainEqual({
      value: '4600000000002',
      type: 'EAN13',
      isDefault: false,
    })
  })
})

describe('ProductEditView: маршрут', () => {
  beforeEach(() => vi.clearAllMocks())

  it('показывает «не найдено» без запроса, когда параметр id отсутствует', async () => {
    routeParams.value = {}

    const wrapper = factory()
    await flushPromises()

    expect(getById).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Товар не найден')
  })

  it('запрашивает товар по параметру маршрута', async () => {
    routeParams.value = { id: 'product-42' }
    getById.mockResolvedValue({ ...baseProduct, id: 'product-42', channelLinks: [] })

    const wrapper = factory()
    await flushPromises()

    expect(getById).toHaveBeenCalledWith('product-42')
    wrapper.unmount()
  })

  it('показывает «не найдено», когда бэкенд отвечает 404', async () => {
    routeParams.value = { id: 'missing' }
    getById.mockRejectedValue({
      response: {
        status: 404,
        data: { code: 'catalog.product.not_found', message: 'Товар не найден.' },
      },
    })

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).toContain('Товар не найден')
    wrapper.unmount()
  })
})

/**
 * Кнопка «Назад к каталогу» не должна терять выборку списка: поиск, вкладка и страница живут
 * в адресе, который пользователь покинул, поэтому возврат идёт по истории.
 */
describe('ProductEditView: возврат к каталогу', () => {
  const backButton = (wrapper: ReturnType<typeof factory>) =>
    wrapper.findAll('button').find(button => button.text().includes('Назад к каталогу'))

  beforeEach(() => {
    vi.clearAllMocks()
    routeParams.value = { id: 'product-1' }
    getById.mockResolvedValue(baseProduct)
  })

  afterEach(() => {
    window.history.replaceState(null, '')
  })

  it('возвращается по истории, сохраняя выборку списка', async () => {
    window.history.replaceState({ back: '/catalogs/products?search=%D0%BD%D0%BE%D1%81%D0%BA%D0%B8' }, '')

    const wrapper = factory()
    await flushPromises()

    await backButton(wrapper)?.trigger('click')
    await flushPromises()

    expect(routerBack).toHaveBeenCalledTimes(1)
    expect(routerPush).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('открывает каталог по умолчанию, если истории нет', async () => {
    window.history.replaceState(null, '')

    const wrapper = factory()
    await flushPromises()

    await backButton(wrapper)?.trigger('click')
    await flushPromises()

    expect(routerBack).not.toHaveBeenCalled()
    expect(routerPush).toHaveBeenCalledWith({ name: 'products' })
    wrapper.unmount()
  })
})
