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
  if (typeof HTMLElement.prototype.scrollIntoView !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
  }
})

describe('ProductPhotoGallery: выбор варианта изображения', () => {
  const photosWithThumbnails: ProductPhoto[] = [
    {
      id: 'large-1',
      groupId: 'group-1',
      displayOrder: 1,
      sizeVariant: 'large',
      url: 'https://cdn.test/1.webp',
      width: 1600,
      height: 2000,
    },
    {
      id: 'large-2',
      groupId: 'group-2',
      displayOrder: 2,
      sizeVariant: 'large',
      url: 'https://cdn.test/2.webp',
      width: 1600,
      height: 1200,
    },
    {
      id: 'large-3',
      groupId: 'group-3',
      displayOrder: 3,
      sizeVariant: 'large',
      url: 'https://cdn.test/3.webp',
      width: 1600,
      height: 1200,
    },
    {
      id: 'thumb-1',
      groupId: 'group-1',
      displayOrder: 1,
      sizeVariant: 'thumbnail',
      url: 'https://cdn.test/1-thumb.webp',
      width: 400,
      height: 500,
    },
    {
      id: 'thumb-2',
      groupId: 'group-2',
      displayOrder: 2,
      sizeVariant: 'thumbnail',
      url: 'https://cdn.test/2-thumb.webp',
      width: 400,
      height: 300,
    },
  ]

  it('keeps the large variant for the main photo and uses thumbnails for grid tiles with fallback', () => {
    const wrapper = factory({ photos: photosWithThumbnails })

    expect(wrapper.find('.photo-main img').attributes('src')).toBe('https://cdn.test/1.webp')

    const tiles = wrapper.findAll('.photo-tile-shell img')
    expect(tiles.map(tile => tile.attributes('src'))).toEqual([
      'https://cdn.test/2-thumb.webp',
      'https://cdn.test/3.webp',
    ])
    expect(tiles[0].attributes('width')).toBe('400')
    expect(tiles[0].attributes('height')).toBe('300')
    expect(tiles[1].attributes('width')).toBe('1600')
    expect(tiles[1].attributes('height')).toBe('1200')
  })

  it('keeps the large variant in the lightbox and uses thumbnails in its strip with fallback', async () => {
    const wrapper = factory({ photos: photosWithThumbnails })

    await wrapper.find('.photo-main').trigger('click')
    await flushPromises()

    expect(document.body.querySelector('.lightbox-img')?.getAttribute('src')).toBe('https://cdn.test/1.webp')

    const thumbs = Array.from(document.body.querySelectorAll('.lightbox-thumb-img'))
    expect(thumbs.map(thumb => thumb.getAttribute('src'))).toEqual([
      'https://cdn.test/1-thumb.webp',
      'https://cdn.test/2-thumb.webp',
      'https://cdn.test/3.webp',
    ])
    expect(thumbs[0].getAttribute('width')).toBe('400')
    expect(thumbs[0].getAttribute('height')).toBe('500')

    ;(document.body.querySelector('[data-thumb-index="1"]') as HTMLElement).click()
    await flushPromises()

    expect(document.body.querySelector('.lightbox-img')?.getAttribute('src')).toBe('https://cdn.test/2.webp')

    wrapper.unmount()
  })

  it('uses the large variant as a fallback when a thumbnail row is missing', () => {
    const wrapper = factory({
      photos: [
        photosWithThumbnails[0],
        photosWithThumbnails[1],
      ],
    })

    const tile = wrapper.find('.photo-tile-shell img')
    expect(tile.attributes('src')).toBe('https://cdn.test/2.webp')
    expect(tile.attributes('width')).toBe('1600')
    expect(tile.attributes('height')).toBe('1200')
  })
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
    expect(ghost!.querySelector('img')!.getAttribute('src')).toBe('https://cdn.test/1-thumb.webp')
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
