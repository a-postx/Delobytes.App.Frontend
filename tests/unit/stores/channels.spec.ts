import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentUser } from '@/types'
import type { GetChannelsResponse } from '@/services/api'

vi.mock('@/services/api', () => ({
  channelsApi: {
    getAll: vi.fn(),
  },
}))

import { channelsApi } from '@/services/api'
import { useSessionStore } from '@/stores/session'
import { useChannelsStore, CHANNELS_CACHE_TTL_MS } from '@/stores/channels'

const getAll = vi.mocked(channelsApi.getAll)

const userOf = (tenantId: string): CurrentUser => ({
  userId: `user-${tenantId}`,
  displayName: 'Тест',
  email: 'test@example.com',
  tenantId,
  tenantName: tenantId,
  currency: 'RUB',
  timeZone: 'Europe/Moscow',
  role: 'Administrator',
  tenants: [],
  identityProvider: 'Local',
  canChangePassword: true,
  emailConfirmed: true,
})

const channels = (name: string): GetChannelsResponse => ({
  items: [
    {
      id: `${name}-id`,
      name,
      code: null,
      isCustom: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ],
})

describe('useChannelsStore: кэш каналов продаж', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAll.mockResolvedValue(channels('Канал'))
  })

  it('кэширует одинаковый запрос в пределах тенанта', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()

    const first = await store.fetchChannels()
    const second = await store.fetchChannels()

    expect(getAll).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
  })

  it('схлопывает одновременные запросы в один', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()

    await Promise.all([store.fetchChannels(), store.fetchChannels()])

    expect(getAll).toHaveBeenCalledTimes(1)
  })

  it('не отдаёт кэш другому тенанту', async () => {
    const session = useSessionStore()
    const store = useChannelsStore()

    session.currentUser = userOf('tenant-1')
    await store.fetchChannels()
    session.currentUser = userOf('tenant-2')
    await store.fetchChannels()

    expect(getAll).toHaveBeenCalledTimes(2)
  })

  it('не кэширует запрос, пока тенант не загружен', async () => {
    const session = useSessionStore()
    const store = useChannelsStore()

    await store.fetchChannels()
    await store.fetchChannels()
    expect(getAll).toHaveBeenCalledTimes(2)

    session.currentUser = userOf('tenant-1')
    await store.fetchChannels()
    await store.fetchChannels()
    expect(getAll).toHaveBeenCalledTimes(3)
  })

  it('перезапрашивает после истечения TTL', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()

    await store.fetchChannels()
    nowSpy.mockReturnValue(1_000_000 + CHANNELS_CACHE_TTL_MS)

    await store.fetchChannels()

    expect(getAll).toHaveBeenCalledTimes(2)
    nowSpy.mockRestore()
  })

  it('принудительный запрос обходит кэш и обновляет его', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()

    await store.fetchChannels()
    getAll.mockResolvedValueOnce(channels('Переименованный'))
    const forced = await store.fetchChannels({ force: true })
    const cachedAfter = await store.fetchChannels()

    expect(getAll).toHaveBeenCalledTimes(2)
    expect(forced.items[0].name).toBe('Переименованный')
    expect(cachedAfter.items[0].name).toBe('Переименованный')
  })

  it('не кэширует ошибку', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()
    getAll.mockRejectedValueOnce(new Error('Network Error'))

    await expect(store.fetchChannels()).rejects.toThrow('Network Error')
    await expect(store.fetchChannels()).resolves.toEqual(channels('Канал'))

    expect(getAll).toHaveBeenCalledTimes(2)
  })

  it('очищает кэш через clearChannelsCache', async () => {
    useSessionStore().currentUser = userOf('tenant-1')
    const store = useChannelsStore()

    await store.fetchChannels()
    store.clearChannelsCache()
    await store.fetchChannels()

    expect(getAll).toHaveBeenCalledTimes(2)
  })
})
