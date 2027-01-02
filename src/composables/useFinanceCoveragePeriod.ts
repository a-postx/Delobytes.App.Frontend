import type { ComputedRef } from 'vue'
import type { CoverageView } from '@/components/finance/overview/overviewModel'
import type { FinanceFilters } from '@/composables/useFinanceFilters'

export interface FinanceCoveragePeriod {
  applyCoveredPeriod: () => void
}

/**
 * Applies the period the feed actually covers: narrows the current range to its first day and
 * the last covered day, when the banner asks for it.
 */
export function useFinanceCoveragePeriod(
  filters: FinanceFilters,
  coverage: ComputedRef<CoverageView | null>,
): FinanceCoveragePeriod {
  function applyCoveredPeriod(): void {
    const through: string | null | undefined = coverage.value?.coveredThrough
    const from: string = filters.currentRange.value.from

    if (!through || through < from) {
      return
    }

    filters.setCustomRange({ from, to: through })
  }

  return { applyCoveredPeriod }
}
