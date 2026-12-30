import { describe, expect, it } from 'vitest'
import {
  buildAttentionItems,
  buildRunViews,
  buildStreamViews,
  buildSyncKpis,
  filterRunsBySource,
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
    expect(views[0].stateLabel).toBe('Вручную')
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

  it('собирает KPI: доля в норме среди автоматических, отставание и число сбоев', () => {
    const views = buildStreamViews(
      [
        stream(),
        stream({ jobType: 'wb-finance-report-import', state: 'stale', lastSuccessAt: '2026-12-20T03:00:00Z', lastAttemptAt: '2026-12-20T03:00:00Z' }),
        stream({ jobType: 'ozon-orders-import-fbo', templateCode: 'ozon', templateDisplayName: 'Ozon', state: 'failed', hasSchedule: true, lastSuccessAt: null, lastAttemptAt: null }),
      ],
      AS_OF,
      TZ,
    )

    const kpis = buildSyncKpis(views, TZ)
    const byKey = Object.fromEntries(kpis.map((item) => [item.key, item]))

    expect(byKey.ok.value).toBe('1/3')
    expect(byKey.ok.tone).toBe('warning')
    expect(byKey.ok.caption).toBe('2 требуют внимания')
    expect(byKey.failed.value).toBe('1')
    expect(byKey.failed.tone).toBe('negative')
    expect(byKey.lag.value).toBe('3 дн')
    expect(byKey.lag.caption).toContain('Финансовые отчёты')
    expect(byKey['next-run'].value).toBe('11:00')
    expect(byKey['next-run'].caption).toContain('Wildberries')
  })

  it('ожидание и идущая загрузка различаются подписями и оба считаются нормой', () => {
    const views = buildStreamViews(
      [
        stream(),
        stream({
          jobType: 'wb-finance-report-import',
          state: 'pending',
          lastStatus: 'Pending',
          lastSuccessAt: '2026-12-22T10:00:00Z',
          lastAttemptAt: '2026-12-23T08:04:00Z',
        }),
        stream({
          jobType: 'ozon-orders-import-fbo',
          templateCode: 'ozon',
          templateDisplayName: 'Ozon',
          state: 'running',
          lastStatus: 'Running',
          lastSuccessAt: '2026-12-22T20:00:00Z',
          lastAttemptAt: '2026-12-23T08:04:00Z',
        }),
      ],
      AS_OF,
      TZ,
    )

    expect(views[1].stateLabel).toBe('Ожидание')
    expect(views[2].stateLabel).toBe('Идёт загрузка')

    const kpis = buildSyncKpis(views, TZ)
    const byKey = Object.fromEntries(kpis.map((item) => [item.key, item]))

    expect(byKey.ok.value).toBe('3/3')
    expect(byKey.ok.caption).toBe('все потоки в норме')
    expect(byKey.ok.tone).toBe('default')
    expect(byKey.lag.value).toBe('2 ч')
    expect(byKey.lag.caption).toContain('Заказы')
  })

  it('ручные потоки и пауза не входят в знаменатель свежести и в отставание', () => {
    const views = buildStreamViews(
      [
        stream(),
        stream({
          jobType: 'products-import',
          state: 'no-schedule',
          hasSchedule: false,
          scheduleEnabled: false,
          nextRunAt: null,
          lastSuccessAt: '2026-12-10T03:00:00Z',
          lastAttemptAt: '2026-12-10T03:00:00Z',
        }),
        stream({
          connectionId: 'c-2',
          templateCode: 'ozon',
          templateDisplayName: 'Ozon',
          jobType: 'ozon-orders-import-fbo',
          state: 'paused',
          isConnectionActive: false,
          nextRunAt: null,
        }),
      ],
      AS_OF,
      TZ,
    )

    const kpis = buildSyncKpis(views, TZ)
    const byKey = Object.fromEntries(kpis.map((item) => [item.key, item]))

    expect(byKey.ok.value).toBe('1/1')
    expect(byKey.ok.caption).toBe('1 подключение на паузе')
    expect(byKey.lag.value).toBe('2 ч')
    expect(byKey['next-run'].value).toBe('11:00')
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
    expect(items[2].actionLabel).toBe('Каналы продаж')
    expect(items[2].actionTo).toBe('/catalogs/sales-channels')
  })

  it('группирует несколько потоков одного паузного подключения в один алерт', () => {
    const views = buildStreamViews(
      [
        stream({ connectionId: 'wb-paused', jobType: 'wb-orders-import', state: 'paused', isConnectionActive: false, nextRunAt: null }),
        stream({ connectionId: 'wb-paused', jobType: 'wb-finance-report-import', state: 'paused', isConnectionActive: false, nextRunAt: null }),
        stream({ connectionId: 'wb-paused', jobType: 'products-import', state: 'paused', isConnectionActive: false, nextRunAt: null }),
      ],
      AS_OF,
      TZ,
    )

    const items = buildAttentionItems(views)

    expect(items).toHaveLength(1)
    expect(items[0].tone).toBe('neutral')
    expect(items[0].actionTo).toBe('/catalogs/sales-channels')
  })

  it('строит историю запусков с длительностью и подписью типа задачи', () => {
    const job: ProductImportJob = {
      id: 'j-1',
      type: 'wb-orders-import',
      connectionId: 'c-1',
      status: 'Success',
      createdAt: '2026-12-23T06:00:00Z',
      startedAt: '2026-12-23T06:00:00Z',
      notBefore: null,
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
    expect(runs[0].templateCode).toBe('wildberries')
    expect(runs[0].rowClass).toBe('')
  })

  it('подписывает ожидающую джобу как «Ожидание»', () => {
    const job: ProductImportJob = {
      id: 'j-1',
      type: 'wb-finance-report-import',
      connectionId: 'c-1',
      status: 'Pending',
      createdAt: '2026-12-23T06:00:00Z',
      startedAt: null,
      notBefore: null,
      completedAt: null,
      error: null,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      recordsFailed: 0,
    }
    const sources = new Map([['c-1', { templateCode: 'wildberries', templateDisplayName: 'Wildberries' }]])

    const runs = buildRunViews([job], sources, TZ)

    expect(runs[0].statusLabel).toBe('Ожидание')
    expect(runs[0].durationLabel).toBe('—')
  })

  it('подписывает отложенную задачу как «Отложено»', () => {
    const job: ProductImportJob = {
      id: 'j-1',
      type: 'wb-finance-report-import',
      connectionId: 'c-1',
      status: 'Pending',
      createdAt: '2026-12-23T06:00:00Z',
      startedAt: null,
      notBefore: '2026-12-23T06:13:00Z',
      completedAt: null,
      error: null,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      recordsFailed: 0,
    }
    const sources = new Map([['c-1', { templateCode: 'wildberries', templateDisplayName: 'Wildberries' }]])

    const runs = buildRunViews([job], sources, TZ)

    expect(runs[0].statusLabel).toBe('Отложено')
  })

  it('фильтрует историю запусков по источнику и подсвечивает ошибки', () => {
    const base: ProductImportJob = {
      id: 'j-1',
      type: 'wb-orders-import',
      connectionId: 'c-1',
      status: 'Success',
      createdAt: '2026-12-23T06:00:00Z',
      startedAt: '2026-12-23T06:00:00Z',
      notBefore: null,
      completedAt: '2026-12-23T06:01:00Z',
      error: null,
      recordsCreated: 1,
      recordsUpdated: 0,
      recordsSkipped: 0,
      recordsFailed: 0,
    }
    const failed: ProductImportJob = { ...base, id: 'j-2', status: 'Failed', error: 'boom', connectionId: 'c-2' }
    const sources = new Map([
      ['c-1', { templateCode: 'wildberries', templateDisplayName: 'Wildberries' }],
      ['c-2', { templateCode: 'ozon', templateDisplayName: 'Ozon' }],
    ])

    const runs = buildRunViews([base, failed], sources, TZ)

    expect(filterRunsBySource(runs, 'ozon')).toHaveLength(1)
    expect(filterRunsBySource(runs, null)).toHaveLength(2)
    const failedRun = runs.find((run) => run.id === 'j-2')
    expect(failedRun?.rowClass).toContain('badge-destructive')
  })
})
