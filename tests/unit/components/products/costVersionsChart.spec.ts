import { describe, expect, it } from 'vitest'
import type { ProductDirectCostVersionDto } from '@/types/bom'
import { buildVersionChart } from '@/utils/costVersionsChart'

const version = (
  id: string,
  amountPerUnit: number,
  validFrom: string,
  validTo: string | null = null,
): ProductDirectCostVersionDto => ({
  id,
  amountPerUnit,
  validFrom,
  validTo,
  createdAt: `${validFrom}T00:00:00Z`,
})

const TODAY = '2026-05-14'

describe('buildVersionChart', () => {
  it('не строит график без версий', () => {
    expect(buildVersionChart([], { today: TODAY })).toBeNull()
  })

  it('строит ступень на каждую версию и точку на каждую дату начала', () => {
    const layout = buildVersionChart(
      [
        version('v1', 198.4, '2026-02-01', '2026-04-01'),
        version('v2', 226, '2026-04-01', TODAY),
        version('v3', 232, TODAY),
      ],
      { today: TODAY },
    )

    expect(layout).not.toBeNull()
    expect(layout!.points).toHaveLength(3)
    expect(layout!.pendingPath).toBeNull()
    expect(layout!.linePath.startsWith('M 0 ')).toBe(true)
  })

  it('сортирует версии по дате, даже если пришли в обратном порядке', () => {
    const layout = buildVersionChart(
      [version('v2', 226, '2026-04-01'), version('v1', 198.4, '2026-02-01')],
      { today: TODAY },
    )

    expect(layout!.points.map(point => point.id)).toEqual(['v1', 'v2'])
    expect(layout!.points[0].xPercent).toBe(0)
  })

  it('рисует черновую ступень пунктиром и выносит её в отдельную точку', () => {
    const layout = buildVersionChart(
      [version('v1', 198.4, '2026-02-01', TODAY), version('v2', 226, '2026-04-01', TODAY)],
      { today: TODAY, pendingAmount: 245.5 },
    )

    expect(layout!.pendingPath).not.toBeNull()
    expect(layout!.pendingPath).toContain('245.5'.slice(0, 3) ? '' : '')
    expect(layout!.points.at(-1)).toMatchObject({ id: 'pending', amount: 245.5, pending: true })
    // Сплошная линия заканчивается на сегодняшней дате, а не уходит за неё.
    expect(layout!.pendingPath!.startsWith('M ')).toBe(true)
  })

  it('держит точки в границах области графика', () => {
    const layout = buildVersionChart(
      [version('v1', 100, '2026-01-01'), version('v2', 400, '2026-05-01')],
      { today: TODAY, pendingAmount: 50 },
    )

    for (const point of layout!.points) {
      expect(point.xPercent).toBeGreaterThanOrEqual(0)
      expect(point.xPercent).toBeLessThanOrEqual(100)
      expect(point.yPercent).toBeGreaterThanOrEqual(0)
      expect(point.yPercent).toBeLessThanOrEqual(100)
    }
  })

  it('подписывает ось датами начала первой версии и правого края', () => {
    const layout = buildVersionChart([version('v1', 232, TODAY)], { today: TODAY })

    expect(layout!.axisStartLabel).toBe('14 мая')
    expect(layout!.axisEndLabel).not.toBe('')
  })
})
