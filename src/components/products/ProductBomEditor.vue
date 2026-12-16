<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import type { ComputedRef } from 'vue'
import {
  Boxes,
  Calculator,
  RefreshCw,
  ArrowRight,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toast } from 'vue-sonner'
import { bomApi, productCostApi } from '@/services/api'
import type {
  ProductCostResponse,
  CostWarningType,
  PreviewProductBomCostDelta,
  PreviewProductBomCostLine,
  ProductDirectCostVersionDto,
  SetProductCostBasisItem,
} from '@/types/bom'
import { COMPONENT_CATEGORY_LABELS } from '@/types/bom'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { extractErrorMessage } from '@/services/api/errors'
import { useTenantToday } from '@/composables/useTenantToday'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useDraftSection } from '@/composables/usePageDraft'
import { useBomCostPreview } from '@/composables/useBomCostPreview'
import { useProductCostBasis } from '@/composables/useProductCostBasis'
import { useProductBomRows } from '@/composables/useProductBomRows'
import { pickLatestCompositionLines } from '@/utils/costBasis'
import { formatIsoDateOnly } from '@/utils/format'
import { categoryBadgeVariant, deltaPresentation, roundMoney } from '@/utils/bomPresentation'
import CostBasisSwitch from './CostBasisSwitch.vue'
import DirectCostSummary from './DirectCostSummary.vue'
import ProductBomLinesEditor from './ProductBomLinesEditor.vue'

const props = defineProps<{ productId: string; productSku?: string }>()

const { canWrite } = useCurrentUser()
const { formatMoney } = useTenantMoney()

/**
 * Ссылка на норму именно этого товара: страница норм фильтрует по SKU и подсвечивает строку
 * с этим productId. Без контекста пользователь попадал на общий список и искал товар вручную.
 */
const workRatesLink = computed<{ name: string; query: Record<string, string> }>(() => {
  const query: Record<string, string> = { productId: props.productId, status: 'all' }
  const sku: string = (props.productSku ?? '').trim()
  if (sku !== '') {
    // Отдельный ключ, а не `search`: поиск норм теперь живёт в адресе и должен означать
    // только текст в поле поиска, иначе контекст входа смешивался бы с ним.
    query.sku = sku
  }
  return { name: 'product-work-rates', query }
})

// ---------- BOM state ----------

const bom = useProductBomRows(computed<string>(() => props.productId))

const {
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

// ---------- Сохранение ----------

const handleSaveBom = async (): Promise<boolean> => {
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
  isDirty: hasUnsavedChanges,
  save: handleSaveBom,
  discard: resetDraftChanges,
})

// ---------- Cost calculation state ----------

const { todayIso } = useTenantToday()

const today = (): string => todayIso()

const cost = ref<ProductCostResponse | null>(null)
const isLoadingCost = ref<boolean>(true)
const asOfDate = ref<string>(today())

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
})

onUnmounted(() => {
  isUnmounted = true
  costRequestSeq += 1
  cancelCostRequest()
})

// ---------- Источник себестоимости: состав или одна цифра ----------

const versions = ref<ProductDirectCostVersionDto[]>([])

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

/** «Было» для плитки разницы: сумма прошлой версии либо итог по составу. */
const previousCostAmount = computed<number | null>(() => {
  if (previousVersion.value) {
    return previousVersion.value.amountPerUnit
  }
  return cost.value?.totalCost ?? null
})

const previousCostFrom = computed<string | null>(() => previousVersion.value?.validFrom ?? null)

const currentVersionFrom = computed<string | null>(() => versionInForce.value?.validFrom ?? null)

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
 * Передаём черновик только при реальных правках: иначе каждая загрузка состава с сервера
 * запускала бы лишний расчёт с тем же составом. В режиме одной цифры расчёт по составу не нужен.
 * Пока переключение на состав не сохранено, предпросмотр всё равно выполняется: запрос несёт
 * явный базис «по составу», иначе сервер отказывал бы, пока на дату действует цифра.
 */
const previewDraftLines = computed<PreviewProductBomCostLine[] | null>(() =>
  !isDirectCostMode.value && hasUnsavedChanges.value ? draftLines.value : null,
)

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
  () => hasUnsavedChanges.value && hasPreview.value,
)

const draftCost: ComputedRef<ProductCostResponse | null> = computed<ProductCostResponse | null>(
  () => (isDraftPreviewActive.value ? preview.value : null),
)

const draftDelta: ComputedRef<PreviewProductBomCostDelta | null> = computed<PreviewProductBomCostDelta | null>(
  () => (isDraftPreviewActive.value ? delta.value : null),
)

/**
 * Полоса «стало» появляется только тогда, когда ей есть что показать: идёт пересчёт или уже есть
 * расчёт черновика. В остальных случаях под плиткой пусто — пояснять пользователю, почему расчёта
 * нет, не нужно, строки состава перед ним.
 */
const showDraftCostStrip: ComputedRef<boolean> = computed<boolean>(
  () => hasUnsavedChanges.value
    && (isPreviewLoading.value || (draftCost.value !== null && draftDelta.value !== null)),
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
  const quantitiesValid: boolean = warningCount('InvalidQuantity') === 0

  return [
    {
      key: 'bom',
      label: 'Состав товара',
      detail: hasBom ? `строк: ${lineCount}` : 'не задан',
      ok: hasBom,
    },
    {
      key: 'prices',
      label: 'Цены компонентов на дату',
      detail: lineCount === 0
        ? '—'
        : missingPrices === 0
          ? 'заданы для всех'
          : `заданы для ${lineCount - missingPrices} из ${lineCount}`,
      ok: lineCount > 0 && missingPrices === 0,
    },
    {
      key: 'workRate',
      label: 'Норма выработки и ставка',
      detail: hasWorkRate ? 'заданы' : 'не заданы',
      ok: hasWorkRate,
    },
    {
      key: 'quantities',
      label: 'Количества в составе и ценах',
      detail: quantitiesValid ? 'корректны' : 'некорректны',
      ok: quantitiesValid,
    },
  ]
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


onMounted(() => {
  void loadComposition()
})
</script>

<template>
  <div class="flex flex-col gap-6 rounded-xl border border-border bg-card p-6">
    <!-- Заголовок секции -->
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-1">
        <h2 class="text-lg font-bold flex items-center gap-2">
          <Boxes class="size-5 text-primary" />
          Состав и себестоимость
        </h2>
        <p class="text-sm text-muted-foreground">
          Материалы, логистика и упаковка, из которых складывается единица товара
        </p>
      </div>
    </div>

    <!-- Источник себестоимости: переключается там же, где читается -->
    <div
      v-if="!isCostSourcePending"
      class="flex flex-wrap items-center gap-3"
    >
      <span class="text-sm font-medium">Себестоимость считается</span>
      <CostBasisSwitch
        :model-value="draftBasis"
        :disabled="!canWrite || isSavingCostBasis"
        @update:model-value="requestBasis"
      />
      <Badge
        v-if="!canWrite"
        variant="secondary"
      >
        Только просмотр
      </Badge>
    </div>

    <!-- Место переключателя, пока расчёт не сказал, какой источник действует -->
    <div
      v-else
      class="flex flex-wrap items-center gap-3"
    >
      <Skeleton class="h-5 w-44 rounded-md" />
      <Skeleton class="h-10 w-64 rounded-lg" />
    </div>

    <div class="border-t border-border" />

    <div
      v-if="!isCostSourcePending && !isDirectCostMode"
      class="flex flex-col gap-4"
    >
      <ProductBomLinesEditor
        :rows="rows"
        :can-write="canWrite"
        :is-loading-bom="isLoadingBom"
        :bom-load-error="bomLoadError"
        :component-display="componentDisplay"
        :used-component-ids="usedComponentIds"
        :set-row-component="setRowComponent"
        :remember-component="rememberComponent"
        :remove-row="removeRow"
        :add-row="addRow"
        @retry="loadComposition"
      />
    </div>

    <div
      v-if="!isCostSourcePending && !isDirectCostMode"
      class="border-t border-border"
    />

    <!-- Себестоимость -->
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-base font-semibold flex items-center gap-2">
          <Calculator class="size-4 text-primary" />
          Себестоимость на дату
          <TooltipProvider v-if="cost">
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
        </h3>
        <div class="flex items-center gap-2">
          <Label
            for="cost-as-of"
            class="text-sm text-muted-foreground"
          >Дата расчёта</Label>
          <Input
            id="cost-as-of"
            v-model="asOfDate"
            type="date"
            class="w-40"
          />
          <Button
            variant="ghost"
            size="icon"
            class="size-9"
            :disabled="isLoadingCost"
            aria-label="Обновить"
            @click="loadCost"
          >
            <RefreshCw
              class="size-4"
              :class="{ 'animate-spin': isLoadingCost }"
            />
          </Button>
        </div>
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

      <!-- Скелетоны повторяют то, что появится: в режиме цифры плиток по статьям нет -->
      <div
        v-if="isCostSourcePending"
        class="flex flex-col gap-3"
      >
        <Skeleton class="h-40 w-full rounded-lg" />
        <Skeleton class="h-20 w-full rounded-lg" />
      </div>

      <div
        v-else-if="isLoadingCost && isDirectCostMode"
        class="grid gap-4 md:grid-cols-[minmax(0,1fr)_244px]"
      >
        <Skeleton class="h-40 w-full rounded-lg" />
        <div class="flex flex-col gap-3">
          <Skeleton class="h-[74px] w-full rounded-lg" />
          <Skeleton class="h-[74px] w-full rounded-lg" />
        </div>
      </div>

      <div
        v-else-if="isLoadingCost"
        class="grid grid-cols-2 md:grid-cols-5 gap-3"
      >
        <Skeleton
          v-for="n in 5"
          :key="n"
          class="h-20 w-full rounded-lg"
        />
      </div>

      <template v-else-if="cost">
        <!-- Себестоимость задана цифрой: разбивки по статьям нет, показываем сумму и прошлую версию -->
        <DirectCostSummary
          v-if="isDirectCostMode"
          v-model="amountText"
          :read-only="!isCostBasisEditable"
          :invalid="Boolean(amountErrorMessage)"
          :invalid-message="amountErrorMessage"
          :version-from="currentVersionFrom"
          :previous-amount="previousCostAmount"
          :previous-from="previousCostFrom"
          :is-draft="hasCostBasisChanges"
        />

        <!--
          Подсказка нужна только когда расчёт неполный. При полном расчёте состояние передаёт
          галочка у заголовка: повторять то же самое текстом под карточками — лишний шум.
        -->
        <div
          v-if="!isDirectCostMode && costState && !isCostComplete"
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

        <!-- Карточки по статьям затрат: «было» видно всегда, «стало» — только при несохранённом черновике -->
        <div
          v-if="!isDirectCostMode && savedCost"
          class="grid grid-cols-2 md:grid-cols-5 gap-3"
        >
          <!-- Материалы -->
          <div class="rounded-lg border border-border bg-background p-3 flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">Материалы</span>
            <span class="text-base font-semibold tabular-nums">{{ formatMoney(savedCost.materialCost) }}</span>
            <div
              v-if="showDraftCostStrip"
              class="mt-1 pt-2 border-t border-border/60"
            >
              <span
                v-if="isPreviewLoading"
                class="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Spinner class="size-3" />
                Пересчёт…
              </span>
              <div
                v-else-if="draftCost && draftDelta"
                class="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <ArrowRight class="size-3 text-muted-foreground" />
                <span class="font-medium tabular-nums">{{ formatMoney(draftCost.materialCost) }}</span>
                <Badge
                  :variant="deltaPresentation(draftDelta.materialDelta).variant"
                  class="gap-1"
                >
                  <component
                    :is="deltaPresentation(draftDelta.materialDelta).icon"
                    class="size-3"
                  />
                  {{ deltaText(draftDelta.materialDelta) }}
                </Badge>
              </div>
            </div>
          </div>
          <!-- Логистика -->
          <div class="rounded-lg border border-border bg-background p-3 flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">Логистика</span>
            <span class="text-base font-semibold tabular-nums">{{ formatMoney(savedCost.logisticsCost) }}</span>
            <div
              v-if="showDraftCostStrip"
              class="mt-1 pt-2 border-t border-border/60"
            >
              <span
                v-if="isPreviewLoading"
                class="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Spinner class="size-3" />
                Пересчёт…
              </span>
              <div
                v-else-if="draftCost && draftDelta"
                class="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <ArrowRight class="size-3 text-muted-foreground" />
                <span class="font-medium tabular-nums">{{ formatMoney(draftCost.logisticsCost) }}</span>
                <Badge
                  :variant="deltaPresentation(draftDelta.logisticsDelta).variant"
                  class="gap-1"
                >
                  <component
                    :is="deltaPresentation(draftDelta.logisticsDelta).icon"
                    class="size-3"
                  />
                  {{ deltaText(draftDelta.logisticsDelta) }}
                </Badge>
              </div>
            </div>
          </div>
          <!-- Упаковка -->
          <div class="rounded-lg border border-border bg-background p-3 flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">Упаковка</span>
            <span class="text-base font-semibold tabular-nums">{{ formatMoney(savedCost.packagingCost) }}</span>
            <div
              v-if="showDraftCostStrip"
              class="mt-1 pt-2 border-t border-border/60"
            >
              <span
                v-if="isPreviewLoading"
                class="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Spinner class="size-3" />
                Пересчёт…
              </span>
              <div
                v-else-if="draftCost && draftDelta"
                class="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <ArrowRight class="size-3 text-muted-foreground" />
                <span class="font-medium tabular-nums">{{ formatMoney(draftCost.packagingCost) }}</span>
                <Badge
                  :variant="deltaPresentation(draftDelta.packagingDelta).variant"
                  class="gap-1"
                >
                  <component
                    :is="deltaPresentation(draftDelta.packagingDelta).icon"
                    class="size-3"
                  />
                  {{ deltaText(draftDelta.packagingDelta) }}
                </Badge>
              </div>
            </div>
          </div>
          <!-- Работа: дельта не показываем, состав на неё не влияет -->
          <div class="rounded-lg border border-border bg-background p-3 flex flex-col gap-1">
            <span class="text-xs text-muted-foreground">Работа</span>
            <span class="text-base font-semibold tabular-nums">{{ formatMoney(savedCost.laborCost) }}</span>
            <div class="mt-1 pt-2 border-t border-border/60 flex flex-row items-center gap-1">
              <span class="text-xs text-muted-foreground">Из</span>
              <router-link
                :to="workRatesLink"
                class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                нормы выработки
                <ArrowRight class="size-3" />
              </router-link>
            </div>
          </div>

          <!-- Итого -->
          <div
            class="rounded-lg border p-3 flex flex-col gap-1"
            :class="hasUnsavedChanges
              ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
              : 'border-primary/40 bg-primary/5'"
          >
            <span class="text-xs text-muted-foreground">Итого</span>
            <span class="text-base font-bold tabular-nums text-primary">{{ formatMoney(savedCost.totalCost) }}</span>
            <div
              v-if="showDraftCostStrip"
              class="mt-1 pt-2 border-t border-primary/20"
            >
              <span
                v-if="isPreviewLoading"
                class="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Spinner class="size-3" />
                Пересчёт…
              </span>
              <div
                v-else-if="draftCost && draftDelta"
                class="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <ArrowRight class="size-3 text-muted-foreground" />
                <span class="font-semibold tabular-nums">{{ formatMoney(draftCost.totalCost) }}</span>
                <Badge
                  :variant="deltaPresentation(draftDelta.totalDelta).variant"
                  class="gap-1"
                >
                  <component
                    :is="deltaPresentation(draftDelta.totalDelta).icon"
                    class="size-3"
                  />
                  {{ deltaText(draftDelta.totalDelta) }}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <!-- Детализация по строкам состава -->
        <div
          v-if="!isDirectCostMode && cost.lines.length > 0"
          class="rounded-lg border border-border overflow-hidden"
        >
          <Table>
            <TableHeader>
              <TableRow class="border-b border-border">
                <TableHead>Компонент</TableHead>
                <TableHead>Категория</TableHead>
                <TableHead class="text-right">
                  Количество
                </TableHead>
                <TableHead class="text-right">
                  Цена
                </TableHead>
                <TableHead class="text-right">
                  Сумма
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="line in cost.lines"
                :key="line.componentId"
                class="hover:bg-muted/40 transition-colors"
              >
                <TableCell class="font-medium">
                  {{ line.componentName }}
                </TableCell>
                <TableCell>
                  <Badge :variant="categoryBadgeVariant[line.category]">
                    {{ COMPONENT_CATEGORY_LABELS[line.category] }}
                  </Badge>
                </TableCell>
                <TableCell class="text-right tabular-nums">
                  {{ line.quantity }}
                </TableCell>
                <TableCell class="text-right tabular-nums">
                  {{ formatMoney(line.pricePerUnit) }}
                </TableCell>
                <TableCell class="text-right tabular-nums font-medium">
                  {{ formatMoney(line.lineTotal) }}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </template>
    </div>
  </div>
</template>
