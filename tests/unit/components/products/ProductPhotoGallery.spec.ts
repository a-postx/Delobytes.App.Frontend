import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ProductPhotoGallery from '@/components/products/ProductPhotoGallery.vue'
import type { ProductPhoto } from '@/types/products'

const photos: ProductPhoto[] = [
  {
    id: 'large-1',
    groupId: 'group-1',
    displayOrder: 1,
    sizeVariant: 'large',
    url: 'https://cdn.test/1.webp',
  },
  {
    id: 'large-2',
    groupId: 'group-2',
    displayOrder: 2,
    sizeVariant: 'large',
    url: 'https://cdn.test/2.webp',
  },
  {
    id: 'thumb-1',
    groupId: 'group-1',
    displayOrder: 1,
    sizeVariant: 'thumbnail',
    url: 'https://cdn.test/1-thumb.webp',
  },
]

const stubs = {
  Button: {
    props: ['disabled', 'variant', 'size'],
    template: '<button type="button" :disabled="disabled"><slot /></button>',
  },
}

const factory = (props: Record<string, unknown> = {}) =>
  mount(ProductPhotoGallery, {
    props: { photos, ...props },
    global: { stubs },
  })

const pointerEvent = (
  type: string,
  init: { clientX: number; clientY: number; pointerId?: number; button?: number },
): MouseEvent => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX,
    clientY: init.clientY,
    button: init.button ?? 0,
  })
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 })
  return event
}

const setRect = (element: Element, left: number, top: number, width: number, height: number): void => {
  element.getBoundingClientRect = () => ({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect)
}

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  if (typeof URL.createObjectURL !== 'function') {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:preview') })
  }
})

describe('ProductPhotoGallery: режим редактирования', () => {
  it('hides edit controls when not editable', () => {
    const wrapper = factory()

    expect(wrapper.find('input[aria-label="Выбрать фотографии"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Удалить фото"]').exists()).toBe(false)
  })

  it('emits selected files', async () => {
    const wrapper = factory({ editable: true })
    const input = wrapper.find('input[aria-label="Выбрать фотографии"]')
    const file = new File(['x'], 'photo.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

    await input.trigger('change')

    const emitted = wrapper.emitted('files-selected')
    expect(emitted).toHaveLength(1)
    expect((emitted![0][0] as File[])[0].name).toBe('photo.png')
  })

  it('emits remove with the group id of the main photo', async () => {
    const wrapper = factory({ editable: true })

    await wrapper.find('button[aria-label="Удалить фото"]').trigger('click')

    expect(wrapper.emitted('remove')).toEqual([['group-1']])
  })

  it('has no star or arrow reorder buttons', () => {
    const wrapper = factory({ editable: true })

    expect(wrapper.find('button[aria-label="Сделать главным"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Переместить фото влево"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Переместить фото вправо"]').exists()).toBe(false)
    expect(wrapper.findAll('button[aria-label="Удалить фото"]')).toHaveLength(2)
  })

  it('reorders photos by drag and drop with a floating copy and live preview', async () => {
    const wrapper = factory({ editable: true })
    const mainShell = wrapper.find('.photo-main-shell')
    const tileShell = wrapper.find('.photo-tile-shell')
    setRect(mainShell.element, 0, 0, 100, 133)
    setRect(tileShell.element, 110, 0, 100, 133)

    mainShell.element.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 60, pointerId: 1 }))
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 160, clientY: 60, pointerId: 1 }))
    await flushPromises()

    const ghost = document.body.querySelector('.photo-drag-ghost')
    expect(ghost).not.toBeNull()
    expect(ghost!.querySelector('img')!.getAttribute('src')).toBe('https://cdn.test/1.webp')
    expect(wrapper.find('.photo-main img').attributes('src')).toBe('https://cdn.test/2.webp')
    expect(wrapper.emitted('reorder')).toBeUndefined()

    window.dispatchEvent(pointerEvent('pointerup', { clientX: 160, clientY: 60, pointerId: 1 }))
    await flushPromises()

    expect(wrapper.emitted('reorder')).toEqual([[['group-2', 'group-1']]])
    expect(document.body.querySelector('.photo-drag-ghost')).toBeNull()
  })

  it('restores the original order when dragging is cancelled', async () => {
    const wrapper = factory({ editable: true })
    const mainShell = wrapper.find('.photo-main-shell')
    const tileShell = wrapper.find('.photo-tile-shell')
    setRect(mainShell.element, 0, 0, 100, 133)
    setRect(tileShell.element, 110, 0, 100, 133)

    mainShell.element.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 60, pointerId: 1 }))
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 160, clientY: 60, pointerId: 1 }))
    await flushPromises()
    window.dispatchEvent(pointerEvent('pointercancel', { clientX: 160, clientY: 60, pointerId: 1 }))
    await flushPromises()

    expect(wrapper.find('.photo-main img').attributes('src')).toBe('https://cdn.test/1.webp')
    expect(wrapper.emitted('reorder')).toBeUndefined()
  })

  it('does not start dragging when editing is disabled or busy', async () => {
    const wrapper = factory({ editable: true, busy: true })
    const mainShell = wrapper.find('.photo-main-shell')
    setRect(mainShell.element, 0, 0, 100, 133)

    mainShell.element.dispatchEvent(pointerEvent('pointerdown', { clientX: 50, clientY: 60, pointerId: 1 }))
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 160, clientY: 60, pointerId: 1 }))
    await flushPromises()

    expect(document.body.querySelector('.photo-drag-ghost')).toBeNull()
  })

  it('disables editing controls while busy', () => {
    const wrapper = factory({ editable: true, busy: true })

    expect((wrapper.find('button[aria-label="Удалить фото"]').element as HTMLButtonElement).disabled).toBe(true)
    const addButton = wrapper.findAll('button').find(button => button.text().includes('Добавить фото'))
    expect((addButton!.element as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the add photo button in the empty state', () => {
    const wrapper = factory({ photos: [], editable: true })

    expect(wrapper.text()).toContain('Добавить фото')
    expect(wrapper.find('input[aria-label="Выбрать фотографии"]').exists()).toBe(true)
  })

  it('renders all photos without a "+N" tile while editing', () => {
    const manyPhotos = Array.from({ length: 8 }, (_, index) => ({
      id: `large-${index + 1}`,
      groupId: `group-${index + 1}`,
      displayOrder: index + 1,
      sizeVariant: 'large',
      url: `https://cdn.test/${index + 1}.webp`,
    }))

    const wrapper = factory({ photos: manyPhotos, editable: true })

    expect(wrapper.findAll('.photo-tile-shell')).toHaveLength(7)
    expect(wrapper.text()).not.toContain('Показать все фото')
  })

  it('collapses extra photos behind "+N" in read-only mode', () => {
    const manyPhotos = Array.from({ length: 8 }, (_, index) => ({
      id: `large-${index + 1}`,
      groupId: `group-${index + 1}`,
      displayOrder: index + 1,
      sizeVariant: 'large',
      url: `https://cdn.test/${index + 1}.webp`,
    }))

    const wrapper = factory({ photos: manyPhotos })

    expect(wrapper.findAll('.photo-tile-shell')).toHaveLength(5)
    expect(wrapper.text()).toContain('+2')
  })
})
