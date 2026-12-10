import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual<typeof import('@/services/api')>()
  return {
    // Unit берём настоящий: подписи единиц измерения в компоненте ключуются его значениями
    Unit: actual.Unit,
    componentsApi: { getAll: vi.fn() },
  }
})

import { componentsApi } from '@/services/api'
import ComponentCombobox from '@/components/products/ComponentCombobox.vue'

const componentsGet = vi.mocked(componentsApi.getAll)

const COMPONENTS = [
  { id: 'c1', name: 'Ткань', unit: 'Piece', category: 'Material', activePrice: null, isActive: true, createdAt: '2024-01-01' },
  { id: 'c2', name: 'Нить', unit: 'Meter', category: 'Material', activePrice: null, isActive: true, createdAt: '2024-01-01' },
  { id: 'c3', name: 'Коробка', unit: 'Piece', category: 'Packaging', activePrice: null, isActive: true, createdAt: '2024-01-01' },
]

const response = (items: typeof COMPONENTS, totalCount = items.length) => ({
  items,
  totalCount,
  page: 1,
  pageSize: 20,
})

let host: HTMLDivElement
let mounted: ReturnType<typeof mount> | null = null

interface MountOptions {
  modelValue?: string
  selectedName?: string
  clearable?: boolean
  excludeIds?: string[]
}

const mountCombobox = (options: MountOptions = {}) => {
  host = document.createElement('div')
  document.body.appendChild(host)
  mounted = mount(ComponentCombobox, {
    props: {
      modelValue: options.modelValue ?? '',
      selectedName: options.selectedName ?? '',
      clearable: options.clearable ?? true,
      excludeIds: options.excludeIds ?? [],
    },
    global: {
      stubs: {
        RouterLink: { props: ['to'], template: '<a><slot /></a>' },
      },
    },
    attachTo: host,
  })
  return mounted
}

const searchInput = (wrapper: ReturnType<typeof mountCombobox>) =>
  wrapper.get('input[placeholder="Поиск компонента по названию"]')

/** `ComboboxPortal` телепортирует список в body, поэтому ищем его в документе, а не в обёртке. */
const listOptions = (): Element[] => Array.from(document.querySelectorAll('[role="option"]'))

const listText = (): string => document.body.textContent ?? ''

/** Список открывается по фокусу: `openOnFocus` включён в компоненте. */
const openList = async (wrapper: ReturnType<typeof mountCombobox>): Promise<void> => {
  await searchInput(wrapper).trigger('focus')
  await flushPromises()
}

/** `ListboxItem` реагирует только на `click`, поэтому выбор эмулируется им же. */
const clickOption = async (name: string): Promise<void> => {
  const option = listOptions().find(element => element.textContent?.includes(name))
  expect(option).toBeTruthy()
  option!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flushPromises()
}

describe('ComponentCombobox', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // reka-ui подсвечивает первый элемент и просит его в видимую область — в jsdom метода нет.
    Element.prototype.scrollIntoView = vi.fn()
    componentsGet.mockReset()
    componentsGet.mockResolvedValue(response(COMPONENTS))
  })

  afterEach(() => {
    // Размонтируем до снятия таймеров: иначе отложенный поиск прошлого теста успевает уйти
    // запросом в следующем файле, где тот же мок переиспользуется.
    mounted?.unmount()
    mounted = null
    vi.useRealTimers()
    vi.restoreAllMocks()
    host?.remove()
  })

  it('не грузит справочник, пока список не открыт', async () => {
    mountCombobox()
    await flushPromises()

    expect(componentsGet).not.toHaveBeenCalled()
  })

  it('запрашивает первую страницу активных компонентов по алфавиту', async () => {
    const wrapper = mountCombobox()
    await openList(wrapper)

    expect(componentsGet).toHaveBeenCalledTimes(1)
    expect(componentsGet).toHaveBeenCalledWith({
      isActive: true,
      search: undefined,
      page: 1,
      pageSize: 20,
      sortBy: 'name',
      sortDir: 'asc',
    })
  })

  it('отправляет один запрос после серии ввода', async () => {
    const wrapper = mountCombobox()
    await openList(wrapper)
    componentsGet.mockClear()

    await searchInput(wrapper).setValue('Тк')
    await searchInput(wrapper).setValue('Тка')
    await searchInput(wrapper).setValue('Ткань')

    expect(componentsGet).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    expect(componentsGet).toHaveBeenCalledTimes(1)
    expect(componentsGet).toHaveBeenCalledWith(expect.objectContaining({ search: 'Ткань', page: 1 }))
  })

  it('показывает результаты сервера даже когда локальный фильтр их бы скрыл', async () => {
    const wrapper = mountCombobox()
    await openList(wrapper)

    await searchInput(wrapper).setValue('подстрока, которой нет в выдаче')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()

    // Фильтр reka-ui отключён: иначе он спрятал бы компоненты, пришедшие с сервера по своему поиску.
    expect(listOptions()).toHaveLength(3)
  })

  it('исключает компоненты, занятые другими строками состава', async () => {
    const wrapper = mountCombobox({ excludeIds: ['c1'] })
    await openList(wrapper)

    const names: string[] = listOptions().map(element => element.textContent?.trim() ?? '')
    expect(names.some(name => name.startsWith('Ткань'))).toBe(false)
    expect(names.some(name => name.startsWith('Нить'))).toBe(true)
  })

  it('отдаёт наружу id и карточку выбранного компонента', async () => {
    const wrapper = mountCombobox()
    await openList(wrapper)

    await clickOption('Нить')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['c2'])
    expect(wrapper.emitted('select')?.at(-1)?.[0]).toMatchObject({ id: 'c2', name: 'Нить' })
  })

  it('показывает карточку выбранного компонента из названия строки', async () => {
    mountCombobox({ modelValue: 'c2', selectedName: 'Нить' })
    await flushPromises()

    expect(document.body.textContent).toContain('Нить')
    // Справочник для этого не нужен: название пришло из строки состава
    expect(componentsGet).not.toHaveBeenCalled()
  })

  it('показывает только название выбранного компонента, одной строкой', async () => {
    const wrapper = mountCombobox({ modelValue: 'c2', selectedName: 'Нить', clearable: false })
    await flushPromises()

    // Единица и категория остались только в выдаче списка: в поле они раздували строку таблицы
    expect(wrapper.text().trim()).toBe('Нить')
  })

  it('скрывает крестик, когда снимать выбор не нужно', async () => {
    const wrapper = mountCombobox({ modelValue: 'c2', selectedName: 'Нить', clearable: false })
    await flushPromises()

    expect(wrapper.find('[title="Очистить выбор"]').exists()).toBe(false)
  })

  it('показывает крестик, когда выбор можно снять', async () => {
    const wrapper = mountCombobox({ modelValue: 'c2', selectedName: 'Нить' })
    await flushPromises()

    expect(wrapper.find('[title="Очистить выбор"]').exists()).toBe(true)
  })

  it('очищает выбор, не отправляя повторный select', async () => {
    const wrapper = mountCombobox({ modelValue: 'c2', selectedName: 'Нить' })
    await flushPromises()

    await wrapper.get('[title="Очистить выбор"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('подсказывает про прокрутку, когда на сервере есть ещё страницы', async () => {
    componentsGet.mockResolvedValue(response(COMPONENTS, 60))
    const wrapper = mountCombobox()
    await openList(wrapper)

    expect(listText()).toContain('Прокрутите вниз для загрузки')
  })

  it('зовёт в справочник, когда активных компонентов нет вовсе', async () => {
    componentsGet.mockResolvedValue(response([], 0))
    const wrapper = mountCombobox()
    await openList(wrapper)

    expect(listText()).toContain('В справочнике нет активных компонентов')
  })
})
