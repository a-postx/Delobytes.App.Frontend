import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import type { Ref } from 'vue'
import type { FinanceFilters } from '@/composables/useFinanceFilters'
import { usePnlComparisonFilter } from '@/composables/usePnlComparisonFilter'
import type { FinancePeriodPreset, FinanceRange } from '@/utils/financePeriod'

const routerMock = vi.hoisted(() => ({
  route: { query: {} as Record<string, unknown> },
  replace: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => routerMock.route,
  useRouter: () => ({ replace: routerMock.replace }),
}))

const OCTOBER: FinanceRange = { from: '2026-10-01', to: '2026-10-31' }
const SEPTEMBER: FinanceRange = { from: '2026-09-01', to: '2026-09-30' }

function makeFilters(
  currentRange: Ref<FinanceRange>,
  comparisonRange: Ref<FinanceRange>,
): FinanceFilters {
  return {
    preset: computed<FinancePeriodPreset>(() => 'custom'),
    currentRange: computed<FinanceRange>(() => currentRange.value),
    comparisonRange: computed<FinanceRange>(() => comparisonRange.value),
    channelId: computed<string | null>(() => 'ch-1'),
    rangeLabel: computed<string>(() => ''),
    setPreset: vi.fn(),
    setCustomRange: vi.fn(),
    setChannel: vi.fn(),
  }
}

function setup(
  query: Record<string, unknown> = {},
  current: FinanceRange = OCTOBER,
  previous: FinanceRange = SEPTEMBER,
) {
  routerMock.route = reactive({ query: { ...query } })
  const currentRange: Ref<FinanceRange> = ref<FinanceRange>({ ...current })
  const previousRange: Ref<FinanceRange> = ref<FinanceRange>({ ...previous })
  const filters: FinanceFilters = makeFilters(currentRange, previousRange)

  return {
    comparison: usePnlComparisonFilter(filters),
    currentRange,
  }
}

beforeEach(() => {
  routerMock.replace.mockReset()
})

describe('usePnlComparisonFilter', () => {
  it('compares with the previous period by default', () => {
    const { comparison } = setup()

    expect(comparison.mode.value).toBe('prev')
    expect(comparison.range.value).toEqual(SEPTEMBER)
    expect(comparison.label.value).toBe('сентябрь 2026')
    expect(comparison.previousLabel.value).toBe('сентябрь 2026')
    expect(comparison.yearLabel.value).toBe('октябрь 2025')
  })

  it('shifts the current period by a year and keeps the mode when the period changes', () => {
    const { comparison, currentRange } = setup({ compare: 'year' })

    expect(comparison.mode.value).toBe('year')
    expect(comparison.range.value).toEqual({ from: '2025-10-01', to: '2025-10-31' })
    expect(comparison.label.value).toBe('октябрь 2025')

    currentRange.value = { from: '2026-10-01', to: '2026-10-20' }

    expect(comparison.mode.value).toBe('year')
    expect(comparison.range.value).toEqual({ from: '2025-10-01', to: '2025-10-20' })
  })

  it('clamps February 29 when shifting a leap year by a year', () => {
    const { comparison } = setup(
      { compare: 'year' },
      { from: '2024-02-01', to: '2024-02-29' },
      { from: '2024-01-01', to: '2024-01-31' },
    )

    expect(comparison.range.value).toEqual({ from: '2023-02-01', to: '2023-02-28' })
  })

  it('takes a valid custom comparison range from the URL', () => {
    const { comparison } = setup({
      compare: 'custom',
      compareFrom: '2025-03-10',
      compareTo: '2025-03-20',
    })

    expect(comparison.mode.value).toBe('custom')
    expect(comparison.range.value).toEqual({ from: '2025-03-10', to: '2025-03-20' })
    expect(comparison.label.value).toBe('10 – 20 мар 2025')
  })

  it('falls back to the previous period for an incomplete or reversed custom range', () => {
    const incomplete = setup({ compare: 'custom', compareFrom: '2025-03-10' })
    expect(incomplete.comparison.mode.value).toBe('prev')
    expect(incomplete.comparison.range.value).toEqual(SEPTEMBER)

    const reversed = setup({
      compare: 'custom',
      compareFrom: '2025-03-20',
      compareTo: '2025-03-10',
    })
    expect(reversed.comparison.mode.value).toBe('prev')
    expect(reversed.comparison.range.value).toEqual(SEPTEMBER)

    const unknown = setup({ compare: 'quarter' })
    expect(unknown.comparison.mode.value).toBe('prev')
  })

  it('writes the year mode and keeps the other query parameters', () => {
    const { comparison } = setup({
      period: 'custom',
      from: '2026-10-01',
      to: '2026-10-31',
      channel: 'ch-1',
      compare: 'custom',
      compareFrom: '2025-01-01',
      compareTo: '2025-01-31',
    })

    comparison.setMode('year')

    expect(routerMock.replace).toHaveBeenCalledWith({
      query: {
        period: 'custom',
        from: '2026-10-01',
        to: '2026-10-31',
        channel: 'ch-1',
        compare: 'year',
      },
    })
  })

  it('removes the comparison parameters when returning to the previous period', () => {
    const { comparison } = setup({ period: 'lastMonth', compare: 'year' })

    comparison.setMode('prev')

    expect(routerMock.replace).toHaveBeenCalledWith({
      query: { period: 'lastMonth' },
    })
  })

  it('seeds the custom mode with the active comparison range', () => {
    const { comparison } = setup()

    comparison.setMode('custom')

    expect(routerMock.replace).toHaveBeenCalledWith({
      query: {
        compare: 'custom',
        compareFrom: '2026-09-01',
        compareTo: '2026-09-30',
      },
    })
  })

  it('writes a custom range and ignores a reversed one', () => {
    const { comparison } = setup()

    comparison.setCustomRange({ from: '2025-04-01', to: '2025-04-30' })

    expect(routerMock.replace).toHaveBeenCalledWith({
      query: {
        compare: 'custom',
        compareFrom: '2025-04-01',
        compareTo: '2025-04-30',
      },
    })

    routerMock.replace.mockReset()
    comparison.setCustomRange({ from: '2025-05-01', to: '2025-04-30' })

    expect(routerMock.replace).not.toHaveBeenCalled()
  })
})
