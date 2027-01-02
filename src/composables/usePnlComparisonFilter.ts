import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import type { FinanceRange } from '@/utils/financePeriod'
import { addMonths } from '@/utils/financePeriod'
import { queryValue } from '@/utils/routeQuery'
import { formatShortRangeLabel } from '@/utils/financeFormat'

export type PnlComparisonMode = 'prev' | 'year' | 'custom'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function parseRange(from: string | null, to: string | null): FinanceRange | null {
  if (
    from === null ||
    to === null ||
    !ISO_DATE_PATTERN.test(from) ||
    !ISO_DATE_PATTERN.test(to) ||
    from > to
  ) {
    return null
  }

  return { from, to }
}

function shiftYear(range: FinanceRange): FinanceRange {
  return {
    from: addMonths(range.from, -12),
    to: addMonths(range.to, -12),
  }
}

export interface PnlComparisonFilter {
  mode: ComputedRef<PnlComparisonMode>
  range: ComputedRef<FinanceRange>
  label: ComputedRef<string>
  previousLabel: ComputedRef<string>
  yearLabel: ComputedRef<string>
  setMode: (next: PnlComparisonMode) => void
  setCustomRange: (customRange: FinanceRange) => void
}

/**
 * Comparison period of the P&L statement. The URL is the single source of truth for the mode
 * (`compare=prev|year|custom`); `prev` stays the default and writes no parameters. The current
 * period and channel come from `useFinanceFilters`, so changing them keeps the chosen mode.
 */
export function usePnlComparisonFilter(filters: FinanceFilters): PnlComparisonFilter {
  const route = useRoute()
  const router = useRouter()

  const customOverride: ComputedRef<FinanceRange | null> = computed<FinanceRange | null>(() =>
    parseRange(queryValue(route.query.compareFrom), queryValue(route.query.compareTo)),
  )

  const mode: ComputedRef<PnlComparisonMode> = computed<PnlComparisonMode>(() => {
    const raw: string | null = queryValue(route.query.compare)
    if (raw === 'year') {
      return 'year'
    }
    if (raw === 'custom' && customOverride.value !== null) {
      return 'custom'
    }
    return 'prev'
  })

  const yearRange: ComputedRef<FinanceRange> = computed<FinanceRange>(() =>
    shiftYear(filters.currentRange.value),
  )

  const range: ComputedRef<FinanceRange> = computed<FinanceRange>(() => {
    if (mode.value === 'year') {
      return yearRange.value
    }
    if (mode.value === 'custom' && customOverride.value !== null) {
      return customOverride.value
    }
    return filters.comparisonRange.value
  })

  const label: ComputedRef<string> = computed<string>(() =>
    formatShortRangeLabel(range.value.from, range.value.to),
  )

  const previousLabel: ComputedRef<string> = computed<string>(() =>
    formatShortRangeLabel(filters.comparisonRange.value.from, filters.comparisonRange.value.to),
  )

  const yearLabel: ComputedRef<string> = computed<string>(() =>
    formatShortRangeLabel(yearRange.value.from, yearRange.value.to),
  )

  function replaceComparisonQuery(
    nextMode: PnlComparisonMode,
    customRange: FinanceRange | null,
  ): void {
    const query: Record<string, string> = {}

    for (const [key, value] of Object.entries(route.query)) {
      if (
        typeof value === 'string' &&
        value.length > 0 &&
        key !== 'compare' &&
        key !== 'compareFrom' &&
        key !== 'compareTo'
      ) {
        query[key] = value
      }
    }

    if (nextMode !== 'prev') {
      query.compare = nextMode
    }

    if (nextMode === 'custom' && customRange !== null) {
      query.compareFrom = customRange.from
      query.compareTo = customRange.to
    }

    void router.replace({ query })
  }

  function setMode(next: PnlComparisonMode): void {
    if (next === 'custom') {
      replaceComparisonQuery('custom', range.value)
      return
    }

    replaceComparisonQuery(next, null)
  }

  function setCustomRange(customRange: FinanceRange): void {
    if (customRange.from > customRange.to) {
      return
    }

    replaceComparisonQuery('custom', customRange)
  }

  return {
    mode,
    range,
    label,
    previousLabel,
    yearLabel,
    setMode,
    setCustomRange,
  }
}
