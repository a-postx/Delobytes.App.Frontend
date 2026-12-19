// @vitest-environment jsdom
import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { GetProductResponse, ProductPhoto } from '@/types/products'
import { ProductStatus } from '@/types/products'

const canWrite = ref(true)

vi.mock('@/services/api', () => ({
  catalogProductsApi: {
    getById: vi.fn(),
    getChannelLinks: vi.fn(),
    update: vi.fn(),
    uploadPhoto: vi.fn(),
    deletePhoto: vi.fn(),
    reorderPhotos: vi.fn(),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ canWrite: computed(() => canWrite.value) }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'product-1' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  onBeforeRouteLeave: vi.fn(),
}))

vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { catalogProductsApi } from '@/services/api'
import ProductEditView from '@/views/ProductEditView.vue'

const getById = catalogProductsApi.getById as ReturnType<typeof vi.fn>
const getChannelLinks = catalogProductsApi.getChannelLinks as ReturnType<typeof vi.fn>
const uploadPhoto = catalogProductsApi.uploadPhoto as ReturnType<typeof vi.fn>
const deletePhoto = catalogProductsApi.deletePhoto as ReturnType<typeof vi.fn>
const reorderPhotos = catalogProductsApi.reorderPhotos as ReturnType<typeof vi.fn>

const large = (groupId: string, displayOrder: number): ProductPhoto => ({
  id: `large-${groupId}`,
  groupId,
  displayOrder,
  sizeVariant: 'large',
  url: `https://cdn.test/${groupId}.webp`,
})

const thumb = (groupId: string, displayOrder: number): ProductPhoto => ({
  id: `thumb-${groupId}`,
  groupId,
  displayOrder,
  sizeVariant: 'thumbnail',
  url: `https://cdn.test/${groupId}-thumb.webp`,
})

const baseProduct: GetProductResponse = {
  id: 'product-1',
  code: 'P-000001',
  sku: 'SKU-001',
  name: 'Товар',
  description: '',
  status: ProductStatus.Active,
  createdAt: '2024-01-01T00:00:00Z',
  creationSource: 'Manual',
  barcodes: [],
  photos: [large('group-1', 1), thumb('group-1', 1), large('group-2', 2), thumb('group-2', 2)],
}

const mountView = async () => {
  getById.mockResolvedValue({ ...baseProduct, photos: [...(baseProduct.photos ?? [])] })
  const wrapper = mount(ProductEditView, {
    global: {
      stubs: {
        ProductBomEditor: true,
        CopyButton: true,
        Spinner: true,
        Skeleton: true,
        Button: {
          props: ['disabled', 'variant', 'size'],
          template: '<button type="button" :disabled="disabled"><slot /></button>',
        },
      },
    },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  canWrite.value = true
  getChannelLinks.mockResolvedValue({ items: [] })
  if (typeof URL.createObjectURL !== 'function') {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:preview') })
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  }
})

describe('ProductEditView: управление фотографиями', () => {
  it('deletes a photo by groupId and updates the gallery', async () => {
    const wrapper = await mountView()
    deletePhoto.mockResolvedValue({
      photos: [large('group-2', 1), thumb('group-2', 1)],
    })

    await wrapper.find('button[aria-label="Удалить фото"]').trigger('click')
    await flushPromises()

    expect(deletePhoto).toHaveBeenCalledWith('product-1', 'group-1')
    expect(wrapper.findAll('button[aria-label="Удалить фото"]')).toHaveLength(1)
  })

  it('changes the photo order through drag and drop', async () => {
    const wrapper = await mountView()
    reorderPhotos.mockResolvedValue({
      photos: [large('group-2', 1), thumb('group-2', 1), large('group-1', 2), thumb('group-1', 2)],
    })

    const shells = wrapper.findAll('[data-photo-group-id]')
    const main = shells.find(shell => shell.attributes('data-photo-group-id') === 'group-1')!
    const second = shells.find(shell => shell.attributes('data-photo-group-id') === 'group-2')!
    main.element.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 133, width: 100, height: 133, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
    second.element.getBoundingClientRect = () => ({ left: 110, top: 0, right: 210, bottom: 133, width: 100, height: 133, x: 110, y: 0, toJSON: () => ({}) } as DOMRect)

    const pointerEvent = (type: string, clientX: number, clientY: number): MouseEvent => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 })
      Object.defineProperty(event, 'pointerId', { value: 1 })
      return event
    }

    second.element.dispatchEvent(pointerEvent('pointerdown', 160, 60))
    window.dispatchEvent(pointerEvent('pointermove', 50, 60))
    await flushPromises()
    window.dispatchEvent(pointerEvent('pointerup', 50, 60))
    await flushPromises()

    expect(reorderPhotos).toHaveBeenCalledWith('product-1', ['group-2', 'group-1'])
  })

  it('uploads selected photos and updates the gallery', async () => {
    const wrapper = await mountView()
    uploadPhoto.mockResolvedValue({
      photos: [
        ...(baseProduct.photos ?? []),
        large('group-3', 3),
        thumb('group-3', 3),
      ],
    })
    const file = new File(['x'], 'new.png', { type: 'image/png' })
    const input = wrapper.find('input[aria-label="Выбрать фотографии"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

    await input.trigger('change')
    await flushPromises()

    expect(uploadPhoto).toHaveBeenCalledWith('product-1', file)
    expect(wrapper.findAll('button[aria-label="Удалить фото"]')).toHaveLength(3)
  })

  it('hides photo editing controls for a read-only user', async () => {
    canWrite.value = false
    const wrapper = await mountView()

    expect(wrapper.find('input[aria-label="Выбрать фотографии"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Удалить фото"]').exists()).toBe(false)
  })
})
