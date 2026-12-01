import type { Unit } from '@/services/api'

/**
 * Категория компонента BOM. Влияет на то, в какую статью себестоимости
 * (материалы / логистика / упаковка) попадает строка состава.
 * Соответствует backend-enum ComponentCategory.
 */
export type ComponentCategory = 'Material' | 'Logistics' | 'Packaging'

/** Отображаемые подписи категорий компонента для UI (badge, подсказки). */
export const COMPONENT_CATEGORY_LABELS: Record<ComponentCategory, string> = {
  Material: 'Материал',
  Logistics: 'Логистика',
  Packaging: 'Упаковка',
}

/**
 * Компонент, вложенный в строку BOM бэкендом (BomComponentDto).
 */
export interface BomComponentDto {
  id: string
  name: string
  unit: Unit
  category: ComponentCategory
}

/**
 * Строка состава товара (BomLineDto с бэкенда). Версионируется интервалом
 * [validFrom, validTo): validTo — первый день, когда версия уже не действует,
 * null — версия действует. Прежний булев isActive не отвечал на вопрос «с какого
 * числа», поэтому удалённый компонент продолжал попадать в расчёт себестоимости.
 */
export interface BomLineItem {
  id: string
  productId: string
  componentId: string
  quantity: number
  validFrom: string
  validTo: string | null
  createdAt: string
  updatedAt?: string
  component?: BomComponentDto
}

export interface GetProductBomResponse {
  items: BomLineItem[]
}

export interface GetProductBomHistoryResponse {
  items: BomLineItem[]
}

/** Одна строка состава для полной перезаписи через PUT .../bom. */
export interface UpsertProductBomLine {
  componentId: string
  quantity: number
}

export interface UpsertProductBomRequest {
  lines: UpsertProductBomLine[]
}

/** Бэкенд возвращает только количество сохранённых строк — актуальный состав запрашивается отдельно GET-ом. */
export interface UpsertProductBomResponse {
  count: number
}

export interface CreateBomLineRequest {
  componentId: string
  quantity: number
  validFrom: string
}

export interface CreateBomLineResponse {
  id: string
}

// ---------- Cost calculation ----------

/** Причина неполноты расчёта себестоимости. Соответствует backend-enum CostWarningType. */
export type CostWarningType = 'MissingComponentPrice' | 'MissingWorkRate' | 'MissingBom' | 'InvalidQuantity' | 'InvalidComponentPriceQuantity' | 'ConflictingCostBasis'

/**
 * Источник себестоимости. Соответствует backend-enum CostBasis: расчёт по составу
 * и нормам выработки либо одна сумма за единицу. Оба одновременно — дефект данных.
 */
export type CostBasis = 'Components' | 'DirectCost'

/** Подписи базисов для UI. Термин «базис» в интерфейс не выводится. */
export const COST_BASIS_LABELS: Record<CostBasis, string> = {
  Components: 'По составу',
  DirectCost: 'Одной цифрой',
}

export interface CostLineDto {
  componentId: string
  componentName: string
  category: ComponentCategory
  quantity: number
  pricePerUnit: number
  lineTotal: number
}

export interface CostWarningDto {
  type: CostWarningType | string
  message: string
  componentId?: string
}

/** Детальный расчёт себестоимости товара (GetProductCostResponse). */
export interface ProductCostResponse {
  productId: string
  asOfDate: string
  materialCost: number
  logisticsCost: number
  packagingCost: number
  laborCost: number
  totalCost: number
  /** Чем определена себестоимость на дату расчёта. */
  basis: CostBasis
  /**
   * Введённая цифра при basis = DirectCost, иначе 0. Статьи затрат в этом режиме
   * остаются нулевыми: цифра не разложена по материалам, логистике и упаковке.
   */
  directCost: number
  isComplete: boolean
  lines: CostLineDto[]
  warnings: CostWarningDto[]
}

/** Версия единой цифры себестоимости (ProductDirectCostVersionDto). */
export interface ProductDirectCostVersionDto {
  id: string
  amountPerUnit: number
  validFrom: string
  validTo: string | null
  createdAt: string
  updatedAt?: string | null
}

export interface GetProductDirectCostHistoryResponse {
  items: ProductDirectCostVersionDto[]
}

/**
 * Промежуток времени, в течение которого себестоимость единицы не менялась (ProductCostPeriodDto).
 * Периоды считает бэкенд пересчётом на каждую дату изменения входных данных, поэтому список
 * показывает «сколько стоило тогда», а не «что было сохранено перед правкой».
 */
export interface ProductCostPeriodDto {
  validFrom: string
  /** Первый день, когда эта себестоимость уже не действовала; null — период продолжается. */
  validTo: string | null
  totalCost: number
  basis: CostBasis
  isComplete: boolean
}

export interface GetProductCostPeriodsResponse {
  items: ProductCostPeriodDto[]
}

/** Строка состава, передаваемая при возврате к покомпонентному расчёту. */
export interface SetProductCostBasisItem {
  componentId: string
  quantity: number
}

export interface SetProductCostBasisRequest {
  basis: CostBasis
  /** Обязательна для basis = DirectCost: полная себестоимость единицы. */
  directCostPerUnit?: number
  /** Нужна при возврате к составу, если действующего состава у товара нет. */
  lines?: SetProductCostBasisItem[]
}

export interface SetProductCostBasisResponse {
  productId: string
  basis: CostBasis
  directCostId: string | null
  /** Дата, с которой действует переключение: всегда сегодняшний день тенанта. */
  validFrom: string
}

export interface ProductCostSnapshotDto {
  id: string
  productId: string
  asOfDate: string
  materialCost: number
  logisticsCost: number
  packagingCost: number
  laborCost: number
  totalCost: number
  isComplete: boolean
  linesSnapshotJson: string
  triggerReason: string
  calculatedAt: string
}

export interface GetProductCostHistoryResponse {
  totalCount: number
  items: ProductCostSnapshotDto[]
}

// ---------- Draft cost preview ----------

/**
 * Черновик состава для расчёта себестоимости без сохранения.
 * Отправляется в POST .../preview, бэкенд считает ту же самую себестоимость,
 * что получилась бы после сохранения, но ничего не записывает в БД.
 */
export interface PreviewProductBomCostLine {
  componentId: string
  quantity: number
}

export interface PreviewProductBomCostRequest {
  lines: PreviewProductBomCostLine[]
  asOf?: string
}

/**
 * Свёрнутая сводка по сохранённому составу на ту же дату, что и черновик.
 * Намеренно не ProductCostResponse: база сравнения нужна только для сопоставления
 * с черновиком, а не для построчного отображения, поэтому строки состава в неё не попадают.
 */
export interface PreviewProductBomCostBaseline {
  materialCost: number
  logisticsCost: number
  packagingCost: number
  laborCost: number
  totalCost: number
  isComplete: boolean
}

/** Разница между черновиком и сохранённым составом на одну и ту же дату. */
export interface PreviewProductBomCostDelta {
  materialDelta: number
  logisticsDelta: number
  packagingDelta: number
  laborDelta: number
  totalDelta: number
}

/** Ответ предпросмотра: расчёт черновика плюс база сравнения и дельта, посчитанные одним запросом. */
export interface PreviewProductBomCostResponse {
  preview: ProductCostResponse | null
  baseline: PreviewProductBomCostBaseline | null
  delta: PreviewProductBomCostDelta | null
}
