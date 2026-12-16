import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useCurrentUser } from './useCurrentUser'
import { currencySymbol as formatCurrencySymbol, formatMoneyWithDecimals } from '@/utils/financeFormat'

/** Валюта учёта по умолчанию — используется, пока данные пользователя не загружены. */
const DEFAULT_CURRENCY = 'RUB'

/**
 * Форматирование денежных сумм в валюте активного тенанта.
 *
 * Значения приходят из API уже в валюте тенанта, поэтому формат привязан к валюте
 * из `/api/me`, а не к константе: иначе тенант с другой валютой увидит чужие символы.
 */
export function useTenantMoney() {
  const { currentUser } = useCurrentUser()

  const currency: ComputedRef<string> = computed<string>(
    () => currentUser.value?.currency || DEFAULT_CURRENCY
  )

  const formatMoney = (value: number): string =>
    formatMoneyWithDecimals(value, currency.value)

  /** Символ валюты для подписей полей: «Сумма, ₽». */
  const currencySymbol: ComputedRef<string> = computed<string>(() =>
    formatCurrencySymbol(currency.value),
  )

  return { formatMoney, currencySymbol, currency }
}
