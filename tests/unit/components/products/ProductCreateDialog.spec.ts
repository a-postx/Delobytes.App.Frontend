import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  catalogProductsApi: {
    create: vi.fn(),
    uploadPhoto: vi.fn(),
  },
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
import { catalogProductsApi } from '@/services/api'
import { toast } from 'vue-sonner'
import ProductCreateDialog from '@/components/products/ProductCreateDialog.vue'

const createApi = catalogProductsApi.create as ReturnType<typeof vi.fn>
const uploadPhotoApi = catalogProductsApi.uploadPhoto as ReturnType<typeof vi.fn>
const toastError = toast.error as ReturnType<typeof vi.fn>

const photoFile = (name = 'photo.png', type = 'image/png', size = 1024): File => {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

const selectFiles = async (wrapper: ReturnType<typeof factory>, files: File[]): Promise<void> => {
  const input = wrapper.find('input[aria-label="Выбрать фотографии"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
}

const globalStubs = {
  DialogRoot: { template: '<div><slot /></div>' },
  DialogPortal: { template: '<div><slot /></div>' },
  DialogOverlay: { template: '<div />' },
  DialogContent: { template: '<div><slot /></div>' },
  DialogTitle: { template: '<h2><slot /></h2>' },
  DialogDescription: { template: '<p><slot /></p>' },
  DialogClose: { template: '<span><slot /></span>' },
  Spinner: { template: '<span />' },
  Button: { props: ['disabled', 'variant', 'size'], template: '<button type="button" :disabled="disabled"><slot /></button>' },
  Input: { props: ['modelValue'], emits: ['update:modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
  Textarea: { props: ['modelValue'], emits: ['update:modelValue'], template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
  Label: { props: ['for'], template: '<label :for="$props.for"><slot /></label>' },
  Badge: { template: '<span><slot /></span>' },
}

function factory() {
  return mount(ProductCreateDialog, {
    props: { open: true },
    global: { stubs: globalStubs },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  if (typeof URL.createObjectURL !== 'function') {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:preview') })
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  }
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})

describe('ProductCreateDialog: символика баркодов', () => {

  it('offers a symbology selector with exactly one option', () => {
    const wrapper = factory()

    const select = wrapper.find('select[aria-label="Символика баркода"]')

    expect(select.exists()).toBe(true)
    expect((select.element as HTMLSelectElement).value).toBe('EAN13')

    const options = select.findAll('option')
    expect(options).toHaveLength(1)
    expect(options[0].text()).toBe('EAN13')
  })

  it('creates a product with a barcode of type EAN13', async () => {
    createApi.mockResolvedValue({ id: 'product-1', code: 'P-000001' })
    const wrapper = factory()

    await wrapper.find('#create-sku').setValue('SKU-001')
    await wrapper.find('#create-name').setValue('Товар')
    await wrapper.find('input[aria-label="Значение баркода"]').setValue('4600000000001')

    const addButton = wrapper.find('select[aria-label="Символика баркода"]')
      .element
      .parentElement!
      .querySelector('button')

    addButton!.dispatchEvent(new MouseEvent('click'))
    await flushPromises()

    const createButton = wrapper.findAll('button').find(button => button.text() === 'Создать')
    await createButton!.trigger('click')
    await flushPromises()

    expect(createApi).toHaveBeenCalledWith({
      sku: 'SKU-001',
      name: 'Товар',
      description: undefined,
      barcodes: [{ value: '4600000000001', type: 'EAN13', isDefault: false }],
    })
  })
})

describe('ProductCreateDialog: фотографии', () => {
  beforeEach(() => {
    createApi.mockResolvedValue({ id: 'product-1', code: 'P-000001' })
    uploadPhotoApi.mockResolvedValue({ photos: [] })
  })

  it('shows a preview after selecting a valid image', async () => {
    const wrapper = factory()

    await selectFiles(wrapper, [photoFile()])

    expect(wrapper.find('img[src="blob:preview"]').exists()).toBe(true)
  })

  it('has no "Фотографии товара" label and no "Нет фотографий" placeholder', () => {
    const wrapper = factory()

    expect(wrapper.text()).not.toContain('Фотографии товара')
    expect(wrapper.text()).not.toContain('Нет фотографий')
    expect(wrapper.find('button[aria-label="Загрузить фотографии"]').exists()).toBe(true)
  })

  it('opens the file picker when the drop zone is clicked', async () => {
    const wrapper = factory()
    const input = wrapper.find('input[aria-label="Выбрать фотографии"]').element as HTMLInputElement
    const clickSpy = vi.spyOn(input, 'click')

    await wrapper.find('button[aria-label="Загрузить фотографии"]').trigger('click')

    expect(clickSpy).toHaveBeenCalledOnce()
  })

  it('accepts photos dropped onto the drop zone', async () => {
    const wrapper = factory()
    const file = photoFile('dropped.png')
    const dropZone = wrapper.find('button[aria-label="Загрузить фотографии"]')

    await dropZone.trigger('dragover')
    await dropZone.trigger('drop', {
      dataTransfer: { files: [file] },
    })

    expect(wrapper.find('img[src="blob:preview"]').exists()).toBe(true)
  })

  it('shows the photo requirements inside the empty drop zone', () => {
    const wrapper = factory()
    const dropZone = wrapper.find('button[aria-label="Загрузить фотографии"]')

    expect(dropZone.text()).toContain('JPEG, PNG или WebP до 10 МБ')
    expect(dropZone.text()).toContain('Не более 30 фотографий')
  })

  it('rejects a non-image file on the client', async () => {
    const wrapper = factory()

    await selectFiles(wrapper, [photoFile('notes.txt', 'text/plain')])

    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('JPEG, PNG и WebP'))
    expect(wrapper.find('img[src="blob:preview"]').exists()).toBe(false)
  })

  it('creates the product and uploads the selected photos', async () => {
    const wrapper = factory()
    const file = photoFile('photo.png')

    await selectFiles(wrapper, [file])
    await wrapper.find('#create-sku').setValue('SKU-001')
    await wrapper.find('#create-name').setValue('Товар')

    const createButton = wrapper.findAll('button').find(button => button.text() === 'Создать')
    await createButton!.trigger('click')
    await flushPromises()

    expect(createApi).toHaveBeenCalledOnce()
    expect(uploadPhotoApi).toHaveBeenCalledWith('product-1', file)
    expect(wrapper.emitted('created')).toEqual([[]])
    expect(wrapper.emitted('update:open')).toEqual([[false]])
  })

  it('keeps the dialog open and retries failed uploads without recreating the product', async () => {
    uploadPhotoApi
      .mockRejectedValueOnce(new Error('upload failed'))
      .mockResolvedValueOnce({ photos: [] })
    const wrapper = factory()

    await selectFiles(wrapper, [photoFile('photo.png')])
    await wrapper.find('#create-sku').setValue('SKU-001')
    await wrapper.find('#create-name').setValue('Товар')

    const createButton = wrapper.findAll('button').find(button => button.text() === 'Создать')
    await createButton!.trigger('click')
    await flushPromises()

    expect(createApi).toHaveBeenCalledOnce()
    expect(uploadPhotoApi).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Товар создан, но часть фотографий не загружена')
    expect(wrapper.emitted('update:open')).toBeUndefined()

    const retryButton = wrapper.findAll('button').find(button => button.text().includes('Повторить загрузку'))
    await retryButton!.trigger('click')
    await flushPromises()

    expect(createApi).toHaveBeenCalledOnce()
    expect(uploadPhotoApi).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('update:open')).toEqual([[false]])
  })
})
