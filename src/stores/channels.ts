import { defineStore } from 'pinia'
import { channelsApi } from '@/services/api'
import type { GetChannelsResponse } from '@/services/api'
import { useSessionStore } from '@/stores/session'

export const CHANNELS_CACHE_TTL_MS = 60 * 60_000

interface ChannelsCacheEntry {
  promise: Promise<GetChannelsResponse>
  expiresAt: number
  tenantId: string
}

export interface FetchChannelsOptions {
  /** Обойти кеш: экран каналов продаж показывает актуальные данные после действий. */
  force?: boolean
}

export const useChannelsStore = defineStore('channels', () => {
  let entry: ChannelsCacheEntry | null = null

  function currentTenantId(): string | null {
    const tenantId: string | undefined = useSessionStore().currentUser?.tenantId
    return tenantId !== undefined && tenantId !== '' ? tenantId : null
  }

  function fetchChannels(options: FetchChannelsOptions = {}): Promise<GetChannelsResponse> {
    const tenantId: string | null = currentTenantId()

    // Без профиля ответ нельзя привязать к владельцу кеша, поэтому запрос не запоминается.
    if (tenantId === null) {
      return channelsApi.getAll()
    }

    const now: number = Date.now()

    if (entry !== null && entry.tenantId !== tenantId) {
      entry = null
    }

    if (!options.force && entry !== null && entry.expiresAt > now) {
      return entry.promise
    }

    const nextEntry: ChannelsCacheEntry = {
      promise: Promise.resolve({ items: [] }),
      expiresAt: now + CHANNELS_CACHE_TTL_MS,
      tenantId,
    }

    nextEntry.promise = channelsApi.getAll().catch((error: unknown) => {
      if (entry === nextEntry) {
        entry = null
      }
      throw error
    })

    entry = nextEntry
    return nextEntry.promise
  }

  function clearChannelsCache(): void {
    entry = null
  }

  return {
    fetchChannels,
    clearChannelsCache,
  }
})
