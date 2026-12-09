import { computed, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { productCostApi } from '@/services/api'
import type { CostBasis, ProductCostResponse, ProductDirectCostVersionDto, SetProductCostBasisItem } from '@/types/bom'
import { formatAmountInput, hasBasisConflict, previousVersionBefore, roundMoney, validateDirectCostAmount, versionInForceAt } from '@/utils/costBasis'
import type { AmountValidation } from '@/utils/costBasis'

export interface CostBasisNotifier {
  success: (message: string) => void
  error: (message: string) => void
}

export interface SwitchConsequence {
  title: string
  text: string
  confirm: string
}

export interface UseProductCostBasisOptions {
  productId: Readonly<Ref<string>>
  cost: Readonly<Ref<ProductCostResponse | null>>
  asOfDate: Readonly<Ref<string>>
  /** Сегодняшняя дата тенанта: переключение всегда действует с неё. */
  todayIso: () => string
  canWrite: Readonly<Ref<boolean>>
  versions: Readonly<Ref<ProductDirectCostVersionDto[]>>
  /** Перечитывает расчёт, состав и версии после успешной записи. */
  reload: () => Promise<void>
  /** Состав для возврата к покомпонентному расчёту (из истории). */
  loadCompositionForReturn: () => Promise<SetProductCostBasisItem[]>
  formatMoney: (value: number) => string
  notify?: CostBasisNotifier
}

export interface UseProductCostBasisResult {
  draftBasis: Ref<CostBasis>
  amountText: Ref<string>
  pendingSwitch: Ref<CostBasis | null>
  touched: Ref<boolean>
  isSaving: Ref<boolean>
  basisInForce: ComputedRef<CostBasis>
  isDirectCostMode: ComputedRef<boolean>
  isEditable: ComputedRef<boolean>
  isConflict: ComputedRef<boolean>
  isDirty: ComputedRef<boolean>
  amountValidation: ComputedRef<AmountValidation>
  amountError: ComputedRef<string>
  versionInForce: ComputedRef<ProductDirectCostVersionDto | null>
  previousVersion: ComputedRef<ProductDirectCostVersionDto | null>
  switchConsequence: ComputedRef<SwitchConsequence>
  requestBasis: (next: CostBasis) => void
  confirmSwitch: () => void
  cancelSwitch: () => void
  resetDraft: () => void
  save: () => Promise<boolean>
}

const READABLE_DATE = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatReadableDate(isoDate: string): string {
  const parts: string[] = isoDate.split('-')
  return READABLE_DATE.format(new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))))
}

/**
 * Состояние выбора источника себестоимости и запись переключения.
 *
 * Переключение — не мгновенное действие: оно сначала показывает последствие
 * и только затем меняет черновик, а запись уходит отдельным вызовом setBasis.
 * Цифра, введённая при переключении, стартует с суммы по составу — обычно
 * пользователь знает её именно в этом размере.
 */
export function useProductCostBasis(options: UseProductCostBasisOptions): UseProductCostBasisResult {
  const draftBasis: Ref<CostBasis> = ref<CostBasis>('Components')
  const amountText: Ref<string> = ref<string>('')
  const pendingSwitch: Ref<CostBasis | null> = ref<CostBasis | null>(null)
  const touched: Ref<boolean> = ref<boolean>(false)
  const isSaving: Ref<boolean> = ref<boolean>(false)

  const basisInForce: ComputedRef<CostBasis> = computed<CostBasis>(
    () => options.cost.value?.basis ?? 'Components',
  )

  const isDirectCostMode: ComputedRef<boolean> = computed<boolean>(
    () => draftBasis.value === 'DirectCost',
  )

  const isEditable: ComputedRef<boolean> = computed<boolean>(
    () => options.canWrite.value && options.asOfDate.value === options.todayIso() && !isSaving.value,
  )

  const isConflict: ComputedRef<boolean> = computed<boolean>(
    () => hasBasisConflict(options.cost.value?.warnings ?? []),
  )

  const amountValidation: ComputedRef<AmountValidation> = computed<AmountValidation>(
    () => validateDirectCostAmount(amountText.value),
  )

  const amountError: ComputedRef<string> = computed<string>(
    () => (touched.value && !amountValidation.value.ok ? amountValidation.value.message : ''),
  )

  /** Сумма, которая сейчас записана: цифра в режиме цифры, иначе итог по составу. */
  const savedAmount = (): number => {
    const cost: ProductCostResponse | null = options.cost.value
    if (cost === null) {
      return 0
    }
    return cost.basis === 'DirectCost' ? cost.directCost : cost.totalCost
  }

  const isDirty: ComputedRef<boolean> = computed<boolean>(() => {
    if (options.cost.value === null) {
      return false
    }
    if (draftBasis.value !== basisInForce.value) {
      return true
    }
    if (draftBasis.value !== 'DirectCost') {
      return false
    }
    if (!amountValidation.value.ok) {
      return true
    }
    return roundMoney(amountValidation.value.value ?? 0) !== roundMoney(savedAmount())
  })

  const versionInForce: ComputedRef<ProductDirectCostVersionDto | null> = computed<
    ProductDirectCostVersionDto | null
  >(() => versionInForceAt(options.versions.value, options.asOfDate.value))

  const previousVersion: ComputedRef<ProductDirectCostVersionDto | null> = computed<
    ProductDirectCostVersionDto | null
  >(() => {
    const inForce: ProductDirectCostVersionDto | null = versionInForce.value
    return previousVersionBefore(options.versions.value, inForce?.validFrom ?? options.todayIso())
  })

  const switchConsequence: ComputedRef<SwitchConsequence> = computed<SwitchConsequence>(() => {
    const today: string = formatReadableDate(options.todayIso())

    if (pendingSwitch.value === 'DirectCost') {
      return {
        title: `Перейти на одну цифру с ${today}?`,
        text: 'Состав останется у товара, но с этой даты перестанет участвовать в расчёте.',
        confirm: 'Перейти на цифру',
      }
    }

    const currentFigure: string = options.formatMoney(options.cost.value?.directCost ?? 0)
    return {
      title: `Вернуться к составу с ${today}?`,
      text: `Сейчас действует цифра ${currentFigure}; с этой даты расчёт пойдёт по составу и норме выработки.`,
      confirm: 'Вернуться к составу',
    }
  })

  /**
   * Сумма для поля ввода. Ноль показывается пустым полем: это состояние «ещё не задано», а в
   * «0,00» набранные цифры дописываются к нулю вместо того, чтобы его заменить.
   */
  const amountInputText = (value: number): string => {
    const amount: number = roundMoney(value)
    return amount === 0 ? '' : formatAmountInput(amount)
  }

  /**
   * Черновик привязан к загруженному расчёту: после перезагрузки (сохранение,
   * смена даты расчёта) поля показывают то, что действительно записано.
   */
  const syncFromCost = (): void => {
    const cost: ProductCostResponse | null = options.cost.value
    payloadReset(cost?.basis ?? 'Components', amountInputText(savedAmount()))
  }

  const payloadReset = (basis: CostBasis, amount: string): void => {
    draftBasis.value = basis
    amountText.value = amount
    pendingSwitch.value = null
    touched.value = false
  }

  watch(options.cost, syncFromCost, { immediate: true })
  watch(options.asOfDate, syncFromCost)

  const requestBasis = (next: CostBasis): void => {
    if (next === draftBasis.value) {
      return
    }
    if (next === basisInForce.value) {
      // Возврат к записанному источнику — это отмена черновика, а не переключение.
      syncFromCost()
      return
    }
    pendingSwitch.value = next
  }

  const confirmSwitch = (): void => {
    const next: CostBasis | null = pendingSwitch.value
    pendingSwitch.value = null
    if (next === null) {
      return
    }

    draftBasis.value = next
    touched.value = false
    if (next === 'DirectCost') {
      amountText.value = amountInputText(options.cost.value?.totalCost ?? 0)
    }
  }

  const cancelSwitch = (): void => {
    pendingSwitch.value = null
  }

  const resetDraft = (): void => {
    syncFromCost()
  }

  const save = async (): Promise<boolean> => {
    touched.value = true
    if (isSaving.value) {
      return false
    }
    if (draftBasis.value === 'DirectCost' && !amountValidation.value.ok) {
      return false
    }

    isSaving.value = true
    try {
      if (draftBasis.value === 'DirectCost') {
        await productCostApi.setBasis(options.productId.value, {
          basis: 'DirectCost',
          directCostPerUnit: amountValidation.value.value ?? 0,
        })
        options.notify?.success('Себестоимость задана одной цифрой')
      } else {
        const lines: SetProductCostBasisItem[] = await options.loadCompositionForReturn()
        if (lines.length === 0) {
          // Бэкенд ответит 422: расчёт по составу без состава невозможен.
          options.notify?.error('Для расчёта по составу нужен состав товара')
          return false
        }
        await productCostApi.setBasis(options.productId.value, { basis: 'Components', lines })
        options.notify?.success('Себестоимость снова считается по составу')
      }

      await options.reload()
      return true
    } catch {
      options.notify?.error('Не удалось переключить источник себестоимости')
      return false
    } finally {
      isSaving.value = false
    }
  }

  return {
    draftBasis,
    amountText,
    pendingSwitch,
    touched,
    isSaving,
    basisInForce,
    isDirectCostMode,
    isEditable,
    isConflict,
    isDirty,
    amountValidation,
    amountError,
    versionInForce,
    previousVersion,
    switchConsequence,
    requestBasis,
    confirmSwitch,
    cancelSwitch,
    resetDraft,
    save,
  }
}
