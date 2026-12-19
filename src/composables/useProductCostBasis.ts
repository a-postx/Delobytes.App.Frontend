import { computed, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { productCostApi } from '@/services/api'
import type { CostBasis, ProductCostResponse, ProductDirectCostVersionDto, SetProductCostBasisItem } from '@/types/bom'
import { formatAmountInput, hasBasisConflict, previousVersionBefore, roundMoney, validateDirectCostAmount, versionInForceAt } from '@/utils/costBasis'
import type { AmountValidation } from '@/utils/costBasis'

export interface CostBasisNotifier {
  error: (message: string) => void
}

export interface UseProductCostBasisOptions {
  productId: Readonly<Ref<string>>
  cost: Readonly<Ref<ProductCostResponse | null>>
  asOfDate: Readonly<Ref<string>>
  /** Сегодняшняя дата тенанта: переключение всегда действует с неё. */
  todayIso: () => string
  canWrite: Readonly<Ref<boolean>>
  versions: Readonly<Ref<ProductDirectCostVersionDto[]>>
  /**
   * Режим, который показывается на исторической дате до появления первого источника.
   * Это режим самой ранней записи истории товара; null — источников не было никогда.
   */
  historicalFallbackBasis?: Readonly<Ref<CostBasis | null>>
  /** Перечитывает расчёт, состав и версии после успешной записи. */
  reload: () => Promise<void>
  /** Состав для возврата к покомпонентному расчёту (из истории). */
  loadCompositionForReturn: () => Promise<SetProductCostBasisItem[]>
  notify?: CostBasisNotifier
}

export interface UseProductCostBasisResult {
  draftBasis: Ref<CostBasis>
  amountText: Ref<string>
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
  requestBasis: (next: CostBasis) => void
  resetDraft: () => void
  save: () => Promise<boolean>
}

/**
 * Состояние выбора источника себестоимости и запись переключения.
 *
 * Переключение — обычное изменение черновика, как и правка суммы: оно сразу меняет черновик,
 * а запись уходит отдельным вызовом setBasis из общего сохранения раздела. Цифра стартует с
 * суммы по составу — обычно пользователь знает её именно в этом размере.
 */
export function useProductCostBasis(options: UseProductCostBasisOptions): UseProductCostBasisResult {
  const draftBasis: Ref<CostBasis> = ref<CostBasis>('Components')
  const amountText: Ref<string> = ref<string>('')
  const touched: Ref<boolean> = ref<boolean>(false)
  const isSaving: Ref<boolean> = ref<boolean>(false)

  const basisInForce: ComputedRef<CostBasis> = computed<CostBasis>(
    () => options.cost.value?.basis ?? 'Components',
  )

  /**
   * Есть ли у товара себестоимость, которую видно пользователю: записанная цифра либо
   * покомпонентный расчёт с ненулевым итогом. Причины неполноты расчёта на это не влияют.
   */
  const hasCostSource: ComputedRef<boolean> = computed<boolean>(() => {
    const cost: ProductCostResponse | null = options.cost.value
    if (cost === null) {
      return false
    }
    return cost.basis === 'DirectCost' || cost.totalCost > 0
  })

  const hasMissingBom: ComputedRef<boolean> = computed<boolean>(
    () => (options.cost.value?.warnings ?? []).some(warning => warning.type === 'MissingBom'),
  )

  /**
   * Источник по умолчанию: у товара без себестоимости на сегодня сразу открывается ввод цифры.
   * На прошлую дату без действующего источника показывается режим самой ранней записи истории:
   * до первой записи товар ещё не имел источника, но переключать режим вглубь истории нельзя.
   */
  const defaultDraftBasis = (): CostBasis => {
    const cost: ProductCostResponse | null = options.cost.value
    if (cost === null) {
      return 'Components'
    }
    if (cost.basis === 'DirectCost') {
      return 'DirectCost'
    }
    if (!isToday.value) {
      if (hasMissingBom.value) {
        return options.historicalFallbackBasis?.value ?? 'Components'
      }
      return 'Components'
    }
    return hasCostSource.value ? 'Components' : 'DirectCost'
  }

  const isToday: ComputedRef<boolean> = computed<boolean>(
    () => options.asOfDate.value === options.todayIso(),
  )

  const isDirectCostMode: ComputedRef<boolean> = computed<boolean>(
    () => draftBasis.value === 'DirectCost',
  )

  const isEditable: ComputedRef<boolean> = computed<boolean>(
    () => options.canWrite.value && isToday.value && !isSaving.value,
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
  const savedAmount = (basis: CostBasis = draftBasis.value): number => {
    const cost: ProductCostResponse | null = options.cost.value
    if (cost === null) {
      return 0
    }
    if (cost.basis === 'DirectCost') {
      return cost.directCost
    }
    // До появления первой цифры на прошлой дате показывать нечего: итог по составу здесь
    // относится к другому режиму и не должен подставляться в поле единой себестоимости.
    if (!isToday.value && basis === 'DirectCost') {
      return 0
    }
    return cost.totalCost
  }

  const isDirty: ComputedRef<boolean> = computed<boolean>(() => {
    if (options.cost.value === null || !isToday.value) {
      return false
    }

    const basisChanged: boolean = draftBasis.value !== basisInForce.value

    if (!basisChanged && draftBasis.value !== 'DirectCost') {
      return false
    }

    if (draftBasis.value === 'DirectCost') {
      if (amountText.value.trim() === '') {
        // Очищенная записанная цифра — изменение, пустое поле у незаполненной — нет.
        return roundMoney(savedAmount()) !== 0
      }
      if (!amountValidation.value.ok) {
        return true
      }
      if (roundMoney(amountValidation.value.value ?? 0) !== roundMoney(savedAmount())) {
        return true
      }
    }

    // У товара без источника вариант по умолчанию — не решение пользователя.
    return basisChanged && hasCostSource.value
  })

  const versionInForce: ComputedRef<ProductDirectCostVersionDto | null> = computed<
    ProductDirectCostVersionDto | null
  >(() => versionInForceAt(options.versions.value, options.asOfDate.value))

  const previousVersion: ComputedRef<ProductDirectCostVersionDto | null> = computed<
    ProductDirectCostVersionDto | null
  >(() => {
    const inForce: ProductDirectCostVersionDto | null = versionInForce.value
    return previousVersionBefore(options.versions.value, inForce?.validFrom ?? options.asOfDate.value)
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
    const nextBasis: CostBasis = defaultDraftBasis()
    payloadReset(nextBasis, amountInputText(savedAmount(nextBasis)))
  }

  const payloadReset = (basis: CostBasis, amount: string): void => {
    draftBasis.value = basis
    amountText.value = amount
    touched.value = false
  }

  watch(options.cost, syncFromCost, { immediate: true })
  watch(options.asOfDate, syncFromCost)

  const historicalFallbackBasis = options.historicalFallbackBasis
  if (historicalFallbackBasis) {
    watch(historicalFallbackBasis, () => {
      if (!isToday.value) {
        syncFromCost()
      }
    })
  }

  const requestBasis = (next: CostBasis): void => {
    if (!isEditable.value || next === draftBasis.value) {
      return
    }
    if (next === basisInForce.value && hasCostSource.value) {
      // Возврат к записанному источнику — это отмена черновика, а не переключение.
      syncFromCost()
      return
    }
    draftBasis.value = next
    touched.value = false
    if (next === 'DirectCost') {
      amountText.value = amountInputText(options.cost.value?.totalCost ?? 0)
    }
  }

  const resetDraft = (): void => {
    syncFromCost()
  }

  const save = async (): Promise<boolean> => {
    if (!isToday.value) {
      return false
    }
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
      } else {
        const lines: SetProductCostBasisItem[] = await options.loadCompositionForReturn()
        if (lines.length === 0) {
          // Бэкенд ответит 422: расчёт по составу без состава невозможен.
          options.notify?.error('Для расчёта по составу нужен состав товара')
          return false
        }
        await productCostApi.setBasis(options.productId.value, { basis: 'Components', lines })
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
    requestBasis,
    resetDraft,
    save,
  }
}
