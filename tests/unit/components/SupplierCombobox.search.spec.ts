import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { GetSuppliersParams, GetSuppliersResponse } from '@/services/api'

vi.mock('@/services/api', () => ({
  suppliersApi: {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

import { suppliersApi } from '@/services/api'
import SupplierCombobox from '@/components/products/SupplierCombobox.vue'

const getAll = suppliersApi.getAll as ReturnType<typeof vi.fn>

const romashka = {
  id: 'supplier-1',
  inn: '7743013902',
  name: 'ООО Ромашка',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
}

const response = (items: GetSuppliersResponse['items']): GetSuppliersResponse => ({
  items,
  totalCount: items.length,
  page: 1,
  pageSize: 20,
})

const lastCall = (): GetSuppliersParams | undefined =>
  getAll.mock.calls.at(-1)?.[0] as GetSuppliersParams | undefined

const searchTermOf = (params: GetSuppliersParams | undefined): string | undefined =>
  params?.search

let wrapper: VueWrapper | null = null

const factory = (): VueWrapper => {
  wrapper = mount(SupplierCombobox, {
    props: { modelValue: '' },
    attachTo: document.body,
  })
  return wrapper
}

const optionNodes = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))

/**
 * Выбор строки — это конец поиска, а не новый запрос.
 *
 * reka-ui сбрасывает свой searchTerm в текст выбранного элемента; если этот сброс уходит
 * в серверный поиск, после выбора возникает лишний запрос `search=<полное имя>`.
 */
describe('SupplierCombobox server search', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    getAll.mockResolvedValue(response([romashka]))

    // reka-ui позиционирует и прокручивает попап к активной строке, а jsdom этого не умеет.
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    })
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('searches the server by the typed term', async () => {
    const wrapper = factory()
    const input = wrapper.find('input')

    await input.trigger('focus')
    await flushPromises()
    expect(getAll).toHaveBeenCalledTimes(1)

    await input.setValue('ром')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(getAll).toHaveBeenCalledTimes(2)
    expect(searchTermOf(lastCall())).toBe('ром')
  })

  it('does not send the selected name as a search after picking a row', async () => {
    const wrapper = factory()
    const input = wrapper.find('input')

    await input.trigger('focus')
    await flushPromises()
    await input.setValue('ром')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    const option = optionNodes()[0]
    expect(option).toBeDefined()
    option.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
    option.click()
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['supplier-1'])

    const callsAfterSelection = getAll.mock.calls.length

    await vi.advanceTimersByTimeAsync(2000)
    await flushPromises()

    expect(getAll).toHaveBeenCalledTimes(callsAfterSelection)
    expect(getAll.mock.calls.map(call => searchTermOf(call[0] as GetSuppliersParams)))
      .not.toContain('ООО Ромашка')
  })
})
