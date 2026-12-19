import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import type { Ref } from 'vue'

vi.mock('@/services/api', () => ({
  productCostApi: { setBasis: vi.fn() },
}))

import { productCostApi } from '@/services/api'
import { useProductCostBasis } from '@/composables/useProductCostBasis'
import type { CostBasis, ProductCostResponse, ProductDirectCostVersionDto, SetProductCostBasisItem } from '@/types/bom'

const setBasis = vi.mocked(productCostApi.setBasis)

const TODAY = '2026-05-14'

const compositionCost = (): ProductCostResponse => ({
  productId: 'p1',
  asOfDate: TODAY,
  materialCost: 120,
  logisticsCost: 30,
  packagingCost: 10,
  laborCost: 400,
  totalCost: 560,
  basis: 'Components',
  directCost: 0,
  isComplete: true,
  lines: [],
  warnings: [],
})

const directCost = (amount: number, warnings: ProductCostResponse['warnings'] = []): ProductCostResponse => ({
  productId: 'p1',
  asOfDate: TODAY,
  materialCost: 0,
  logisticsCost: 0,
  packagingCost: 0,
  laborCost: 0,
  totalCost: amount,
  basis: 'DirectCost',
  directCost: amount,
  isComplete: warnings.length === 0,
  lines: [],
  warnings,
})

const version = (id: string, amount: number, validFrom: string, validTo: string | null): ProductDirectCostVersionDto => ({
  id,
  amountPerUnit: amount,
  validFrom,
  validTo,
  createdAt: `${validFrom}T00:00:00Z`,
})

/** Товар без состава и без цифры: себестоимости ещё нет. */
const withoutSource = (): ProductCostResponse => ({
  ...compositionCost(),
  materialCost: 0,
  logisticsCost: 0,
  packagingCost: 0,
  laborCost: 0,
  totalCost: 0,
  isComplete: false,
  warnings: [{ type: 'MissingBom', message: 'Состав товара не определён.' }],
})

interface SetupOptions {
  cost?: ProductCostResponse
  asOf?: string
  canWrite?: boolean
  versions?: ProductDirectCostVersionDto[]
  fallback?: CostBasis | null
  lines?: SetProductCostBasisItem[]
}

function setup(options: SetupOptions = {}) {
  const cost: Ref<ProductCostResponse | null> = ref<ProductCostResponse | null>(options.cost ?? compositionCost())
  const asOfDate: Ref<string> = ref<string>(options.asOf ?? TODAY)
  const versions: Ref<ProductDirectCostVersionDto[]> = ref<ProductDirectCostVersionDto[]>(options.versions ?? [])
  const fallback: Ref<CostBasis | null> = ref<CostBasis | null>(options.fallback ?? null)
  const canWrite: Ref<boolean> = ref<boolean>(options.canWrite ?? true)
  const reload = vi.fn(async (): Promise<void> => undefined)
  const loadCompositionForReturn = vi.fn(
    async (): Promise<SetProductCostBasisItem[]> => options.lines ?? [{ componentId: 'c1', quantity: 2 }],
  )
  const notify = { error: vi.fn() }

  const basis = useProductCostBasis({
    productId: computed<string>(() => 'p1'),
    cost,
    asOfDate,
    todayIso: (): string => TODAY,
    canWrite,
    versions,
    historicalFallbackBasis: fallback,
    reload,
    loadCompositionForReturn,
    formatMoney: (value: number): string => `${value.toFixed(2)} ₽`,
    notify,
  })

  return { basis, cost, asOfDate, versions, fallback, canWrite, reload, loadCompositionForReturn, notify }
}

describe('useProductCostBasis — черновик переключения', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setBasis.mockResolvedValue({
      productId: 'p1',
      basis: 'DirectCost',
      directCostId: 'd1',
      validFrom: TODAY,
    })
  })

  it('инициализируется записанным источником и суммой по составу', () => {
    const { basis } = setup()

    expect(basis.draftBasis.value).toBe('Components')
    expect(basis.amountText.value).toBe('560,00')
    expect(basis.isDirty.value).toBe(false)
    expect(basis.isDirectCostMode.value).toBe(false)
  })

  it('открывает товар без источника на варианте с одной цифрой', () => {
    const { basis } = setup({ cost: withoutSource() })

    expect(basis.draftBasis.value).toBe('DirectCost')
    expect(basis.amountText.value).toBe('')
    expect(basis.isDirectCostMode.value).toBe(true)
    expect(basis.isDirty.value).toBe(false)
  })

  it('считает введённую цифру изменением у товара без источника', () => {
    const { basis } = setup({ cost: withoutSource() })

    basis.amountText.value = '100'

    expect(basis.isDirty.value).toBe(true)
  })

  it('даёт выбрать расчёт по составу на товаре без источника', () => {
    const { basis } = setup({ cost: withoutSource() })

    basis.requestBasis('Components')

    expect(basis.draftBasis.value).toBe('Components')
    expect(basis.isDirty.value).toBe(false)
  })

  it('считает удаление записанной цифры изменением', () => {
    const { basis } = setup({ cost: directCost(232) })

    basis.amountText.value = ''

    expect(basis.isDirty.value).toBe(true)
  })

  it('переключает режим сразу, без отдельного подтверждения', () => {
    const { basis } = setup()

    basis.requestBasis('DirectCost')

    expect(basis.draftBasis.value).toBe('DirectCost')
    expect(basis.isDirty.value).toBe(true)
  })

  it('подставляет сумму по составу при переходе на цифру', () => {
    const { basis } = setup()

    basis.requestBasis('DirectCost')

    expect(basis.amountText.value).toBe('560,00')
  })

  it('переключается на цифру с пустым полем, когда считать нечего', () => {
    const empty: ProductCostResponse = { ...compositionCost(), totalCost: 0, isComplete: false }
    const { basis } = setup({ cost: empty })

    basis.requestBasis('DirectCost')

    expect(basis.amountText.value).toBe('')
    expect(basis.amountValidation.value.ok).toBe(false)
  })

  it('не подставляет ноль в поле записанной нулевой цифры', () => {
    const { basis } = setup({ cost: directCost(0) })

    expect(basis.amountText.value).toBe('')
    expect(basis.draftBasis.value).toBe('DirectCost')
  })

  it('отмена черновика возвращает записанную цифру', () => {
    const { basis } = setup({ cost: directCost(232) })

    basis.amountText.value = '999,00'
    expect(basis.isDirty.value).toBe(true)

    basis.resetDraft()

    expect(basis.amountText.value).toBe('232,00')
    expect(basis.isDirty.value).toBe(false)
  })

  it('считает черновик изменённым только при другой сумме', () => {
    const { basis } = setup({ cost: directCost(232) })

    basis.amountText.value = '232,00'
    expect(basis.isDirty.value).toBe(false)

    basis.amountText.value = '232,01'
    expect(basis.isDirty.value).toBe(true)
  })

  it('показывает ошибку суммы только после попытки сохранить', async () => {
    const { basis } = setup({ cost: directCost(232) })

    basis.amountText.value = ''
    expect(basis.amountError.value).toBe('')

    const saved: boolean = await basis.save()

    expect(saved).toBe(false)
    expect(basis.amountError.value).toBe('Введите сумму')
    expect(setBasis).not.toHaveBeenCalled()
  })

  it('не даёт править сумму в прошлой дате и без прав', () => {
    expect(setup({ asOf: '2026-03-10' }).basis.isEditable.value).toBe(false)
    expect(setup({ canWrite: false }).basis.isEditable.value).toBe(false)
    expect(setup().basis.isEditable.value).toBe(true)
  })

  it('видит конфликт источников по предупреждению расчёта', () => {
    const conflicting = directCost(232, [{ type: 'ConflictingCostBasis', message: 'оба источника' }])
    expect(setup({ cost: conflicting }).basis.isConflict.value).toBe(true)
    expect(setup().basis.isConflict.value).toBe(false)
  })

  it('на прошлую дату с нулевым итогом не выдумывает источник «одной цифрой»', () => {
    const { basis } = setup({ cost: withoutSource(), asOf: '2026-03-10' })

    expect(basis.draftBasis.value).toBe('Components')
    expect(basis.isDirectCostMode.value).toBe(false)
  })

  it('до первой записи истории следует первому заданному режиму и не подставляет чужой итог', () => {
    const beforeDirect: ProductCostResponse = {
      ...withoutSource(),
      laborCost: 400,
      totalCost: 400,
      warnings: [{ type: 'MissingBom', message: 'Состав товара не определён.' }],
    }
    const { basis } = setup({
      cost: beforeDirect,
      asOf: '2026-03-10',
      fallback: 'DirectCost',
    })

    expect(basis.draftBasis.value).toBe('DirectCost')
    expect(basis.amountText.value).toBe('')
  })

  it('подхватывает первый режим, когда история догрузилась после расчёта', async () => {
    const { basis, fallback } = setup({ cost: withoutSource(), asOf: '2026-03-10' })

    expect(basis.draftBasis.value).toBe('Components')
    fallback.value = 'DirectCost'
    await nextTick()

    expect(basis.draftBasis.value).toBe('DirectCost')
    expect(basis.amountText.value).toBe('')
  })

  it('действующий состав на дату важнее первого режима', () => {
    const withComposition: ProductCostResponse = {
      ...compositionCost(),
      warnings: [],
    }
    const { basis } = setup({
      cost: withComposition,
      asOf: '2026-03-10',
      fallback: 'DirectCost',
    })

    expect(basis.draftBasis.value).toBe('Components')
  })

  it('в прошлой дате не даёт переключать источник и не показывает черновик', () => {
    const { basis } = setup({ asOf: '2026-03-10' })

    basis.requestBasis('DirectCost')
    basis.amountText.value = '999'

    expect(basis.draftBasis.value).toBe('Components')
    expect(basis.isDirty.value).toBe(false)
  })

  it('не сохраняет источник на прошлую дату', async () => {
    const { basis } = setup({ asOf: '2026-03-10' })

    basis.amountText.value = '999'
    const saved: boolean = await basis.save()

    expect(saved).toBe(false)
    expect(setBasis).not.toHaveBeenCalled()
  })
})

describe('useProductCostBasis — запись', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setBasis.mockResolvedValue({
      productId: 'p1',
      basis: 'DirectCost',
      directCostId: 'd1',
      validFrom: TODAY,
    })
  })

  it('записывает цифру одной операцией и перечитывает расчёт', async () => {
    const { basis, reload } = setup()

    basis.requestBasis('DirectCost')
    basis.amountText.value = '1 240,50'

    const saved: boolean = await basis.save()

    expect(saved).toBe(true)
    expect(setBasis).toHaveBeenCalledWith('p1', { basis: 'DirectCost', directCostPerUnit: 1240.5 })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('возвращает состав из истории при переходе обратно на покомпонентный расчёт', async () => {
    const { basis, loadCompositionForReturn } = setup({
      cost: directCost(232),
      lines: [{ componentId: 'c1', quantity: 3 }],
    })

    basis.requestBasis('Components')

    const saved: boolean = await basis.save()

    expect(saved).toBe(true)
    expect(loadCompositionForReturn).toHaveBeenCalledTimes(1)
    expect(setBasis).toHaveBeenCalledWith('p1', {
      basis: 'Components',
      lines: [{ componentId: 'c1', quantity: 3 }],
    })
  })

  it('не отправляет возврат к составу, если состава нет', async () => {
    const { basis, notify } = setup({ cost: directCost(232), lines: [] })

    basis.requestBasis('Components')

    const saved: boolean = await basis.save()

    expect(saved).toBe(false)
    expect(setBasis).not.toHaveBeenCalled()
    expect(notify.error).toHaveBeenCalledWith('Для расчёта по составу нужен состав товара')
  })

  it('сообщает об ошибке записи и не перечитывает расчёт', async () => {
    setBasis.mockRejectedValue(new Error('409'))
    const { basis, reload, notify } = setup()

    basis.requestBasis('DirectCost')

    const saved: boolean = await basis.save()

    expect(saved).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    expect(notify.error).toHaveBeenCalledWith('Не удалось переключить источник себестоимости')
    expect(basis.isSaving.value).toBe(false)
  })
})

describe('useProductCostBasis — версии и последствия', () => {
  const versions: ProductDirectCostVersionDto[] = [
    version('v1', 198.4, '2026-02-01', '2026-04-01'),
    version('v2', 226, '2026-04-01', TODAY),
    version('v3', 232, TODAY, null),
  ]

  it('показывает действующую и предыдущую версию для текущей даты', () => {
    const { basis } = setup({ cost: directCost(232), versions })

    expect(basis.versionInForce.value?.id).toBe('v3')
    expect(basis.previousVersion.value?.id).toBe('v2')
  })

  it('берёт действующую версию по выбранной дате расчёта', () => {
    const { basis } = setup({ cost: directCost(198.4), versions, asOf: '2026-03-10' })

    expect(basis.versionInForce.value?.id).toBe('v1')
    expect(basis.previousVersion.value).toBeNull()
  })

  it('не показывает будущую версию как предыдущую для прошлой даты', () => {
    const futureVersions: ProductDirectCostVersionDto[] = [
      version('vFuture', 300, '2026-04-01', null),
    ]
    const { basis } = setup({
      cost: compositionCost(),
      versions: futureVersions,
      asOf: '2026-03-10',
    })

    expect(basis.versionInForce.value).toBeNull()
    expect(basis.previousVersion.value).toBeNull()
  })
})
