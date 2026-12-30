import type { ProductImportJob, SyncStreamState, SyncStreamStatus } from '@/types'
import type { ChannelBadgeVariant } from '@/utils/channelBadges'
import { channelDisplay } from '@/utils/channelBadges'
import type { StatsStripItem } from '@/components/ui/stats-strip'
import { formatTenantShortDateTime, pluralRu } from '@/utils/financeFormat'

const JOB_TYPE_LABELS: Record<string, string> = {
  'products-import': 'Товары',
  'ozon-products-import': 'Товары',
  'wb-orders-import': 'Заказы',
  'ozon-orders-import-fbo': 'Заказы FBO',
  'ozon-orders-import-fbs': 'Заказы FBS',
  'wb-finance-report-import': 'Финансовые отчёты',
  'ozon-finance-accruals-import': 'Финансовые начисления',
}

const MANUAL_JOB_TYPES: readonly string[] = ['products-import', 'ozon-products-import']

export function jobTypeLabel(jobType: string): string {
  return JOB_TYPE_LABELS[jobType] ?? jobType
}

/** Ручной запуск из UI есть только у импорта карточек; остальные потоки ведёт планировщик. */
export function isManualJobType(jobType: string): boolean {
  return MANUAL_JOB_TYPES.includes(jobType)
}

export type SyncStateTone = 'success' | 'warning' | 'destructive' | 'secondary'

const STATE_VIEW: Record<SyncStreamState, { label: string; tone: SyncStateTone }> = {
  ok: { label: 'В норме', tone: 'success' },
  stale: { label: 'Устарело', tone: 'warning' },
  failed: { label: 'Сбой', tone: 'destructive' },
  pending: { label: 'Ожидание', tone: 'secondary' },
  running: { label: 'Идёт загрузка', tone: 'secondary' },
  'no-schedule': { label: 'Вручную', tone: 'secondary' },
  paused: { label: 'Пауза', tone: 'secondary' },
}

export interface SyncStreamView {
  key: string
  connectionId: string
  templateCode: string
  templateDisplayName: string
  channelVariant: ChannelBadgeVariant
  jobType: string
  jobLabel: string
  state: SyncStreamState
  stateLabel: string
  stateTone: SyncStateTone
  rowClass: string
  updatedLabel: string
  ageLabel: string
  ageMinutes: number | null
  ageTone: 'default' | 'warning' | 'destructive'
  nextRunAt: string | null
  nextRunLabel: string
  lastError: string | null
  lastAttemptLabel: string
  recordsFailedLast: number
  canOpenImport: boolean
}

export interface SyncAttentionItem {
  key: string
  tone: 'danger' | 'warning' | 'neutral'
  title: string
  subtitle: string
  actionLabel: string | null
  actionTo: string | null
}

function ageMinutesBetween(asOf: string, instant: string): number {
  const diff: number = Date.parse(asOf) - Date.parse(instant)
  if (!Number.isFinite(diff) || diff < 0) {
    return 0
  }
  return Math.floor(diff / 60_000)
}

function formatAge(minutes: number): string {
  if (minutes < 1) {
    return 'только что'
  }
  if (minutes < 60) {
    return `${minutes} мин назад`
  }
  const hours: number = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours} ч назад`
  }
  const days: number = Math.floor(hours / 24)
  return `${days} ${pluralRu(days, ['день', 'дня', 'дней'])} назад`
}

function formatAgeShort(minutes: number): string {
  if (minutes < 1) {
    return '<1 мин'
  }
  if (minutes < 60) {
    return `${minutes} мин`
  }
  const hours: number = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours} ч`
  }
  return `${Math.floor(hours / 24)} дн`
}

function rowClassForState(state: SyncStreamState): string {
  switch (state) {
    case 'failed':
      return 'bg-badge-destructive/40'
    case 'stale':
      return 'bg-badge-warning/30'
    default:
      return ''
  }
}

function ageToneForState(state: SyncStreamState): 'default' | 'warning' | 'destructive' {
  if (state === 'failed') {
    return 'destructive'
  }
  if (state === 'stale') {
    return 'warning'
  }
  return 'default'
}

export function buildStreamViews(
  streams: SyncStreamStatus[],
  asOf: string,
  timeZone: string,
): SyncStreamView[] {
  return streams.map((stream: SyncStreamStatus) => {
    const stateView = STATE_VIEW[stream.state] ?? STATE_VIEW['no-schedule']
    const reference: string | null = stream.lastSuccessAt ?? stream.lastAttemptAt
    const minutes: number | null = reference ? ageMinutesBetween(asOf, reference) : null

    return {
      key: `${stream.connectionId}:${stream.jobType}`,
      connectionId: stream.connectionId,
      templateCode: stream.templateCode,
      templateDisplayName: stream.templateDisplayName,
      channelVariant: channelDisplay(stream.templateCode).variant,
      jobType: stream.jobType,
      jobLabel: jobTypeLabel(stream.jobType),
      state: stream.state,
      stateLabel: stateView.label,
      stateTone: stateView.tone,
      rowClass: rowClassForState(stream.state),
      updatedLabel: reference ? formatTenantShortDateTime(reference, timeZone) : '—',
      ageLabel: minutes !== null ? formatAge(minutes) : '—',
      ageMinutes: minutes,
      ageTone: ageToneForState(stream.state),
      nextRunAt: stream.nextRunAt,
      nextRunLabel: stream.nextRunAt ? formatTenantShortDateTime(stream.nextRunAt, timeZone) : '—',
      lastError: stream.lastError,
      lastAttemptLabel: stream.lastAttemptAt
        ? formatTenantShortDateTime(stream.lastAttemptAt, timeZone)
        : '—',
      recordsFailedLast: stream.recordsFailedLast,
      canOpenImport: isManualJobType(stream.jobType),
    }
  })
}

export function filterStreamsBySource(
  streams: SyncStreamView[],
  templateCode: string | null,
): SyncStreamView[] {
  if (templateCode === null) {
    return streams
  }
  return streams.filter((stream: SyncStreamView) => stream.templateCode === templateCode)
}

export function sourceOptions(streams: SyncStreamStatus[]): Array<{ code: string; label: string }> {
  const seen: Map<string, string> = new Map()
  for (const stream of streams) {
    if (!seen.has(stream.templateCode)) {
      seen.set(stream.templateCode, stream.templateDisplayName)
    }
  }
  return Array.from(seen.entries()).map(([code, label]: [string, string]) => ({ code, label }))
}

export function buildSyncKpis(
  streams: SyncStreamView[],
  timeZone: string,
): StatsStripItem[] {
  // Автоматические потоки активных подключений: только у них есть SLA свежести.
  const scheduled: SyncStreamView[] = streams.filter(
    (stream: SyncStreamView) => stream.state !== 'paused' && stream.state !== 'no-schedule',
  )
  // Загрузка в очереди или в работе — штатное состояние: свежесть восстанавливается прямо сейчас.
  const okCount: number = scheduled.filter(
    (stream: SyncStreamView) =>
      stream.state === 'ok' || stream.state === 'pending' || stream.state === 'running',
  ).length
  const failed: SyncStreamView[] = streams.filter((stream: SyncStreamView) => stream.state === 'failed')
  const stale: SyncStreamView[] = streams.filter((stream: SyncStreamView) => stream.state === 'stale')
  const attentionCount: number = failed.length + stale.length
  const pausedConnectionIds: Set<string> = new Set(
    streams
      .filter((stream: SyncStreamView) => stream.state === 'paused')
      .map((stream: SyncStreamView) => stream.connectionId),
  )

  const oldest: SyncStreamView | null = scheduled
    .filter((stream: SyncStreamView) =>
      stream.state !== 'pending' && stream.state !== 'running' && stream.ageMinutes !== null && stream.ageMinutes > 0,
    )
    .reduce((worst: SyncStreamView | null, stream: SyncStreamView) =>
      worst === null || (stream.ageMinutes ?? 0) > (worst.ageMinutes ?? 0) ? stream : worst,
    null)

  const maxAgeLabel: string = oldest?.ageMinutes != null ? formatAgeShort(oldest.ageMinutes) : '—'
  const maxAgeCaption: string = oldest
    ? `${oldest.templateDisplayName} · ${oldest.jobLabel}`
    : 'все потоки в норме'

  const upcoming: SyncStreamView | null = streams
    .filter((stream: SyncStreamView) => stream.state !== 'paused' && stream.nextRunAt !== null)
    .reduce((soonest: SyncStreamView | null, stream: SyncStreamView) => {
      const instant: number = Date.parse(stream.nextRunAt ?? '')
      if (!Number.isFinite(instant)) {
        return soonest
      }
      if (soonest === null) {
        return stream
      }
      return instant < Date.parse(soonest.nextRunAt ?? '') ? stream : soonest
    }, null)

  const nextRunLabel: string = upcoming?.nextRunAt
    ? formatTenantShortDateTime(upcoming.nextRunAt, timeZone).split(', ').pop() ?? '—'
    : '—'

  let okCaption: string = 'все потоки в норме'
  if (scheduled.length === 0) {
    okCaption = 'нет активных потоков'
  } else if (attentionCount > 0) {
    okCaption = `${attentionCount} ${pluralRu(attentionCount, ['требует', 'требуют', 'требуют'])} внимания`
  } else if (pausedConnectionIds.size > 0) {
    okCaption = `${pausedConnectionIds.size} ${pluralRu(pausedConnectionIds.size, ['подключение', 'подключения', 'подключений'])} на паузе`
  }

  return [
    {
      key: 'ok',
      label: 'Потоки в норме',
      value: scheduled.length > 0 ? `${okCount}/${scheduled.length}` : '—',
      caption: okCaption,
      tone: attentionCount > 0 ? 'warning' : 'default',
    },
    {
      key: 'lag',
      label: 'Максимальное отставание',
      value: maxAgeLabel,
      caption: maxAgeCaption,
      tone: stale.length > 0 ? 'warning' : 'default',
    },
    {
      key: 'failed',
      label: 'Сбоев сейчас',
      value: String(failed.length),
      caption: failed.length > 0
        ? `${failed[0].templateDisplayName} · ${failed[0].jobLabel}`
        : 'нет сбоев',
      tone: failed.length > 0 ? 'negative' : 'default',
    },
    {
      key: 'next-run',
      label: 'Следующее обновление',
      value: nextRunLabel,
      caption: upcoming
        ? `${upcoming.templateDisplayName} · ${upcoming.jobLabel}`
        : 'нет запланированных запусков',
    },
  ]
}

export function buildAttentionItems(streams: SyncStreamView[]): SyncAttentionItem[] {
  const items: SyncAttentionItem[] = []
  const pausedConnections: Set<string> = new Set()

  for (const stream of streams) {
    const importAction = stream.canOpenImport ? 'Открыть импорт' : null
    const importTo = stream.canOpenImport ? '/catalogs/products/imports' : null

    if (stream.state === 'failed') {
      items.push({
        key: `failed:${stream.key}`,
        tone: 'danger',
        title: `${stream.templateDisplayName} · ${stream.jobLabel} — последний запуск завершился с ошибкой`,
        subtitle: `${stream.lastAttemptLabel}${stream.lastError ? ` · ${stream.lastError}` : ''} · следующий запуск ${stream.nextRunLabel}`,
        actionLabel: importAction,
        actionTo: importTo,
      })
    } else if (stream.state === 'stale') {
      items.push({
        key: `stale:${stream.key}`,
        tone: 'warning',
        title: `${stream.templateDisplayName} · ${stream.jobLabel} — данные устарели (${stream.ageLabel.replace(' назад', '')})`,
        subtitle: `Последнее обновление ${stream.updatedLabel} · следующий запуск ${stream.nextRunLabel}`,
        actionLabel: importAction,
        actionTo: importTo,
      })
    } else if (stream.state === 'paused' && !pausedConnections.has(stream.connectionId)) {
      pausedConnections.add(stream.connectionId)
      items.push({
        key: `paused:${stream.connectionId}`,
        tone: 'neutral',
        title: `${stream.templateDisplayName} — подключение на паузе`,
        subtitle: 'Синхронизация остановлена, данные не пополняются',
        actionLabel: 'Каналы продаж',
        actionTo: '/catalogs/sales-channels',
      })
    }
  }

  return items
}

export interface SyncRunView {
  id: string
  connectionId: string
  templateCode: string
  startedLabel: string
  templateDisplayName: string
  channelVariant: ChannelBadgeVariant
  jobLabel: string
  status: string
  statusLabel: string
  statusTone: 'success' | 'warning' | 'destructive' | 'secondary'
  rowClass: string
  durationLabel: string
  recordsCreated: number
  recordsUpdated: number
  recordsFailed: number
  error: string | null
}

const RUN_STATUS_VIEW: Record<string, { label: string; tone: SyncRunView['statusTone'] }> = {
  Pending: { label: 'Ожидание', tone: 'secondary' },
  Running: { label: 'Выполняется', tone: 'secondary' },
  Success: { label: 'Успешно', tone: 'success' },
  Failed: { label: 'Ошибка', tone: 'destructive' },
  Cancelled: { label: 'Отменено', tone: 'secondary' },
}

function durationLabel(job: ProductImportJob): string {
  const start: number = Date.parse(job.startedAt ?? job.createdAt)
  const end: number | null = job.completedAt ? Date.parse(job.completedAt) : null
  if (!Number.isFinite(start) || end === null || !Number.isFinite(end)) {
    return '—'
  }
  const seconds: number = Math.max(0, Math.round((end - start) / 1000))
  if (seconds < 60) {
    return `${seconds} с`
  }
  const minutes: number = Math.floor(seconds / 60)
  const rest: number = seconds % 60
  return rest > 0 ? `${minutes} мин ${rest} с` : `${minutes} мин`
}

export interface StreamSource {
  templateCode: string
  templateDisplayName: string
}

export function buildRunViews(
  jobs: ProductImportJob[],
  sources: Map<string, StreamSource>,
  timeZone: string,
): SyncRunView[] {
  return [...jobs]
    .sort((left: ProductImportJob, right: ProductImportJob) =>
      Date.parse(right.createdAt) - Date.parse(left.createdAt),
    )
    .map((job: ProductImportJob) => {
      const source = sources.get(job.connectionId)
      const statusView = RUN_STATUS_VIEW[job.status] ?? { label: job.status, tone: 'secondary' as const }
      const statusLabel: string = job.status === 'Pending' && job.notBefore
        ? 'Отложено'
        : statusView.label

      return {
        id: job.id,
        connectionId: job.connectionId,
        templateCode: source?.templateCode ?? '',
        startedLabel: formatTenantShortDateTime(job.startedAt ?? job.createdAt, timeZone),
        templateDisplayName: source?.templateDisplayName ?? 'Подключение',
        channelVariant: channelDisplay(source?.templateCode ?? null).variant,
        jobLabel: jobTypeLabel(job.type),
        status: job.status,
        statusLabel,
        statusTone: statusView.tone,
        rowClass: job.status === 'Failed' ? 'bg-badge-destructive/40' : '',
        durationLabel: durationLabel(job),
        recordsCreated: job.recordsCreated,
        recordsUpdated: job.recordsUpdated,
        recordsFailed: job.recordsFailed,
        error: job.error,
      }
    })
}

export function filterRunsBySource(
  runs: SyncRunView[],
  templateCode: string | null,
): SyncRunView[] {
  if (templateCode === null) {
    return runs
  }
  return runs.filter((run: SyncRunView) => run.templateCode === templateCode)
}


