import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', () => ({ catalogProductsApi: { create: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
import { catalogProductsApi } from '@/services/api'
import ProductCreateDialog from '@/components/products/ProductCreateDialog.vue'

const createApi = catalogProductsApi.create as ReturnType<typeof vi.fn>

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

describe('ProductCreateDialog: символика баркодов', () => {
  beforeEach(() => vi.clearAllMocks())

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
