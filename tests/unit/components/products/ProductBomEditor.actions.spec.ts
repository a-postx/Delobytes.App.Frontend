import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import type { DraftRegistry } from '@/composables/usePageDraft'
import { provideDraftRegistry } from '@/composables/usePageDraft'
import type {
  PreviewProductBomCostBaseline,
  PreviewProductBomCostDelta,
  ProductCostResponse,
} from '@/types/bom'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ canWrite: { value: true } }),
}))

vi.mock('@/composables/useTenantMoney', () => ({
  useTenantMoney: () => ({ formatMoney: (value: number) => `${value} ₽` }),
}))

const previewMock = vi.hoisted(() => ({
  baseline: { value: null as PreviewProductBomCostBaseline | null },
  preview: { value: null as ProductCostResponse | null },
  delta: { value: null as PreviewProductBomCostDelta | null },
  isPreviewLoading: { value: false },
  hasPreview: { value: false },
  reset: vi.fn(),
}))

vi.mock('@/composables/useBomCostPreview', () => ({
  useBomCostPreview: () => previewMock,
}))

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual<typeof import('@/services/api')>()
  return {
    // Unit берём настоящий: подписи единиц измерения в компоненте ключуются его значениями
    Unit: actual.Unit,
    bomApi: { getByProduct: vi.fn(), upsert: vi.fn(), getHistory: vi.fn() },
    componentsApi: { getAll: vi.fn() },
    productCostApi: { getCost: vi.fn(), previewCost: vi.fn(), getDirectCostVersions: vi.fn(), setBasis: vi.fn() },
  }
})

import { bomApi, componentsApi, productCostApi } from '@/services/api'
import { toast } from 'vue-sonner'
import ProductBomEditor from '@/components/products/ProductBomEditor.vue'

const bomGet = vi.mocked(bomApi.getByProduct)
const bomHistoryGet = vi.mocked(bomApi.getHistory)
const componentsGet = vi.mocked(componentsApi.getAll)
const costGet = vi.mocked(productCostApi.getCost)
const versionsGet = vi.mocked(productCostApi.getDirectCostVersions)
const setBasis = vi.mocked(productCostApi.setBasis)
const toastFn = vi.mocked(toast)

/**
 * Строки состава приходят вместе с карточкой компонента (имя, единица, категория) — редактору
 * этого достаточно, чтобы показать строку без загрузки всего справочника компонентов.
 */
const SERVER_LINES = [
  {
    id: 'l1',
    productId: 'p1',
    componentId: 'c1',
    quantity: 2,
    validFrom: '2024-01-01',
    validTo: null,
    createdAt: '2024-01-01',
    component: { id: 'c1', name: 'Ткань', unit: 'Piece', category: 'Material' },
  },
  {
    id: 'l2',
    productId: 'p1',
    componentId: 'c2',
    quantity: 5,
    validFrom: '2024-01-01',
    validTo: null,
    createdAt: '2024-01-01',
    component: { id: 'c2', name: 'Нить', unit: 'Meter', category: 'Material' },
  },
  {
    id: 'l3',
    productId: 'p1',
    componentId: 'c3',
    quantity: 1,
    validFrom: '2024-01-01',
    validTo: null,
    createdAt: '2024-01-01',
    component: { id: 'c3', name: 'Коробка', unit: 'Piece', category: 'Packaging' },
  },
]

const COMPONENTS = [
  { id: 'c1', name: 'Ткань', unit: 'Piece', category: 'Material', activePrice: null, isActive: true, createdAt: '2024-01-01' },
  { id: 'c2', name: 'Нить', unit: 'Meter', category: 'Material', activePrice: null, isActive: true, createdAt: '2024-01-01' },
  { id: 'c3', name: 'Коробка', unit: 'Piece', category: 'Packaging', activePrice: null, isActive: true, createdAt: '2024-01-01' },
]

const COST = {
  productId: 'p1',
  asOfDate: '2024-06-01',
  materialCost: 120,
  logisticsCost: 30,
  packagingCost: 10,
  laborCost: 400,
  totalCost: 560,
  isComplete: true,
  lines: [],
  warnings: [],
}

const tableRows = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('tbody tr')

const quantities = (wrapper: ReturnType<typeof mount>): string[] =>
  wrapper.findAll('tbody tr input[type="number"]').map(input => (input.element as HTMLInputElement).value)

const buttonsWithText = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll('button').filter(button => button.text().includes(text))

async function mountEditor(): Promise<{ wrapper: ReturnType<typeof mount>; draft: DraftRegistry }> {
  const holder: { registry: DraftRegistry | null } = { registry: null }

  const Host = defineComponent({
    setup() {
      holder.registry = provideDraftRegistry()
      return () => h(ProductBomEditor, { productId: 'p1' })
    },
  })

  const wrapper = mount(Host, {
    global: {
      stubs: {
        RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
      },
    },
  })
  await flushPromises()

  if (!holder.registry) {
    throw new Error('Реестр черновиков не создан')
  }

  return { wrapper, draft: holder.registry }
}

describe('ProductBomEditor — регистрация в реестре черновиков', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS })
    costGet.mockResolvedValue(COST)
  })

  it('регистрирует секцию и становится изменённым после правки', async () => {
    const { wrapper, draft } = await mountEditor()

    // Две точки сохранения: состав и источник себестоимости записываются разными запросами
    expect(draft.sections.value.map(section => section.id)).toEqual(['product-bom', 'product-cost-basis'])
    expect(draft.isDirty.value).toBe(false)
    // Своей кнопки сохранения у состава нет: точка сохранения одна — панель страницы
    expect(buttonsWithText(wrapper, 'Сохранить состав')).toHaveLength(0)

    await tableRows(wrapper)[0].find('input[type="number"]').setValue('7')

    expect(draft.isDirty.value).toBe(true)
    expect(draft.dirtySections.value[0].label).toBe('Состав и себестоимость')
  })

  it('не грузит весь справочник компонентов: имена приходят вместе со строками состава', async () => {
    // Пустая выдача справочника: если бы имена приходили из него, таблица осталась бы без названий
    componentsGet.mockResolvedValue({ items: [] })

    const { wrapper } = await mountEditor()

    expect(wrapper.text()).toContain('Ткань')
    expect(wrapper.text()).toContain('Нить')
    expect(wrapper.text()).toContain('Коробка')
  })

  it('discardAll возвращает строки к сохранённому составу', async () => {
    const { wrapper, draft } = await mountEditor()

    await tableRows(wrapper)[0].find('input[type="number"]').setValue('7')
    expect(quantities(wrapper)[0]).toBe('7')

    draft.discardAll()
    await flushPromises()

    expect(quantities(wrapper)).toEqual(['2', '5', '1'])
    expect(draft.isDirty.value).toBe(false)
    expect(bomGet).toHaveBeenCalledTimes(1)
  })

  it('не отправляет PUT при отмене правок', async () => {
    const { wrapper, draft } = await mountEditor()

    await tableRows(wrapper)[0].find('input[type="number"]').setValue('7')
    draft.discardAll()
    await flushPromises()

    expect(bomApi.upsert).not.toHaveBeenCalled()
  })
})

describe('ProductBomEditor — отмена удаления строки', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS })
    costGet.mockResolvedValue(COST)
  })

  const removeSecondRow = async (wrapper: ReturnType<typeof mount>) => {
    await wrapper.findAll('button[aria-label="Удалить строку"]')[1].trigger('click')
    await flushPromises()
  }

  it('показывает toast с названием компонента и действием отмены', async () => {
    const { wrapper } = await mountEditor()
    await removeSecondRow(wrapper)

    expect(tableRows(wrapper)).toHaveLength(2)
    expect(toastFn).toHaveBeenCalledTimes(1)

    const [message, options] = toastFn.mock.calls[0] as unknown as [string, { duration: number; action: { label: string } }]
    expect(message).toBe('Компонент «Нить» удалён из состава')
    expect(options.action.label).toBe('Отменить')
    expect(options.duration).toBeGreaterThan(0)
  })

  it('отмена возвращает строку на прежнее место с прежним количеством', async () => {
    const { wrapper, draft } = await mountEditor()
    await removeSecondRow(wrapper)

    const [, options] = toastFn.mock.calls[0] as unknown as [string, { action: { onClick: () => void } }]
    options.action.onClick()
    await flushPromises()

    expect(tableRows(wrapper)).toHaveLength(3)
    expect(quantities(wrapper)).toEqual(['2', '5', '1'])
    // Удаление было единственной правкой, поэтому отмена возвращает черновик в исходное
    // состояние: состав снова совпадает с сохранённым и сохранять нечего
    expect(draft.isDirty.value).toBe(false)
    expect(bomApi.upsert).not.toHaveBeenCalled()
  })

  it('после отмены удаления прочие правки по-прежнему требуют сохранения', async () => {
    const { wrapper, draft } = await mountEditor()

    // Правка количества до удаления: отмена возвращает строку, но состав всё ещё
    // отличается от сохранённого
    await tableRows(wrapper)[0].find('input[type="number"]').setValue('7')
    await removeSecondRow(wrapper)

    const [, options] = toastFn.mock.calls[0] as unknown as [string, { action: { onClick: () => void } }]
    options.action.onClick()
    await flushPromises()

    expect(quantities(wrapper)).toEqual(['7', '5', '1'])
    expect(draft.isDirty.value).toBe(true)
    expect(bomApi.upsert).not.toHaveBeenCalled()
  })

  it('повторная отмена не дублирует восстановленную строку', async () => {
    const { wrapper } = await mountEditor()
    await removeSecondRow(wrapper)

    const [, options] = toastFn.mock.calls[0] as unknown as [string, { action: { onClick: () => void } }]
    options.action.onClick()
    await flushPromises()
    options.action.onClick()
    await flushPromises()

    expect(tableRows(wrapper)).toHaveLength(3)
    expect(quantities(wrapper)).toEqual(['2', '5', '1'])
  })
})

/**
 * Источник себестоимости приходит вместе с расчётом, поэтому до ответа нельзя показывать
 * ни один вариант: иначе на экране успевает мелькнуть «По составу» и переключается.
 */
describe('ProductBomEditor — источник до загрузки расчёта', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS })
    versionsGet.mockResolvedValue({ items: [] })
  })

  it('не запрашивает историю единой цифры, пока действует состав', async () => {
    costGet.mockResolvedValue({ ...COST, basis: 'Components', directCost: 0 })
    versionsGet.mockClear()

    await mountEditor()

    // История нужна только карточке цифры: в режиме состава её негде показать
    expect(versionsGet).not.toHaveBeenCalled()
  })

  it('запрашивает историю единой цифры, когда действует цифра', async () => {
    costGet.mockResolvedValue({ ...COST, basis: 'DirectCost', directCost: 560 })
    versionsGet.mockClear()

    await mountEditor()

    expect(versionsGet).toHaveBeenCalledTimes(1)
  })

  const basisButtons = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[role="group"] button')

  const pressedBasis = (wrapper: ReturnType<typeof mount>): string | undefined =>
    basisButtons(wrapper)
      .find(button => button.attributes('aria-pressed') === 'true')
      ?.text()

  it('не показывает варианты, пока расчёт не ответил', async () => {
    let finish: (value: unknown) => void = () => {}
    costGet.mockReturnValue(new Promise((resolve) => {
      finish = resolve
    }))

    const { wrapper } = await mountEditor()

    expect(basisButtons(wrapper)).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Себестоимость считается')

    finish({
      ...COST,
      basis: 'Components',
      directCost: 0,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 0,
    })
    await flushPromises()

    expect(pressedBasis(wrapper)).toContain('Одной цифрой')
  })

  it('открывает сохранённый расчёт по составу без переключения', async () => {
    costGet.mockResolvedValue({ ...COST, basis: 'Components', directCost: 0 })

    const { wrapper } = await mountEditor()

    expect(pressedBasis(wrapper)).toContain('По составу')
  })
})

/**
 * Крестик в поле выбора снимает выбор, но строку не удаляет. У сохранённой строки он дублировал бы
 * кнопку удаления строки, поэтому показывается только у строки, добавленной в этом визите.
 */
describe('ProductBomEditor — крестик в поле выбора компонента', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Один сохранённый компонент: остальные остаются свободными для новой строки
    bomGet.mockResolvedValue({ items: [SERVER_LINES[0]] })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    costGet.mockResolvedValue(COST)
    versionsGet.mockResolvedValue({ items: [] })
    // reka-ui подсвечивает первый элемент списка и просит его в видимую область — в jsdom метода нет
    Element.prototype.scrollIntoView = vi.fn()
  })

  const clearButtons = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[title="Очистить выбор"]')

  const pickComponent = async (wrapper: ReturnType<typeof mount>, name: string): Promise<void> => {
    const input = tableRows(wrapper)[1].get('input[placeholder="Поиск компонента по названию"]')
    await input.trigger('focus')
    await flushPromises()

    const option = Array.from(document.querySelectorAll('[role="option"]'))
      .find(element => element.textContent?.includes(name))
    expect(option).toBeTruthy()
    option!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
  }

  it('не показывает крестик у сохранённой строки состава', async () => {
    const { wrapper } = await mountEditor()

    expect(tableRows(wrapper)).toHaveLength(1)
    expect(clearButtons(wrapper)).toHaveLength(0)
  })

  it('показывает крестик у строки, добавленной в этом визите, и снимает им выбор', async () => {
    const { wrapper } = await mountEditor()

    await buttonsWithText(wrapper, 'Добавить компонент')[0].trigger('click')
    await flushPromises()
    await pickComponent(wrapper, 'Нить')

    expect(clearButtons(wrapper)).toHaveLength(1)

    await clearButtons(wrapper)[0].trigger('click')
    await flushPromises()

    // Строка остаётся на месте: крестик снимает выбор, а не удаляет строку
    expect(tableRows(wrapper)).toHaveLength(2)
    expect(clearButtons(wrapper)).toHaveLength(0)
    expect(
      tableRows(wrapper)[1].find('input[placeholder="Поиск компонента по названию"]').exists(),
    ).toBe(true)
  })
})

/**
 * Переход с единой цифры на расчёт по составу. Пока переключение не сохранено, на сервере действует
 * цифра: сохранённый расчёт описывает её, а не состав, и записать состав отдельным запросом нельзя.
 */
describe('ProductBomEditor — переход с единой цифры на состав', () => {
  const DIRECT_COST = {
    ...COST,
    basis: 'DirectCost',
    directCost: 900,
    materialCost: 0,
    logisticsCost: 0,
    packagingCost: 0,
    laborCost: 0,
    totalCost: 900,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    versionsGet.mockResolvedValue({ items: [] })
    bomHistoryGet.mockResolvedValue({ items: SERVER_LINES })
    costGet.mockResolvedValue(DIRECT_COST)
  })

  const basisButtons = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[role="group"] button')

  const switchToComposition = async (wrapper: ReturnType<typeof mount>): Promise<void> => {
    const button = basisButtons(wrapper).find(candidate => candidate.text().includes('По составу'))
    expect(button).toBeTruthy()
    await button!.trigger('click')
    await flushPromises()
  }

  it('показывает карточки с нулями, а не цифры другого режима и не скелетоны', async () => {
    const { wrapper } = await mountEditor()

    await switchToComposition(wrapper)

    // Ни итог действующей цифры, ни зелёная готовность не относятся к составу
    expect(wrapper.text()).not.toContain('900')
    expect(wrapper.text()).not.toContain('Все данные для расчёта есть')
    // Карточки на месте и пусты: это состояние не «загрузка», скелетоны здесь неуместны
    expect(wrapper.text()).toContain('Итого')
    expect(wrapper.findAll('.animate-pulse')).toHaveLength(0)
  })

  it('не комментирует отсутствие расчёта, пока строка состава не заполнена', async () => {
    const { wrapper } = await mountEditor()

    await switchToComposition(wrapper)
    await buttonsWithText(wrapper, 'Добавить компонент')[0].trigger('click')
    await flushPromises()

    // Предпросмотр в этом состоянии не отправляется, но и подсказок под плитками быть не должно
    expect(wrapper.text()).not.toContain('Расчёт недоступен')
    expect(wrapper.text()).toContain('Итого')
  })

  it('сохраняет набранный состав переключением источника, не отправляя PUT /bom', async () => {
    setBasis.mockResolvedValue({ productId: 'p1', basis: 'Components', directCostId: null, validFrom: '2026-12-10' })
    const { wrapper, draft } = await mountEditor()

    await switchToComposition(wrapper)
    await tableRows(wrapper)[0].find('input[type="number"]').setValue('4')
    await flushPromises()

    const saved: boolean = await draft.saveAll()
    await flushPromises()

    expect(saved).toBe(true)
    // Состав вступает в силу вместе с переключением: отдельный PUT /bom сервер отвергнет
    expect(bomApi.upsert).not.toHaveBeenCalled()
    expect(setBasis).toHaveBeenCalledWith('p1', {
      basis: 'Components',
      lines: [
        { componentId: 'c1', quantity: 4 },
        { componentId: 'c2', quantity: 5 },
        { componentId: 'c3', quantity: 1 },
      ],
    })
    // Линии берутся из редактора, а не из истории: иначе набранное пропало бы после перезагрузки
    expect(bomHistoryGet).not.toHaveBeenCalled()
  })

  it('не переключает источник, если состав заполнен не полностью', async () => {
    setBasis.mockResolvedValue({ productId: 'p1', basis: 'Components', directCostId: null, validFrom: '2026-12-10' })
    const { wrapper, draft } = await mountEditor()

    await switchToComposition(wrapper)
    await buttonsWithText(wrapper, 'Добавить компонент')[0].trigger('click')
    await flushPromises()

    await draft.saveAll()
    await flushPromises()

    expect(setBasis).not.toHaveBeenCalled()
    expect(vi.mocked(toast).error).toHaveBeenCalled()
  })
})

describe('ProductBomEditor — единая таблица состава и расчёта', () => {
  const COST_WITH_LINES = {
    ...COST,
    basis: 'Components',
    directCost: 0,
    productWorkRateId: 'pw-1',
    workRateId: 'wr-1',
    workRateVersionId: 'wrv-1',
    lines: [
      { componentId: 'c1', componentName: 'Ткань', category: 'Material', quantity: 2, pricePerUnit: 50, lineTotal: 100 },
      { componentId: 'c2', componentName: 'Нить', category: 'Material', quantity: 5, pricePerUnit: 4, lineTotal: 20 },
      { componentId: 'c3', componentName: 'Коробка', category: 'Packaging', quantity: 1, pricePerUnit: 10, lineTotal: 10 },
    ],
  }

  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    costGet.mockResolvedValue(COST_WITH_LINES)
    versionsGet.mockResolvedValue({ items: [] })
  })

  it('показывает цену и сумму в тех же строках, что и редактируемый состав', async () => {
    const { wrapper } = await mountEditor()
    const rows = tableRows(wrapper)

    expect(rows).toHaveLength(3)
    expect(wrapper.findAll('table')).toHaveLength(1)
    expect(wrapper.find('thead').classes()).toContain('sticky')
    expect(wrapper.find('thead').classes()).toContain('bg-card')
    expect(wrapper.text()).toContain('Цена')
    expect(wrapper.text()).toContain('Сумма')
    expect(rows[0].text()).toContain('50 ₽')
    expect(rows[0].text()).toContain('100 ₽')
    expect(rows[1].text()).toContain('4 ₽')
    expect(rows[1].text()).toContain('20 ₽')
  })

  it('показывает подытоги по статьям, работу и итог в подвале таблицы', async () => {
    const { wrapper } = await mountEditor()
    const footer = wrapper.get('tfoot')

    expect(footer.text()).toContain('Материалы')
    expect(footer.text()).toContain('Логистика')
    expect(footer.text()).toContain('Упаковка')
    expect(footer.text()).toContain('Работа')
    expect(footer.text()).not.toContain('из нормы выработки')
    expect(footer.find('button[aria-label="Как считается работа в себестоимости"]').exists()).toBe(true)
    const workLink = footer.find('a[aria-label="Открыть нормы выработки"]')
    expect(workLink.exists()).toBe(true)
    expect(workLink.text().trim()).toBe('')
    expect(JSON.parse(workLink.attributes('data-to') ?? '{}')).toEqual({
      name: 'product-work-rates',
      query: { productId: 'p1', status: 'all', versionId: 'pw-1' },
    })
    expect(footer.text()).toContain('Итого за единицу')
    expect(footer.text()).toContain('120 ₽')
    expect(footer.text()).toContain('560 ₽')
  })

  it('без версии нормы в расчёте ведёт на фильтр товара без versionId', async () => {
    costGet.mockResolvedValue({ ...COST_WITH_LINES, productWorkRateId: null })

    const { wrapper } = await mountEditor()
    const workLink = wrapper.get('tfoot').find('a[aria-label="Открыть нормы выработки"]')

    expect(JSON.parse(workLink.attributes('data-to') ?? '{}')).toEqual({
      name: 'product-work-rates',
      query: { productId: 'p1', status: 'all' },
    })
  })

  it('показывает прочерк в строке, для которой расчёт ещё не содержит цены', async () => {
    costGet.mockResolvedValue({ ...COST_WITH_LINES, lines: COST_WITH_LINES.lines.slice(0, 1) })

    const { wrapper } = await mountEditor()
    const rows = tableRows(wrapper)

    expect(rows[0].text()).toContain('50 ₽')
    expect(rows[1].text()).not.toContain('₽')
    expect(rows[1].text()).toContain('—')
  })
})

describe('ProductBomEditor — компактный черновик в подвале', () => {
  const SAVED_BASELINE: PreviewProductBomCostBaseline = {
    materialCost: 120,
    logisticsCost: 30,
    packagingCost: 10,
    laborCost: 400,
    totalCost: 560,
    isComplete: true,
  }

  const PREVIEW_COST: ProductCostResponse = {
    ...COST,
    basis: 'Components',
    directCost: 0,
    lines: [
      { componentId: 'c1', componentName: 'Ткань', category: 'Material', quantity: 2, pricePerUnit: 50, lineTotal: 100 },
      { componentId: 'c2', componentName: 'Нить', category: 'Material', quantity: 5, pricePerUnit: 4, lineTotal: 20 },
      { componentId: 'c3', componentName: 'Коробка', category: 'Packaging', quantity: 1, pricePerUnit: 10, lineTotal: 10 },
    ],
  }

  const DRAFT_COST: ProductCostResponse = {
    ...PREVIEW_COST,
    materialCost: 170,
    totalCost: 610,
    lines: [
      { componentId: 'c1', componentName: 'Ткань', category: 'Material', quantity: 3, pricePerUnit: 50, lineTotal: 150 },
      { componentId: 'c2', componentName: 'Нить', category: 'Material', quantity: 5, pricePerUnit: 4, lineTotal: 20 },
      { componentId: 'c3', componentName: 'Коробка', category: 'Packaging', quantity: 1, pricePerUnit: 10, lineTotal: 10 },
    ],
  }

  const resetPreview = (): void => {
    previewMock.baseline.value = null
    previewMock.preview.value = null
    previewMock.delta.value = null
    previewMock.isPreviewLoading.value = false
    previewMock.hasPreview.value = false
    previewMock.reset.mockReset()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    resetPreview()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    costGet.mockResolvedValue(PREVIEW_COST)
    versionsGet.mockResolvedValue({ items: [] })
  })

  afterEach(() => {
    resetPreview()
  })

  it('показывает изменившуюся статью одной строкой: новое значение и дельту', async () => {
    previewMock.preview.value = DRAFT_COST
    previewMock.baseline.value = SAVED_BASELINE
    previewMock.delta.value = {
      materialDelta: 50,
      logisticsDelta: 0,
      packagingDelta: 0,
      laborDelta: 0,
      totalDelta: 50,
    }
    previewMock.hasPreview.value = true

    const { wrapper } = await mountEditor()
    await tableRows(wrapper)[0].find('input[type="number"]').setValue('3')
    await flushPromises()

    const footer = wrapper.get('tfoot')
    const materialRow = footer.findAll('tr')[0]
    const logisticsRow = footer.findAll('tr')[1]
    const totalRow = footer.findAll('tr')[4]

    expect(materialRow.text()).toContain('170 ₽')
    expect(materialRow.text()).toContain('+50 ₽')
    expect(materialRow.findAll('td')[1].text()).toBe('+50 ₽')
    expect(materialRow.findAll('td')[2].text()).toBe('170 ₽')
    expect(materialRow.find('[title="Было 120 ₽"]').exists()).toBe(true)
    expect(materialRow.text()).not.toContain('→')
    expect(totalRow.text()).toContain('610 ₽')
    expect(totalRow.text()).toContain('+50 ₽')
    expect(totalRow.findAll('td')[1].text()).toBe('+50 ₽')
    expect(totalRow.findAll('td')[2].text()).toBe('610 ₽')
    expect(totalRow.find('[title="Было 560 ₽"]').exists()).toBe(true)
    expect(logisticsRow.find('[title^="Было"]').exists()).toBe(false)
    expect(logisticsRow.text()).not.toContain('→')
  })

  it('не показывает аннотаций, когда черновик не изменил расчёт', async () => {
    previewMock.preview.value = PREVIEW_COST
    previewMock.baseline.value = SAVED_BASELINE
    previewMock.delta.value = {
      materialDelta: 0,
      logisticsDelta: 0,
      packagingDelta: 0,
      laborDelta: 0,
      totalDelta: 0,
    }
    previewMock.hasPreview.value = true

    const { wrapper } = await mountEditor()
    await buttonsWithText(wrapper, 'Добавить компонент')[0].trigger('click')
    await flushPromises()

    const footer = wrapper.get('tfoot')
    expect(footer.find('[title^="Было"]').exists()).toBe(false)
    expect(footer.text()).not.toContain('→')
    expect((footer.text().match(/560 ₽/g) ?? [])).toHaveLength(1)
    expect((footer.text().match(/120 ₽/g) ?? [])).toHaveLength(1)
  })

  it('показывает пересчёт спиннером в строке итога, не добавляя строк и текста', async () => {
    previewMock.isPreviewLoading.value = true

    const { wrapper } = await mountEditor()
    await tableRows(wrapper)[0].find('input[type="number"]').setValue('3')
    await flushPromises()

    const footer = wrapper.get('tfoot')
    expect(footer.text()).toContain('560 ₽')
    expect(footer.text()).not.toContain('→')
    expect(footer.text()).not.toContain('Пересчёт')
    expect(footer.findAll('tr')[4].find('[role="status"][aria-label="Пересчёт себестоимости"]').exists()).toBe(true)
  })
})

/**
 * Состояние полноты расчёта передаётся двумя способами: галочкой у заголовка и подсказкой под
 * карточками. Второй нужен только когда есть что исправлять — при полном расчёте он дублирует галочку.
 */
describe('ProductBomEditor — подсказка о полноте расчёта', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    versionsGet.mockResolvedValue({ items: [] })
  })

  it('не повторяет текстом то, что уже сказано галочкой', async () => {
    costGet.mockResolvedValue(COST)

    const { wrapper } = await mountEditor()

    expect(wrapper.find('[aria-label="Себестоимость заполнена"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Все данные для расчёта есть')
    expect(wrapper.text()).not.toContain('Норма выработки и ставка')
  })

  it('показывает, что именно закрыть, когда расчёт неполный', async () => {
    costGet.mockResolvedValue({
      ...COST,
      isComplete: false,
      warnings: [{ type: 'MissingWorkRate', message: 'Норма выработки не задана на дату' }],
    })

    const { wrapper } = await mountEditor()

    expect(wrapper.find('[aria-label="Себестоимость не заполнена"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Норма выработки и ставка')
    expect(wrapper.text()).toContain('не заданы')
  })

  it('не показывает проверку цен, когда состав не задан', async () => {
    costGet.mockResolvedValue({
      ...COST,
      isComplete: false,
      warnings: [{ type: 'MissingBom', message: 'Состав товара не определён.' }],
    })

    const { wrapper } = await mountEditor()

    expect(wrapper.text()).toContain('Состав товара')
    expect(wrapper.text()).toContain('не задан')
    expect(wrapper.text()).not.toContain('Цены компонентов на дату')
  })
})

describe('ProductBomEditor — смена даты расчёта', () => {
  const createCostDeferred = () => {
    let resolve!: (value: typeof COST) => void
    let reject!: (reason?: unknown) => void
    const promise: Promise<typeof COST> = new Promise<typeof COST>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    bomHistoryGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    versionsGet.mockResolvedValue({ items: [] })
  })

  it('отменяет предыдущий запрос и игнорирует устаревший ответ при быстрой смене даты', async () => {
    costGet.mockResolvedValueOnce(COST)
    const { wrapper } = await mountEditor()
    const first = createCostDeferred()
    const second = createCostDeferred()
    costGet
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    const dateInput = wrapper.get('#cost-as-of')
    await dateInput.setValue('2024-07-01')
    const firstSignal = costGet.mock.calls[1][2] as AbortSignal

    await dateInput.setValue('2024-08-01')
    const secondSignal = costGet.mock.calls[2][2] as AbortSignal

    expect(firstSignal.aborted).toBe(true)
    expect(secondSignal.aborted).toBe(false)

    second.resolve({ ...COST, totalCost: 300 })
    await flushPromises()

    first.resolve({ ...COST, totalCost: 200 })
    await flushPromises()

    expect(wrapper.text()).toContain('300 ₽')
    expect(wrapper.text()).not.toContain('200 ₽')
  })

  it('не показывает ошибку устаревшего запроса и не сбрасывает актуальный расчёт', async () => {
    costGet.mockResolvedValueOnce(COST)
    const { wrapper } = await mountEditor()
    const stale = createCostDeferred()
    const latest = createCostDeferred()
    costGet
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(latest.promise)

    const dateInput = wrapper.get('#cost-as-of')
    await dateInput.setValue('2024-07-01')
    await dateInput.setValue('2024-08-01')

    latest.resolve({ ...COST, totalCost: 300 })
    await flushPromises()
    stale.reject(new Error('network'))
    await flushPromises()

    expect(vi.mocked(toast).error).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('300 ₽')
  })

  it('отменяет запрос расчёта при размонтировании', async () => {
    costGet.mockResolvedValueOnce(COST)
    const { wrapper } = await mountEditor()
    const pending = createCostDeferred()
    costGet.mockReturnValueOnce(pending.promise)

    await wrapper.get('#cost-as-of').setValue('2024-07-01')
    const signal = costGet.mock.calls[1][2] as AbortSignal

    wrapper.unmount()

    expect(signal.aborted).toBe(true)
  })
})

describe('ProductBomEditor — просмотр истории', () => {
  const COMPONENT_COST = {
    ...COST,
    basis: 'Components',
    directCost: 0,
  }

  const basisButtons = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[role="group"] button')

  const pressedBasis = (wrapper: ReturnType<typeof mount>): string | undefined =>
    basisButtons(wrapper)
      .find(button => button.attributes('aria-pressed') === 'true')
      ?.text()

  beforeEach(() => {
    vi.clearAllMocks()
    bomGet.mockResolvedValue({ items: SERVER_LINES })
    bomHistoryGet.mockResolvedValue({ items: SERVER_LINES })
    componentsGet.mockResolvedValue({ items: COMPONENTS, totalCount: COMPONENTS.length })
    versionsGet.mockResolvedValue({ items: [] })
    costGet.mockResolvedValue(COMPONENT_COST)
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('не показывает кнопку ручного обновления расчёта', async () => {
    const { wrapper } = await mountEditor()

    expect(wrapper.find('[aria-label="Обновить"]').exists()).toBe(false)
  })

  it('на прошлой дате блокирует правки состава и переключение источника', async () => {
    const { wrapper, draft } = await mountEditor()
    const dateInput = wrapper.get('#cost-as-of')
    const today: string = (dateInput.element as HTMLInputElement).value

    await dateInput.setValue('2024-07-01')
    await flushPromises()

    expect(costGet).toHaveBeenLastCalledWith('p1', '2024-07-01', expect.any(AbortSignal))
    expect(bomHistoryGet).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Данные на 01.07.2024 - доступны только для чтения.')
    expect(basisButtons(wrapper).every(button => button.attributes('disabled') !== undefined)).toBe(true)
    expect(wrapper.findAll('tbody tr input[type="number"]')).toHaveLength(0)
    expect(buttonsWithText(wrapper, 'Добавить компонент')).toHaveLength(0)
    expect(wrapper.findAll('button[aria-label="Удалить строку"]')).toHaveLength(0)
    expect(tableRows(wrapper)).toHaveLength(3)

    await buttonsWithText(wrapper, 'Вернуться к сегодняшней дате')[0].trigger('click')
    await flushPromises()

    expect((wrapper.get('#cost-as-of').element as HTMLInputElement).value).toBe(today)
    expect(wrapper.text()).not.toContain('Данные на 01.07.2024')
    expect(draft.isDirty.value).toBe(false)
  })

  it('показывает состав, действовавший на дату, а не текущий состав редактора', async () => {
    const oldLine = {
      id: 'old-1',
      productId: 'p1',
      componentId: 'c-old',
      quantity: 4,
      validFrom: '2024-01-01',
      validTo: '2024-05-01',
      createdAt: '2024-01-01',
      component: { id: 'c-old', name: 'Старый бинт', unit: 'Piece', category: 'Material' },
    }
    const currentHistoryLines = SERVER_LINES.map(line => ({
      ...line,
      validFrom: '2024-05-01',
    }))
    bomHistoryGet.mockResolvedValue({ items: [oldLine, ...currentHistoryLines] })
    costGet.mockResolvedValue({
      ...COMPONENT_COST,
      totalCost: 16,
      materialCost: 16,
      lines: [
        {
          componentId: 'c-old',
          componentName: 'Старый бинт',
          category: 'Material',
          quantity: 4,
          pricePerUnit: 4,
          lineTotal: 16,
        },
      ],
    })

    const { wrapper } = await mountEditor()
    await wrapper.get('#cost-as-of').setValue('2024-04-15')
    await flushPromises()

    expect(tableRows(wrapper)).toHaveLength(1)
    expect(wrapper.text()).toContain('Старый бинт')
    expect(wrapper.text()).not.toContain('Ткань')
  })

  it('пишет, что на дату состав не действовал, вместо пустой редактируемой таблицы', async () => {
    bomHistoryGet.mockResolvedValue({
      items: SERVER_LINES.map(line => ({ ...line, validFrom: '2024-06-01' })),
    })
    costGet.mockResolvedValue({
      ...COMPONENT_COST,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 400,
      totalCost: 400,
      isComplete: false,
      lines: [],
      warnings: [{ type: 'MissingBom', message: 'Состав товара не определён на дату.' }],
    })

    const { wrapper } = await mountEditor()
    await wrapper.get('#cost-as-of').setValue('2024-05-01')
    await flushPromises()

    expect(wrapper.text()).toContain('На 01.05.2024 состав товара не действовал')
    expect(wrapper.text()).toContain('на дату не действовал')
    expect(wrapper.find('table').exists()).toBe(false)
    expect(wrapper.findAll('tbody tr input[type="number"]')).toHaveLength(0)
  })

  it('на прошлой дате с нулевым итогом оставляет расчёт по составу, а не одну цифру', async () => {
    bomHistoryGet.mockResolvedValue({ items: [] })
    costGet.mockResolvedValue({
      ...COMPONENT_COST,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 0,
      isComplete: false,
      lines: [],
      warnings: [
        { type: 'MissingBom', message: 'Состав товара не определён на дату.' },
        { type: 'MissingWorkRate', message: 'Норма выработки не задана на дату.' },
      ],
    })

    const { wrapper } = await mountEditor()
    await wrapper.get('#cost-as-of').setValue('2024-05-01')
    await flushPromises()

    expect(pressedBasis(wrapper)).toContain('По составу')
    expect(wrapper.find('#direct-cost-amount').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Полная себестоимость одной единицы')
  })

  it('до первой записи истории следует первому режиму: цифра -> состав -> пустая дата показывает цифру', async () => {
    const directVersion = {
      id: 'v1',
      amountPerUnit: 900,
      validFrom: '2024-05-01',
      validTo: '2024-06-01',
      createdAt: '2024-05-01T00:00:00Z',
    }
    const compositionLine = {
      id: 'l1',
      productId: 'p1',
      componentId: 'c1',
      quantity: 2,
      validFrom: '2024-06-01',
      validTo: null,
      createdAt: '2024-06-01',
      component: { id: 'c1', name: 'Ткань', unit: 'Piece', category: 'Material' },
    }
    const directResponse = {
      ...COST,
      basis: 'DirectCost',
      directCost: 900,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 900,
      lines: [],
      warnings: [],
    }
    const componentsResponse = {
      ...COMPONENT_COST,
      materialCost: 100,
      totalCost: 560,
      isComplete: true,
      lines: [
        {
          componentId: 'c1',
          componentName: 'Ткань',
          category: 'Material',
          quantity: 2,
          pricePerUnit: 50,
          lineTotal: 100,
        },
      ],
      warnings: [],
    }
    const emptyResponse = {
      ...COMPONENT_COST,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 400,
      totalCost: 400,
      isComplete: false,
      lines: [],
      warnings: [
        { type: 'MissingBom', message: 'Состав товара не определён на дату.' },
        { type: 'MissingWorkRate', message: 'Норма выработки не задана на дату.' },
      ],
    }
    bomHistoryGet.mockResolvedValue({ items: [compositionLine] })
    versionsGet.mockResolvedValue({ items: [directVersion] })
    costGet.mockImplementation((_productId, asOf) => {
      if (asOf === '2024-05-15') {
        return Promise.resolve(directResponse)
      }
      if (asOf === '2024-04-15') {
        return Promise.resolve(emptyResponse)
      }
      return Promise.resolve(componentsResponse)
    })

    const { wrapper } = await mountEditor()
    const dateInput = wrapper.get('#cost-as-of')

    await dateInput.setValue('2024-05-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('Одной цифрой')
    expect((wrapper.get('#direct-cost-amount').element as HTMLInputElement).value).toBe('900,00')

    await wrapper.get('#cost-as-of').setValue('2024-06-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('По составу')
    expect(wrapper.find('#direct-cost-amount').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ткань')

    await wrapper.get('#cost-as-of').setValue('2024-04-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('Одной цифрой')
    const amountInput = wrapper.get('#direct-cost-amount')
    expect((amountInput.element as HTMLInputElement).value).toBe('')
    expect(amountInput.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('На 15.04.2024 себестоимость не задана')
    expect(wrapper.text()).not.toContain('400')
  })

  it('до первой записи истории следует первому режиму: состав -> цифра, до начала остаётся состав', async () => {
    const compositionLine = {
      id: 'l1',
      productId: 'p1',
      componentId: 'c1',
      quantity: 2,
      validFrom: '2024-05-01',
      validTo: '2024-06-01',
      createdAt: '2024-05-01',
      component: { id: 'c1', name: 'Ткань', unit: 'Piece', category: 'Material' },
    }
    const directVersion = {
      id: 'v1',
      amountPerUnit: 900,
      validFrom: '2024-06-01',
      validTo: null,
      createdAt: '2024-06-01T00:00:00Z',
    }
    const directResponse = {
      ...COST,
      basis: 'DirectCost',
      directCost: 900,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 900,
      lines: [],
      warnings: [],
    }
    const componentsResponse = {
      ...COMPONENT_COST,
      materialCost: 100,
      totalCost: 500,
      isComplete: true,
      lines: [
        {
          componentId: 'c1',
          componentName: 'Ткань',
          category: 'Material',
          quantity: 2,
          pricePerUnit: 50,
          lineTotal: 100,
        },
      ],
      warnings: [],
    }
    const emptyResponse = {
      ...COMPONENT_COST,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 400,
      totalCost: 400,
      isComplete: false,
      lines: [],
      warnings: [{ type: 'MissingBom', message: 'Состав товара не определён на дату.' }],
    }
    bomHistoryGet.mockResolvedValue({ items: [compositionLine] })
    versionsGet.mockResolvedValue({ items: [directVersion] })
    costGet.mockImplementation((_productId, asOf) => {
      if (asOf === '2024-06-15') {
        return Promise.resolve(directResponse)
      }
      if (asOf === '2024-04-15') {
        return Promise.resolve(emptyResponse)
      }
      return Promise.resolve(componentsResponse)
    })

    const { wrapper } = await mountEditor()

    await wrapper.get('#cost-as-of').setValue('2024-04-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('По составу')
    expect(wrapper.find('#direct-cost-amount').exists()).toBe(false)
    expect(wrapper.text()).toContain('На 15.04.2024 состав товара не действовал')

    await wrapper.get('#cost-as-of').setValue('2024-05-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('По составу')
    expect(wrapper.text()).toContain('Ткань')

    await wrapper.get('#cost-as-of').setValue('2024-06-15')
    await flushPromises()
    expect(pressedBasis(wrapper)).toContain('Одной цифрой')
    expect((wrapper.get('#direct-cost-amount').element as HTMLInputElement).value).toBe('900,00')
  })

  it('в прямой режиме на прошлую дату поле суммы заблокировано и не показывает ноль как прошлое значение', async () => {
    versionsGet.mockResolvedValue({
      items: [
        {
          id: 'v1',
          amountPerUnit: 900,
          validFrom: '2024-05-01',
          validTo: null,
          createdAt: '2024-05-01T00:00:00Z',
        },
      ],
    })
    costGet.mockResolvedValue({
      ...COST,
      basis: 'DirectCost',
      directCost: 900,
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 900,
      lines: [],
      warnings: [],
    })

    const { wrapper } = await mountEditor()
    await wrapper.get('#cost-as-of').setValue('2024-05-01')
    await flushPromises()

    expect(pressedBasis(wrapper)).toContain('Одной цифрой')
    expect(wrapper.text()).toContain('Данные на 01.05.2024 - доступны только для чтения.')
    const amountInput = wrapper.get('#direct-cost-amount')
    expect(amountInput.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('прошлой версии нет')
    expect(wrapper.text()).not.toContain('0,00 ₽')
    expect(basisButtons(wrapper).every(button => button.attributes('disabled') !== undefined)).toBe(true)
  })

  it('не допускает пустую дату при очистке поля и оставляет прежний расчёт', async () => {
    const { wrapper } = await mountEditor()
    const dateInput = wrapper.get('#cost-as-of')
    const today: string = (dateInput.element as HTMLInputElement).value
    const callsBefore: number = costGet.mock.calls.length

    await dateInput.setValue('')
    await flushPromises()

    expect((wrapper.get('#cost-as-of').element as HTMLInputElement).value).toBe(today)
    expect(costGet.mock.calls.length).toBe(callsBefore)
    expect(bomHistoryGet).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('доступны только для чтения')
  })

  it('не допускает пустую дату в историческом режиме и не сбрасывает выбранную дату', async () => {
    const { wrapper } = await mountEditor()
    await wrapper.get('#cost-as-of').setValue('2024-07-01')
    await flushPromises()
    const callsAfterDate: number = costGet.mock.calls.length

    await wrapper.get('#cost-as-of').setValue('')
    await flushPromises()

    expect((wrapper.get('#cost-as-of').element as HTMLInputElement).value).toBe('2024-07-01')
    expect(costGet.mock.calls.length).toBe(callsAfterDate)
    expect(wrapper.text()).toContain('Данные на 01.07.2024 - доступны только для чтения.')
  })

  it('переиспользует загруженную историю при смене одной прошлой даты на другую', async () => {
    const { wrapper } = await mountEditor()

    await wrapper.get('#cost-as-of').setValue('2024-07-01')
    await flushPromises()
    expect(bomHistoryGet).toHaveBeenCalledTimes(1)
    const callsAfterFirst: number = costGet.mock.calls.length

    await wrapper.get('#cost-as-of').setValue('2024-08-01')
    await flushPromises()

    expect(costGet.mock.calls.length).toBe(callsAfterFirst + 1)
    expect(bomHistoryGet).toHaveBeenCalledTimes(1)
  })

  it('скрывает черновик сегодняшнего состава на время просмотра истории и возвращает его при возврате', async () => {
    const { wrapper, draft } = await mountEditor()

    await tableRows(wrapper)[0].find('input[type="number"]').setValue('7')
    expect(draft.isDirty.value).toBe(true)

    await wrapper.get('#cost-as-of').setValue('2024-07-01')
    await flushPromises()

    expect(draft.isDirty.value).toBe(false)
    await draft.saveAll()
    await flushPromises()
    expect(bomApi.upsert).not.toHaveBeenCalled()

    await buttonsWithText(wrapper, 'Вернуться к сегодняшней дате')[0].trigger('click')
    await flushPromises()

    expect(draft.isDirty.value).toBe(true)
    expect(quantities(wrapper)[0]).toBe('7')
  })
})
