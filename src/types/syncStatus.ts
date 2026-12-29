/**
 * Статус синхронизации: ответ GET /api/integrations/sync-status.
 * Состояния и пороги устаревания вычисляет бэкенд — фронт только форматирует.
 */

export type SyncStreamState = 'ok' | 'stale' | 'failed' | 'pending' | 'running' | 'no-schedule' | 'paused'

export interface SyncStreamStatus {
  connectionId: string
  templateCode: string
  templateDisplayName: string
  /** Токен типа задачи: wb-orders-import, ozon-orders-import-fbo и т.д. */
  jobType: string
  state: SyncStreamState
  isConnectionActive: boolean
  lastSuccessAt: string | null
  lastAttemptAt: string | null
  lastStatus: string | null
  lastError: string | null
  nextRunAt: string | null
  hasSchedule: boolean
  scheduleEnabled: boolean
  recordsFailedLast: number
}

export interface SyncStatusResponse {
  asOf: string
  streams: SyncStreamStatus[]
}
