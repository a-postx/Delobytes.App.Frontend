<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import type { ComputedRef } from 'vue'
import {
  Boxes,
  Calendar,
  ArrowRight,
  HelpCircle,
  Check,
  X,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
} from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from 'vue-sonner'
import { bomApi, productCostApi } from '@/services/api'
import type {
  BomLineItem,
  CostBasis,
  ProductCostResponse,
  CostWarningType,
  CostLineDto,
  PreviewProductBomCostDelta,
  PreviewProductBomCostLine,
  ProductDirectCostVersionDto,
  SetProductCostBasisItem,
} from '@/types/bom'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { extractErrorMessage } from '@/services/api/errors'
import { useTenantToday } from '@/composables/useTenantToday'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useDraftSection } from '@/composables/usePageDraft'
import { useBomCostPreview } from '@/composables/useBomCostPreview'
import { useProductCostBasis } from '@/composables/useProductCostBasis'
import { useProductBomRows } from '@/composables/useProductBomRows'
import type { EditableBomRow } from '@/composables/useProductBomRows'
import { compositionAt, firstAssignedBasis, pickLatestCompositionLines } from '@/utils/costBasis'
import { formatIsoDateOnly } from '@/utils/format'
import { deltaPresentation, roundMoney } from '@/utils/bomPresentation'
import type { ComponentDisplayInfo } from '@/utils/bomPresentation'
import CostBasisSwitch from './CostBasisSwitch.vue'
import DirectCostSummary from './DirectCostSummary.vue'
import ProductBomLinesEditor from './ProductBomLinesEditor.vue'

const props = defineProps<{ productId: string; productSku?: string }>()

const { canWrite } = useCurrentUser()
const { formatMoney } = useTenantMoney()

/**
 * Ссылка на точную версию нормы товара, по которой посчитана работа на выбранную дату:
 * страница норм фильтрует по productId и подсвечивает строку версии с этим id. Поиск по SKU
 * не используется — он находил и другие артикулы, содержащие ту же подстроку.
 */
const workRatesLink = computed<{ name: string; query: Record<string, string> }>(() => {
  const query: Record<string, string> = { productId: props.productId, status: 'all' }
  const versionId: string = (cost.value?.productWorkRateId ?? '').trim()
  if (versionId !== '') {
    query.versionId = versionId
  }
  const sku: string = (props.productSku ?? '').trim()
  if (sku !== '') {
    // Только подпись контекстного фильтра на странице норм; серверный фильтр — productId.
    query.sku = sku
  }
  return { name: 'product-work-rates', query }
})

// ---------- BOM state ----------

const bom = useProductBomRows(computed<string>(() => props.productId))

const {
  serverLines,
  rows,
  isLoadingBom,
  bomLoadError,
  hasUnsavedChanges,
  draftLines,
  loadBom,
  resetRowsToServer,
  validateDraft,
  addRow,
  removeRow,
  componentDisplay,
  usedComponentIds,
  rememberComponent,
  setRowComponent,
} = bom

// ---------- Дата расчёта и режим просмотра ----------

const { todayIso } = useTenantToday()

const today = (): string => todayIso()

const asOfDate = ref<string>(today())

/**
 * Любая дата, кроме сегодняшней, — только просмотр. Сохранение правок на бэкенде всегда
 * действует с сегодняшнего дня, поэтому в историческом режиме состав, источник и черновик
 * заблокированы: иначе интерфейс обещал бы изменить историю, которой сервер не изменит.
 */
const isReadingHistory: ComputedRef<boolean> = computed<boolean>(
  () => asOfDate.value !== today(),
)

const hasUnsavedBomDraft: ComputedRef<boolean> = computed<boolean>(
  () => !isReadingHistory.value && hasUnsavedChanges.value,
)

const returnToToday = (): void => {
  asOfDate.value = today()
}

/**
 * Нативный date-input умеет очищать значение кнопкой «Очистить». Пустая дата ломает и расчёт,
 * и исторический режим, поэтому такой ввод игнорируется, а поле пересоздаётся с прежней датой.
 */
const dateInputKey = ref<number>(0)

const onAsOfDateInput = (value: string | number): void => {
  const next: string = String(value)
  if (next === '') {
    dateInputKey.value += 1
    return
  }
  asOfDate.value = next
}

// ---------- Сохранение ----------

const handleSaveBom = async (): Promise<boolean> => {
  if (isReadingHistory.value) {
    return false
  }

  // Состав, который вступает в силу только вместе с переключением источника, записывает само
  // переключение: PUT /basis принимает линии и закрывает цифру той же транзакцией, а отдельный
  // PUT /bom сервер отвергнет, пока цифра ещё действует.
  if (isBasisSwitchPending.value) {
    return validateDraft() && draftLines.value.length > 0
  }

  if (!validateDraft()) {
    return false
  }

  try {
    await bomApi.upsert(props.productId, { lines: draftLines.value })
    invalidateHistory()
    toast.success('Состав товара сохранён')
    await Promise.all([loadBom(), loadCost()])
    resetPreview()
    return true
  } catch (error: unknown) {
    // Текст сервера важнее общего: 409 объясняет, что сначала нужно переключить источник расчёта.
    toast.error(extractErrorMessage(error, 'Не удалось сохранить состав товара'))
    return false
  }
}

/**
 * Отмена правок: строки возвращаются к сохранённому составу.
 * Массив заменяется целиком, а не правится на месте — иначе useBomChanges не увидит
 * новое значение и секция останется помеченной как изменённая.
 */
const resetDraftChanges = (): void => {
  resetRowsToServer()
  resetPreview()
  toast.info('Правки отменены — состав возвращён к сохранённому')
}

useDraftSection({
  id: 'product-bom',
  label: 'Состав и себестоимость',
  isDirty: hasUnsavedBomDraft,
  save: handleSaveBom,
  discard: resetDraftChanges,
})

// ---------- Cost calculation state ----------

const cost = ref<ProductCostResponse | null>(null)
const isLoadingCost = ref<boolean>(true)

/**
 * Источник себестоимости ещё не известен: до первого ответа расчёта нельзя показывать
 * ни один вариант, иначе на экране мелькает «По составу» и переключается на «Одной цифрой».
 */
const isCostSourcePending: ComputedRef<boolean> = computed<boolean>(
  () => cost.value === null && isLoadingCost.value,
)

let costRequestSeq = 0
let costAbortController: AbortController | null = null
let isUnmounted = false

// ---------- История состава ----------

const bomHistory = ref<BomLineItem[]>([])
const isLoadingHistory = ref<boolean>(false)
const historyLoadError = ref<string | null>(null)
let historyRequestSeq = 0
let historyLoadedProductId: string | null = null

const loadHistory = async (force: boolean = false): Promise<void> => {
  // История состава не зависит от выбранной даты: её достаточно один раз загрузить для товара
  // и переиспользовать при листании дат. После записи состава кэш сбрасывается.
  if (!force && historyLoadedProductId === props.productId) {
    return
  }
  if (!force && isLoadingHistory.value) {
    return
  }

  const productId: string = props.productId
  const requestId: number = ++historyRequestSeq
  isLoadingHistory.value = true
  historyLoadError.value = null
  try {
    const response = await bomApi.getHistory(productId)
    if (requestId !== historyRequestSeq || isUnmounted) {
      return
    }
    bomHistory.value = response.items
    historyLoadedProductId = productId
  } catch (error: unknown) {
    if (requestId !== historyRequestSeq || isUnmounted) {
      return
    }
    historyLoadError.value = extractErrorMessage(error, 'Не удалось загрузить историю состава')
  } finally {
    if (requestId === historyRequestSeq && !isUnmounted) {
      isLoadingHistory.value = false
    }
  }
}

const invalidateHistory = (): void => {
  historyLoadedProductId = null
}

const historicalLines: ComputedRef<BomLineItem[]> = computed<BomLineItem[]>(
  () => compositionAt(bomHistory.value, asOfDate.value),
)

const historyRows: ComputedRef<EditableBomRow[]> = computed<EditableBomRow[]>(
  () => historicalLines.value.map((line: BomLineItem): EditableBomRow => ({
    key: line.id,
    componentId: line.componentId,
    quantity: line.quantity,
    isNew: false,
  })),
)

const historyComponentDisplay = (componentId: string): ComponentDisplayInfo | null => {
  const line: BomLineItem | undefined = historicalLines.value.find(
    candidate => candidate.componentId === componentId,
  )
  if (!line?.component) {
    return null
  }
  return {
    name: line.component.name,
    unit: line.component.unit,
    category: line.component.category,
  }
}

const cancelCostRequest = (): void => {
  costAbortController?.abort()
  costAbortController = null
}

const loadCost = async (): Promise<void> => {
  const requestId: number = ++costRequestSeq
  cancelCostRequest()
  const controller: AbortController = new AbortController()
  costAbortController = controller
  isLoadingCost.value = true
  try {
    const result: ProductCostResponse = await productCostApi.getCost(
      props.productId,
      asOfDate.value || undefined,
      controller.signal,
    )
    if (requestId !== costRequestSeq || controller.signal.aborted || isUnmounted) {
      return
    }
    cost.value = result
  } catch {
    if (requestId !== costRequestSeq || controller.signal.aborted || isUnmounted) {
      return
    }
    toast.error('Не удалось рассчитать себестоимость')
    cost.value = null
  } finally {
    if (requestId === costRequestSeq && !isUnmounted) {
      isLoadingCost.value = false
      if (costAbortController === controller) {
        costAbortController = null
      }
    }
  }
}

watch(asOfDate, () => {
  void loadCost()
  if (isReadingHistory.value) {
    void loadHistory()
  }
})

onUnmounted(() => {
  isUnmounted = true
  costRequestSeq += 1
  historyRequestSeq += 1
  cancelCostRequest()
})

// ---------- Источник себестоимости: состав или одна цифра ----------

const versions = ref<ProductDirectCostVersionDto[]>([])

const historicalFallbackBasis: ComputedRef<CostBasis | null> = computed<CostBasis | null>(
  () => firstAssignedBasis(versions.value, bomHistory.value),
)

const loadVersions = async (): Promise<void> => {
  try {
    versions.value = (await productCostApi.getDirectCostVersions(props.productId)).items
  } catch {
    // График и «предыдущее значение» — вспомогательные данные: без них секция работает.
    versions.value = []
  }
}

/**
 * Состав для возврата к покомпонентному расчёту. Если пользователь уже правит состав в редакторе,
 * переключение должно записать именно эти строки: иначе на сервер уйдёт прежний состав из истории,
 * а набранное пропадёт после перезагрузки. Открытых строк у товара с цифрой нет — они закрыты датой
 * переключения, поэтому без правок в редакторе последняя версия берётся из истории.
 */
const loadCompositionForReturn = async (): Promise<SetProductCostBasisItem[]> => {
  const draft: SetProductCostBasisItem[] = draftLines.value
    .filter(line => line.componentId !== '' && Number(line.quantity) > 0)
    .map(line => ({ componentId: line.componentId, quantity: Number(line.quantity) }))

  const draftIsUsable: boolean = draft.length > 0 && draft.length === rows.value.length

  if (hasUnsavedChanges.value) {
    // Неполный черновик не переключаем: иначе в состав попала бы часть строк, а остальные
    // молча потерялись бы. Пустой список заставит переключение отказаться от записи.
    return draftIsUsable ? draft : []
  }

  try {
    const response = await bomApi.getHistory(props.productId)
    return pickLatestCompositionLines(response.items)
  } catch {
    return []
  }
}

const reloadCostBasis = async (): Promise<void> => {
  invalidateHistory()
  await Promise.all([loadCost(), loadBom(), loadVersions()])
}

const {
  draftBasis,
  amountText,
  isSaving: isSavingCostBasis,
  isDirectCostMode,
  isEditable: isCostBasisEditable,
  isConflict: hasCostBasisConflict,
  isDirty: hasCostBasisChanges,
  amountError: amountErrorMessage,
  versionInForce,
  previousVersion,
  requestBasis,
  resetDraft: resetCostBasis,
  save: saveCostBasis,
} = useProductCostBasis({
  productId: computed<string>(() => props.productId),
  cost,
  asOfDate,
  todayIso,
  canWrite,
  versions,
  historicalFallbackBasis,
  reload: reloadCostBasis,
  loadCompositionForReturn,
  notify: { error: toast.error },
})

useDraftSection({
  id: 'product-cost-basis',
  label: 'Источник себестоимости',
  isDirty: hasCostBasisChanges,
  save: saveCostBasis,
  discard: resetCostBasis,
  dependsOn: 'product-bom',
})

/** «Было» для плитки разницы: только сумма предыдущей версии, отсутствие версии — не ноль. */
const previousCostAmount: ComputedRef<number | null> = computed<number | null>(
  () => previousVersion.value?.amountPerUnit ?? null,
)

const previousCostFrom = computed<string | null>(() => previousVersion.value?.validFrom ?? null)

const currentVersionFrom = computed<string | null>(() => versionInForce.value?.validFrom ?? null)

const directCostEmptyVersionNote: ComputedRef<string> = computed<string>(() =>
  isReadingHistory.value
    ? `На ${formatIsoDateOnly(asOfDate.value)} себестоимость не задана`
    : 'Будет действовать с сегодняшнего дня',
)

/**
 * Пользователь уже выбрал расчёт по составу, но переключение ещё не записано: на дату действует
 * цифра. В этом состоянии сохранённый расчёт описывает не тот источник, который видит пользователь,
 * поэтому его цифры (нули по статьям и итог цифры) показывать нельзя.
 */
const isBasisSwitchPending: ComputedRef<boolean> = computed<boolean>(
  () => cost.value?.basis === 'DirectCost' && draftBasis.value === 'Components',
)

// ---------- Живой предпросмотр ----------

/**
 * Передаём черновик только при реальных изменениях состава: иначе каждая загрузка состава
 * с сервера запускала бы лишний расчёт с тем же составом. В режиме одной цифры расчёт по составу
 * не нужен. Пока переключение на состав не сохранено, предпросмотр всё равно выполняется: запрос
 * несёт явный базис «по составу», иначе сервер отказывал бы, пока на дату действует цифра.
 *
 * Добавленная, но ещё не заполненная строка состав не меняет: пересчёт для неё не нужен, иначе
 * пустая строка давала бы нулевую дельту и лишнее мигание индикатора. В расчёт передаются только
 * считаемые строки, чтобы пустая строка не меняла содержимое запроса.
 */
const previewDraftLines = computed<PreviewProductBomCostLine[] | null>(() => {
  if (isReadingHistory.value || isDirectCostMode.value || !hasUnsavedChanges.value) {
    return null
  }
  const priceableDraft: PreviewProductBomCostLine[] = draftLines.value.filter(
    (line: PreviewProductBomCostLine) => line.componentId !== '' && Number.isFinite(line.quantity) && line.quantity > 0,
  )
  const draftByComponent: Map<string, number> = new Map<string, number>(
    priceableDraft.map((line: PreviewProductBomCostLine) => [line.componentId, Number(line.quantity)]),
  )
  const matchesSaved: boolean = priceableDraft.length === serverLines.value.length
    && serverLines.value.every((line) => draftByComponent.get(line.componentId) === Number(line.quantity))
  return matchesSaved ? null : priceableDraft
})

const {
  baseline: previewBaseline,
  preview,
  delta,
  isPreviewLoading,
  hasPreview,
  reset: resetPreview,
} = useBomCostPreview(
  computed<string>(() => props.productId),
  asOfDate,
  previewDraftLines,
)

type CostTotals = Pick<ProductCostResponse, 'materialCost' | 'logisticsCost' | 'packagingCost' | 'laborCost' | 'totalCost'>

/**
 * Плитки в состоянии «источник переключён, но состав ещё не введён». Это не загрузка и не ожидание
 * сервера, поэтому скелетоны здесь неуместны: пользователь видит те же карточки, что и всегда,
 * просто с нулями — их и заполнит расчёт по мере ввода строк.
 */
const EMPTY_COST_TOTALS: CostTotals = {
  materialCost: 0,
  logisticsCost: 0,
  packagingCost: 0,
  laborCost: 0,
  totalCost: 0,
}

const isDraftPreviewActive: ComputedRef<boolean> = computed<boolean>(
  () => !isReadingHistory.value && hasUnsavedChanges.value && hasPreview.value,
)

const draftCost: ComputedRef<ProductCostResponse | null> = computed<ProductCostResponse | null>(
  () => (isDraftPreviewActive.value ? preview.value : null),
)

const draftDelta: ComputedRef<PreviewProductBomCostDelta | null> = computed<PreviewProductBomCostDelta | null>(
  () => (isDraftPreviewActive.value ? delta.value : null),
)

/**
 * «Было» при несохранённых правках берём из базы сравнения, посчитанной на сервере в том же
 * снимке, что и дельта. `cost` загружен при открытии и мог устареть, если состав меняли параллельно,
 * тогда разница «было → стало» не сходилась бы.
 *
 * Пока источник не переключён, сохранённый `cost` — это расчёт по цифре: его статьи нулевые, а итог
 * равен цифре. Такой итог нельзя ни показать, ни прибавить к введённым строкам, поэтому до первого
 * ответа предпросмотра карточки показывают нули, а не цифры другого режима.
 */
const savedCost: ComputedRef<CostTotals | null> = computed<CostTotals | null>(() => {
  if (hasUnsavedChanges.value && previewBaseline.value) {
    return previewBaseline.value
  }
  if (isBasisSwitchPending.value) {
    return EMPTY_COST_TOTALS
  }
  return cost.value
})

interface CostReadinessRow {
  key: string
  label: string
  detail: string
  ok: boolean
}

/**
 * Полнота берётся из черновика, если он активен: пользователь должен видеть, что получится
 * после сохранения, а не состояние сохранённого состава. Пока источник не переключён, сохранённый
 * расчёт описывает цифру — его полнота ничего не говорит о составе, поэтому состояния нет вовсе.
 */
const costState: ComputedRef<ProductCostResponse | null> = computed<ProductCostResponse | null>(() => {
  if (isDraftPreviewActive.value) {
    return draftCost.value ?? cost.value
  }
  return isBasisSwitchPending.value ? null : cost.value
})

const isCostComplete: ComputedRef<boolean> = computed<boolean>(
  () => costState.value?.isComplete === true,
)

/**
 * Расчётные колонки строк состава берутся из того же источника, что и полнота: у черновика —
 * из предпросмотра, у сохранённого состава — из расчёта на дату. Строка без цены (новая или
 * ещё не посчитанная) остаётся с прочерком, а не с выдуманным нулём.
 */
const costLineByComponent: ComputedRef<Record<string, CostLineDto>> = computed<Record<string, CostLineDto>>(() => {
  const result: Record<string, CostLineDto> = {}
  const state: ProductCostResponse | null = costState.value
  if (state === null) {
    return result
  }
  for (const line of state.lines) {
    result[line.componentId] = line
  }
  return result
})

type CostFooterKey = 'material' | 'logistics' | 'packaging' | 'labor' | 'total'

interface CostFooterDraft {
  amount: number
  delta: number
}

interface CostFooterRow {
  key: CostFooterKey
  label: string
  dotClass: string
  saved: number
  draft: CostFooterDraft | null
  isLabor: boolean
  isTotal: boolean
}

/**
 * Аннотация черновика показывается только для реально изменившейся статьи: нулевая дельта —
 * это обычное значение, а не повод занимать строку стрелкой и бейджем.
 */
const toFooterDraft = (amount: number | null, delta: number | null): CostFooterDraft | null => {
  if (amount === null || delta === null || Math.abs(roundMoney(delta)) < 0.005) {
    return null
  }
  return { amount, delta }
}

/**
 * Строки подвала таблицы: подытоги по статьям и итог. Работа не является строкой состава,
 * поэтому показывается здесь же со ссылкой на нормы выработки и без дельты черновика.
 */
const costFooterRows: ComputedRef<CostFooterRow[]> = computed<CostFooterRow[]>(() => {
  const saved: CostTotals | null = savedCost.value
  if (saved === null) {
    return []
  }
  const draft: CostTotals | null = draftCost.value
  const delta: PreviewProductBomCostDelta | null = draftDelta.value
  return [
    {
      key: 'material',
      label: 'Материалы',
      dotClass: 'bg-foreground/55',
      saved: saved.materialCost,
      draft: toFooterDraft(draft?.materialCost ?? null, delta?.materialDelta ?? null),
      isLabor: false,
      isTotal: false,
    },
    {
      key: 'logistics',
      label: 'Логистика',
      dotClass: 'bg-warning',
      saved: saved.logisticsCost,
      draft: toFooterDraft(draft?.logisticsCost ?? null, delta?.logisticsDelta ?? null),
      isLabor: false,
      isTotal: false,
    },
    {
      key: 'packaging',
      label: 'Упаковка',
      dotClass: 'bg-success',
      saved: saved.packagingCost,
      draft: toFooterDraft(draft?.packagingCost ?? null, delta?.packagingDelta ?? null),
      isLabor: false,
      isTotal: false,
    },
    {
      key: 'labor',
      label: 'Работа',
      dotClass: 'bg-info',
      saved: saved.laborCost,
      draft: null,
      isLabor: true,
      isTotal: false,
    },
    {
      key: 'total',
      label: 'Итого за единицу',
      dotClass: '',
      saved: saved.totalCost,
      draft: toFooterDraft(draft?.totalCost ?? null, delta?.totalDelta ?? null),
      isLabor: false,
      isTotal: true,
    },
  ]
})

const warningCount = (type: CostWarningType): number =>
  costState.value?.warnings.filter(warning => warning.type === type).length ?? 0

/**
 * Условия полного расчёта по одной строке на каждое. Предупреждения бэкенда — единственный
 * источник: отдельного запроса на готовность нет, а типы предупреждений складываются один к одному.
 */
const costReadiness: ComputedRef<CostReadinessRow[]> = computed<CostReadinessRow[]>(() => {
  const lineCount: number = costState.value?.lines.length ?? 0
  const missingPrices: number = warningCount('MissingComponentPrice') + warningCount('InvalidComponentPriceQuantity')
  const hasBom: boolean = warningCount('MissingBom') === 0
  const hasWorkRate: boolean = warningCount('MissingWorkRate') === 0

  // Без состава проверять цены нечего: строк нет, и предупреждений о ценах бэкенд не выдаёт.
  // Строка «Цены» при пустом составе лишь повторяла бы красный пункт «Состав товара».
  const rows: CostReadinessRow[] = [
    {
      key: 'bom',
      label: 'Состав товара',
      detail: hasBom ? `строк: ${lineCount}` : (isReadingHistory.value ? 'на дату не действовал' : 'не задан'),
      ok: hasBom,
    },
  ]

  if (hasBom) {
    rows.push({
      key: 'prices',
      label: 'Цены компонентов на дату',
      detail: missingPrices === 0 ? 'заданы для всех' : `заданы для ${lineCount - missingPrices} из ${lineCount}`,
      ok: missingPrices === 0,
    })
  }

  rows.push({
    key: 'workRate',
    label: 'Норма выработки и ставка',
    detail: hasWorkRate ? 'заданы' : 'не заданы',
    ok: hasWorkRate,
  })

  return rows
})

const deltaText = (value: number): string => {
  const rounded: number = roundMoney(value)
  return `${rounded > 0 ? '+' : ''}${formatMoney(rounded)}`
}

const loadComposition = async (): Promise<void> => {
  isLoadingBom.value = true
  bomLoadError.value = null
  // Два независимых чтения — состав и расчёт. Расчёт делает сервер и от загруженного в браузере
  // состава не зависит, поэтому ждать его здесь незачем. История единой цифры сюда не входит:
  // она нужна только карточке цифры, и запрос уходит из watch ниже.
  try {
    await Promise.all([loadBom(), loadCost()])
  } catch (error: unknown) {
    // Встроенный блок ошибки вместо toast: у пользователя должна быть кнопка повтора, а не
    // исчезающий тост над пустой таблицей, которая читается как «состав не задан».
    bomLoadError.value = extractErrorMessage(error, 'Не удалось загрузить состав товара')
  } finally {
    isLoadingBom.value = false
  }
}

const retryBomLoad = (): void => {
  if (isReadingHistory.value) {
    void loadHistory(true)
    return
  }
  void loadComposition()
}

/**
 * История единой цифры нужна только её карточке: «действует с», «предыдущее значение». В режиме
 * состава эти данные не показываются, поэтому запрос уходит при первом открытии карточки цифры,
 * а не при каждом открытии таба. После записи источника список обновляет reloadCostBasis.
 */
const areVersionsRequested = ref<boolean>(false)

const ensureVersions = async (): Promise<void> => {
  if (areVersionsRequested.value) {
    return
  }
  areVersionsRequested.value = true
  await loadVersions()
}

watch(isDirectCostMode, (value: boolean) => {
  if (value) {
    void ensureVersions()
  }
}, { immediate: true })

watch(isReadingHistory, (value: boolean) => {
  if (value) {
    void ensureVersions()
  }
}, { immediate: true })


onMounted(() => {
  void loadComposition()
})
</script>

<template>
  <div class="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h2 class="flex items-center gap-2 text-lg font-bold">
          <Boxes class="size-5 text-primary" />
          Состав и себестоимость
        </h2>
        <p class="text-sm text-muted-foreground">
          Материалы, логистика и упаковка, из которых складывается единица товара
        </p>
      </div>

      <div
        v-if="!isCostSourcePending"
        class="flex flex-col items-start gap-1.5 sm:items-end"
      >
        <span class="text-xs text-muted-foreground">Себестоимость считается</span>
        <div class="flex flex-wrap items-center gap-2">
          <CostBasisSwitch
            :model-value="draftBasis"
            :disabled="!canWrite || isSavingCostBasis || isReadingHistory"
            @update:model-value="requestBasis"
          />
          <Badge
            v-if="!canWrite"
            variant="secondary"
          >
            Только просмотр
          </Badge>
        </div>
      </div>
      <div
        v-else
        class="flex flex-col items-start gap-1.5 sm:items-end"
      >
        <Skeleton class="h-4 w-40 rounded-md" />
        <Skeleton class="h-10 w-64 rounded-lg" />
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div
        v-if="!isCostSourcePending && cost"
        class="flex flex-wrap items-center gap-2 text-sm"
      >
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <span
                class="inline-flex cursor-help items-center"
                role="img"
                :aria-label="isCostComplete ? 'Себестоимость заполнена' : 'Себестоимость не заполнена'"
              >
                <CheckCircle2
                  v-if="isCostComplete"
                  class="size-4 text-success"
                />
                <AlertCircle
                  v-else
                  class="size-4 text-warning"
                />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {{ isCostComplete
                ? 'Товар участвует в маржинальной прибыли и ROI'
                : 'Пока расчёт неполный, товар не участвует в маржинальной прибыли и ROI' }}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <span :class="isCostComplete ? 'text-foreground' : 'text-warning'">
          {{ isCostComplete ? 'Расчёт полный' : 'Расчёт неполный' }}
        </span>
        <span
          v-if="isCostComplete"
          class="hidden text-muted-foreground sm:inline"
        >
          · товар участвует в маржинальной прибыли
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Label
          for="cost-as-of"
          class="text-sm text-muted-foreground"
        >Себестоимость на</Label>
        <Input
          id="cost-as-of"
          :key="dateInputKey"
          :model-value="asOfDate"
          type="date"
          class="w-40"
          @update:model-value="onAsOfDateInput"
        />
      </div>
    </div>

    <div
      v-if="isReadingHistory"
      class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm"
      role="status"
    >
      <div class="flex items-start gap-2.5">
        <Calendar class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span>
          Данные на <strong>{{ formatIsoDateOnly(asOfDate) }}</strong> - доступны только для чтения.
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        @click="returnToToday"
      >
        Вернуться к сегодняшней дате
      </Button>
    </div>

    <!-- Одновременно действующие состав и цифра — дефект данных, а не выбор UI -->
    <div
      v-if="hasCostBasisConflict"
      class="flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning/5 px-4 py-3 text-sm"
      role="alert"
    >
      <AlertTriangle class="size-4 shrink-0 text-warning mt-0.5" />
      <span>
        На дату {{ formatIsoDateOnly(asOfDate) }} у товара одновременно заданы состав и единая себестоимость.
        Расчёт помечен как неполный: товар не участвует в маржинальной прибыли и ROI.
        Оставьте один источник — вернитесь к составу или подтвердите цифру.
      </span>
    </div>

    <template v-if="isCostSourcePending">
      <div class="flex flex-col gap-3">
        <Skeleton class="h-64 w-full rounded-lg" />
      </div>
    </template>

    <!-- Себестоимость задана цифрой: разбивки по статьям нет, показываем сумму и прошлую версию -->
    <template v-else-if="isDirectCostMode">
      <div
        v-if="isLoadingCost"
        class="grid gap-4 md:grid-cols-[minmax(0,1fr)_244px]"
      >
        <Skeleton class="h-40 w-full rounded-lg" />
        <div class="flex flex-col gap-3">
          <Skeleton class="h-[74px] w-full rounded-lg" />
          <Skeleton class="h-[74px] w-full rounded-lg" />
        </div>
      </div>

      <DirectCostSummary
        v-else-if="cost"
        v-model="amountText"
        :read-only="!isCostBasisEditable"
        :invalid="Boolean(amountErrorMessage)"
        :invalid-message="amountErrorMessage"
        :version-from="currentVersionFrom"
        :previous-amount="previousCostAmount"
        :previous-from="previousCostFrom"
        :is-draft="hasCostBasisChanges"
        :empty-version-note="directCostEmptyVersionNote"
      />
    </template>

    <template v-else>
      <!--
        Подсказка нужна только когда расчёт неполный. При полном расчёте состояние передаёт
        галочка у заголовка: повторять то же самое текстом под карточками — лишний шум.
      -->
      <div
        v-if="costState && !isCostComplete"
        class="flex flex-col gap-1 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm"
      >
        <div
          v-for="row in costReadiness"
          :key="row.key"
          class="flex items-center gap-2"
        >
          <Check
            v-if="row.ok"
            class="size-4 shrink-0 text-success"
          />
          <X
            v-else
            class="size-4 shrink-0 text-warning"
          />
          <span class="text-foreground">{{ row.label }}</span>
          <span class="ml-auto text-xs text-muted-foreground">{{ row.detail }}</span>
        </div>
      </div>

      <div class="flex flex-col gap-4">
        <div
          v-if="isReadingHistory && !isLoadingHistory && !historyLoadError && historyRows.length === 0"
          class="rounded-lg border border-border bg-muted/20 px-4 py-8 text-center"
        >
          <p class="text-sm font-medium">
            На {{ formatIsoDateOnly(asOfDate) }} состав товара не действовал
          </p>
          <p class="mt-1 text-xs text-muted-foreground">
            Состав появился позже — выберите дату, начиная с которой он действует.
          </p>
        </div>
        <ProductBomLinesEditor
          v-else
          :rows="isReadingHistory ? historyRows : rows"
          :can-write="canWrite && !isReadingHistory"
          :is-loading-bom="isReadingHistory ? isLoadingHistory : isLoadingBom"
          :bom-load-error="isReadingHistory ? historyLoadError : bomLoadError"
          :component-display="isReadingHistory ? historyComponentDisplay : componentDisplay"
          :cost-line-by-component="costLineByComponent"
          :used-component-ids="usedComponentIds"
          :set-row-component="setRowComponent"
          :remember-component="rememberComponent"
          :remove-row="removeRow"
          :add-row="addRow"
          @retry="retryBomLoad"
        >
          <template #footer>
            <tr
              v-for="row in costFooterRows"
              :key="row.key"
              :class="row.isTotal ? 'border-t border-border' : ''"
            >
              <td
                colspan="5"
                class="px-3 text-right text-sm text-muted-foreground"
                :class="row.isTotal ? 'py-2.5 font-semibold text-foreground' : 'py-1.5'"
              >
                <span
                  v-if="!row.isLabor && !row.isTotal"
                  class="mr-2 inline-block size-1.5 rounded-sm align-middle"
                  :class="row.dotClass"
                />
                {{ row.label }}
                <template v-if="row.isLabor">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger as-child>
                        <button
                          type="button"
                          class="ml-1.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
                          aria-label="Как считается работа в себестоимости"
                        >
                          <HelpCircle class="size-4" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent class="max-w-xs">
                        Работа считается из нормы выработки и ставки на дату, состав товара на неё не влияет.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                  <router-link
                    :to="workRatesLink"
                    class="ml-1 inline-flex items-center align-middle text-primary hover:text-primary/80"
                    aria-label="Открыть нормы выработки"
                    title="Нормы выработки"
                  >
                    <ArrowRight class="size-3.5" />
                  </router-link>
                </template>
              </td>
              <td
                class="whitespace-nowrap px-2 text-right"
                :class="row.isTotal ? 'py-2.5' : 'py-1.5'"
              >
                <Badge
                  v-if="row.draft"
                  :variant="deltaPresentation(row.draft.delta).variant"
                  class="gap-1 px-1.5 py-0"
                >
                  <component
                    :is="deltaPresentation(row.draft.delta).icon"
                    class="size-3"
                  />
                  {{ deltaText(row.draft.delta) }}
                </Badge>
                <Spinner
                  v-else-if="isPreviewLoading && row.isTotal"
                  size="sm"
                  class="size-3.5 text-muted-foreground"
                  label="Пересчёт себестоимости"
                />
              </td>
              <td
                class="whitespace-nowrap px-3 text-right tabular-nums"
                :class="row.isTotal ? 'py-2.5 text-[15px] font-bold text-primary' : 'py-1.5 text-sm font-medium'"
              >
                <span
                  v-if="row.draft"
                  :title="`Было ${formatMoney(row.saved)}`"
                >{{ formatMoney(row.draft.amount) }}</span>
                <span v-else>{{ formatMoney(row.saved) }}</span>
              </td>
              <td
                v-if="canWrite"
                class="w-10 px-3"
              />
            </tr>
          </template>
        </ProductBomLinesEditor>
      </div>
    </template>
  </div>
</template>
