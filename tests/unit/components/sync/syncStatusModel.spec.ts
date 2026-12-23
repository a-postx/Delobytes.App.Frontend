import { describe, expect, it } from 'vitest'
import {
  buildAttentionItems,
  buildRunViews,
  buildStreamViews,
  buildSyncKpis,
  filterStreamsBySource,
  sourceOptions,
} from '@/components/sync/syncStatusModel'
import type { ProductImportJob, SyncStreamStatus } from '@/types'

const TZ = 'Europe/Samara'

function stream(overrides: Partial<SyncStreamStatus> = {}): SyncStreamStatus {
  return {
    connectionId: 'c-1',
    templateCode: 'wildberries',
    templateDisplayName: 'Wildberries',
    jobType: 'wb-orders-import',
    state: 'ok',
    isConnectionActive: true,
    lastSuccessAt: '2026-12-23T06:00:00Z',
    lastAttemptAt: '2026-12-23T06:05:00Z',
    lastStatus: 'Success',
    lastError: null,
    nextRunAt: '2026-12-23T07:00:00Z',
    hasSchedule: true,
    scheduleEnabled: true,
    recordsFailedLast: 0,
    ...overrides,
  }
}

const AS_OF = '2026-12-23T08:05:00Z'

describe('syncStatusModel', () => {
  it('строит строки потоков с подписями и возрастом от серверного asOf', () => {
    const views = buildStreamViews([stream()], AS_OF, TZ)

    expect(views).toHaveLength(1)
    const view = views[0]
    expect(view.jobLabel).toBe('Заказы')
    expect(view.stateLabel).toBe('В норме')
    expect(view.stateTone).toBe('success')
    expect(view.ageLabel).toBe('2 ч назад')
    expect(view.ageTone).toBe('default')
    expect(view.canOpenImport).toBe(false)
  })

  it('маркирует устаревание и ошибку тоном строки и возраста', () => {
    const views = buildStreamViews(
      [
        stream({ jobType: 'wb-finance-report-import', state: 'stale' }),
        stream({ jobType: 'ozon-orders-import-fbo', templateCode: 'ozon', templateDisplayName: 'Ozon', state: 'failed', lastError: '429' }),
      ],
      AS_OF,
      TZ,
    )

    expect(views[0].stateLabel).toBe('Устарело')
    expect(views[0].ageTone).toBe('warning')
    expect(views[0].rowClass).toContain('badge-warning')
    expect(views[1].stateLabel).toBe('Сбой')
    expect(views[1].ageTone).toBe('destructive')
    expect(views[1].rowClass).toContain('badge-destructive')
  })

  it('разрешает ручное действие только для импорта карточек', () => {
    const views = buildStreamViews(
      [
        stream({ jobType: 'products-import', hasSchedule: false, scheduleEnabled: false, nextRunAt: null, state: 'no-schedule' }),
        stream({ jobType: 'ozon-orders-import-fbo', templateCode: 'ozon', templateDisplayName: 'Ozon' }),
      ],
      AS_OF,
      TZ,
    )

    expect(views[0].jobLabel).toBe('Товары')
    expect(views[0].canOpenImport).toBe(true)
    expect(views[0].nextRunLabel).toBe('—')
    expect(views[1].canOpenImport).toBe(false)
  })

  it('фильтрует потоки по источнику и собирает список источников', () => {
    const raw = [
      stream(),
      stream({ connectionId: 'c-2', templateCode: 'ozon', templateDisplayName: 'Ozon', jobType: 'ozon-orders-import-fbs' }),
    ]
    const views = buildStreamViews(raw, AS_OF, TZ)

    expect(sourceOptions(raw)).toEqual([
      { code: 'wildberries', label: 'Wildberries' },
      { code: 'ozon', label: 'Ozon' },
    ])
    expect(filterStreamsBySource(views, 'ozon')).toHaveLength(1)
    expect(filterStreamsBySource(views, null)).toHaveLength(2)
  })

  it('собирает KPI: доля в норме, максимальное отставание и число сбоев', () => {
    const views = buildStreamViews(
      [
        stream(),
        stream({ jobType: 'wb-finance-report-import', state: 'stale', lastSuccessAt: '2026-12-20T03:00:00Z', lastAttemptAt: '2026-12-20T03:00:00Z' }),
        stream({ jobType: 'wb-products-import-placeholder', templateCode: 'ozon', templateDisplayName: 'Ozon', state: 'failed', lastSuccessAt: null, lastAttemptAt: null }),
      ],
      AS_OF,
      TZ,
    )

    const kpis = buildSyncKpis(views, AS_OF, TZ)
    const byKey = Object.fromEntries(kpis.map((item) => [item.key, item]))

    expect(byKey.ok.value).toBe('1/3')
    expect(byKey.ok.tone).toBe('warning')
    expect(byKey.failed.value).toBe('1')
    expect(byKey.failed.tone).toBe('negative')
    expect(byKey.lag.value).toBe('3 дн')
    expect(byKey.lag.caption).toContain('Финансовые отчёты')
  })

  it('alertы содержат только проблемные потоки, ручное действие — только у карточек', () => {
    const views = buildStreamViews(
      [
        stream(),
        stream({ jobType: 'wb-finance-report-import', state: 'stale', lastSuccessAt: '2026-12-20T03:00:00Z' }),
        stream({ jobType: 'products-import', state: 'failed', hasSchedule: false, nextRunAt: null, lastError: 'bad key' }),
        stream({ connectionId: 'c-2', templateCode: 'ozon', templateDisplayName: 'Ozon', jobType: 'ozon-orders-import-fbo', state: 'paused' }),
      ],
      AS_OF,
      TZ,
    )

    const items = buildAttentionItems(views)

    expect(items.map((item) => item.tone)).toEqual(['warning', 'danger', 'neutral'])
    expect(items[0].actionLabel).toBeNull()
    expect(items[1].actionLabel).toBe('Открыть импорт')
    expect(items[1].actionTo).toBe('/catalogs/products/imports')
    expect(items[2].actionLabel).toBeNull()
  })

  it('строит историю запусков с длительностью и подписью типа задачи', () => {
    const job: ProductImportJob = {
      id: 'j-1',
      type: 'wb-orders-import',
      connectionId: 'c-1',
      status: 'Success',
      createdAt: '2026-12-23T06:00:00Z',
      startedAt: '2026-12-23T06:00:00Z',
      completedAt: '2026-12-23T06:01:12Z',
      error: null,
      recordsCreated: 14,
      recordsUpdated: 3,
      recordsSkipped: 0,
      recordsFailed: 0,
    }
    const sources = new Map([['c-1', { templateCode: 'wildberries', templateDisplayName: 'Wildberries' }]])

    const runs = buildRunViews([job], sources, TZ)

    expect(runs).toHaveLength(1)
    expect(runs[0].jobLabel).toBe('Заказы')
    expect(runs[0].statusLabel).toBe('Успешно')
    expect(runs[0].durationLabel).toBe('1 мин 12 с')
    expect(runs[0].templateDisplayName).toBe('Wildberries')
    expect(runs[0].channelVariant).toBe('marketplace-wb')
  })
})
