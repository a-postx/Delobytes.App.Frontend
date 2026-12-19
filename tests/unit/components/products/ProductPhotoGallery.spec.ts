import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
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

beforeEach(() => {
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

  it('makes a non-main photo the main one by moving it to the front', async () => {
    const wrapper = factory({ editable: true })
    const makeMain = wrapper.findAll('button[aria-label="Сделать главным"]')[0]

    await makeMain.trigger('click')

    expect(wrapper.emitted('reorder')).toEqual([[['group-2', 'group-1']]])
  })

  it('moves the main photo right', async () => {
    const wrapper = factory({ editable: true })

    await wrapper.findAll('button[aria-label="Переместить фото вправо"]')[0].trigger('click')

    expect(wrapper.emitted('reorder')).toEqual([[['group-2', 'group-1']]])
  })

  it('moves a photo left', async () => {
    const reversed = [
      { ...photos[1], displayOrder: 1 },
      { ...photos[0], displayOrder: 2 },
      photos[2],
    ]
    const wrapper = factory({ photos: reversed, editable: true })

    await wrapper.findAll('button[aria-label="Переместить фото влево"]')[0].trigger('click')

    expect(wrapper.emitted('reorder')).toEqual([[['group-1', 'group-2']]])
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
})
