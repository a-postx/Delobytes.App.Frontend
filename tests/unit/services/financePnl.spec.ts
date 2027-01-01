import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/api/client', () => ({
  axiosInstance: {
    get: vi.fn(),
  },
  HEAVY_API_TIMEOUT_MS: 60000,
}))

import { axiosInstance } from '@/services/api/client'
import { financePnlApi } from '@/services/api/endpoints/finance'

const ax = axiosInstance as unknown as {
  get: ReturnType<typeof vi.fn>
}

type RequestConfig = { signal?: AbortSignal; timeout?: number }

function lastConfig(): RequestConfig {
  return ax.get.mock.calls.at(-1)?.[1] as RequestConfig
}

beforeEach(() => {
  vi.clearAllMocks()
  ax.get.mockResolvedValue({
    data: {
      rows: [],
      currency: 'RUB',
      groupBy: 'None',
      excludedByCurrency: 0,
      excludedCurrencies: [],
      rankedRows: 0,
      totalRows: 0,
      sortBy: 'margin',
      descending: true,
      take: 5,
      asOf: '2025-12-31',
      channels: [],
      kpis: [],
      attention: [],
      overview: { kpis: [], channels: [], attention: [] },
      series: { rows: [] },
      rankingTop: { rows: [] },
      rankingBottom: { rows: [] },
    },
  })
})

describe('financePnlApi signal forwarding', () => {
  it('forwards the abort signal to the overview request and keeps the heavy timeout', async () => {
    const controller = new AbortController()

    await financePnlApi.getOverview(
      { from: '2025-12-01', to: '2025-12-31', completeness: 'all' },
      controller.signal,
    )

    const config = lastConfig()

    expect(config.signal).toBe(controller.signal)
    expect(config.timeout).toBe(60000)
  })

  it('forwards the abort signal to the summary request', async () => {
    const controller = new AbortController()

    await financePnlApi.getSummary(
      {
        from: '2025-12-01',
        to: '2025-12-31',
        granularity: 'Month',
        groupBy: 'None',
        completeness: 'all',
      },
      controller.signal,
    )

    expect(lastConfig().signal).toBe(controller.signal)
  })

  it('forwards the abort signal to the product ranking request', async () => {
    const controller = new AbortController()

    await financePnlApi.getProductRanking(
      {
        from: '2025-12-01',
        to: '2025-12-31',
        completeness: 'all',
        sortBy: 'margin',
        sortDir: 'desc',
        take: 5,
        coverage: 'complete',
      },
      controller.signal,
    )

    expect(lastConfig().signal).toBe(controller.signal)
  })

  it('forwards the abort signal to the freshness request', async () => {
    const controller = new AbortController()

    await financePnlApi.getFreshness(controller.signal)

    expect(lastConfig().signal).toBe(controller.signal)
  })

  it('forwards the abort signal to the overview snapshot request and keeps the heavy timeout', async () => {
    const controller = new AbortController()

    await financePnlApi.getOverviewSnapshot(
      {
        from: '2025-12-01',
        to: '2025-12-31',
        granularity: 'Month',
        completeness: 'all',
        take: 5,
        coverage: 'complete',
      },
      controller.signal,
    )

    const config = lastConfig()

    expect(config.signal).toBe(controller.signal)
    expect(config.timeout).toBe(60000)
  })

  it('rejects a malformed financial response with a typed shape error', async () => {
    ax.get.mockResolvedValueOnce({ data: {} })

    await expect(
      financePnlApi.getSummary({
        from: '2025-12-01',
        to: '2025-12-31',
        granularity: 'Month',
        groupBy: 'None',
      }),
    ).rejects.toMatchObject({
      code: 'common.unexpected_error',
      status: 0,
    })
  })
})
