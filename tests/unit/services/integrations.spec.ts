import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/services/api/client', () => ({
  axiosInstance: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}))

import { axiosInstance } from '@/services/api/client'
import { integrationsApi } from '@/services/api/endpoints/integrations'
import type { CatalogCard, ConnectChannelPayload } from '@/types'

const ax = axiosInstance as {
  get: ReturnType<typeof vi.fn>
  post: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
}

const stubCard: CatalogCard = {
  templateCode: 'ozon',
  displayName: 'Ozon',
  description: 'Маркетплейс',
  apiVersion: 'v3',
  channelId: null,
  connectionId: null,
  state: 'Available',
  maskedApiKey: null,
  customerName: null,
  customerLegalName: null,
  customerInn: null,
  lastSyncAt: null,
}

describe('integrationsApi.getCatalog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('запрашивает /api/integrations/catalog и возвращает items', async () => {
    ax.get.mockResolvedValue({ data: { items: [stubCard] } })

    const result = await integrationsApi.getCatalog()

    expect(ax.get).toHaveBeenCalledWith('/api/integrations/catalog')
    expect(result).toEqual([stubCard])
  })

  it('конвертирует ответ без items в понятную ошибку', async () => {
    ax.get.mockResolvedValue({ data: {} })

    await expect(integrationsApi.getCatalog()).rejects.toBeTruthy()
  })
})

describe('integrationsApi.connectChannel', () => {
  beforeEach(() => vi.clearAllMocks())

  const payload: ConnectChannelPayload = { apiKey: 'test-api-key-1234' }

  it('отправляет ключ на шаблонный маршрут и возвращает состояние', async () => {
    const expected = { connectionId: 'c-1', channelId: 'ch-1', state: 'Provisioning' }
    ax.post.mockResolvedValue({ data: expected })

    const result = await integrationsApi.connectChannel('ozon', payload)

    expect(ax.post).toHaveBeenCalledWith('/api/integrations/catalog/ozon/connect', payload)
    expect(result).toEqual(expected)
  })

  it('кодирует код шаблона с точкой (яндекс.кит)', async () => {
    ax.post.mockResolvedValue({ data: { connectionId: 'c-2', channelId: 'ch-2', state: 'Provisioning' } })

    await integrationsApi.connectChannel('yandex.kit', payload)

    expect(ax.post).toHaveBeenCalledWith('/api/integrations/catalog/yandex.kit/connect', payload)
  })

  it('пробрасывает { message } при статусе 422', async () => {
    ax.post.mockRejectedValue({
      response: { status: 422, data: { message: 'Неверный ключ' } },
    })

    await expect(integrationsApi.connectChannel('ozon', payload)).rejects.toEqual({
      message: 'Неверный ключ',
    })
  })

  it('пробрасывает { message } при статусе 409', async () => {
    ax.post.mockRejectedValue({
      response: { status: 409, data: { message: 'Уже подключено' } },
    })

    await expect(integrationsApi.connectChannel('ozon', payload)).rejects.toEqual({
      message: 'Уже подключено',
    })
  })

  it('пробрасывает { message } при статусе 404', async () => {
    ax.post.mockRejectedValue({
      response: { status: 404, data: { message: 'Шаблон не найден' } },
    })

    await expect(integrationsApi.connectChannel('unknown', payload)).rejects.toEqual({
      message: 'Шаблон не найден',
    })
  })

  it('прокидывает сетевую ошибку без response', async () => {
    const error = new Error('Network Error')
    ax.post.mockRejectedValue(error)

    await expect(integrationsApi.connectChannel('ozon', payload)).rejects.toThrow('Network Error')
  })
})

describe('integrationsApi.pauseConnection и resumeConnection', () => {
  beforeEach(() => vi.clearAllMocks())

  it('ставит паузу по идентификатору подключения', async () => {
    ax.post.mockResolvedValue({})

    await integrationsApi.pauseConnection('conn-42')

    expect(ax.post).toHaveBeenCalledWith('/api/integrations/connections/conn-42/pause')
  })

  it('возобновляет по идентификатору подключения', async () => {
    ax.post.mockResolvedValue({})

    await integrationsApi.resumeConnection('conn-42')

    expect(ax.post).toHaveBeenCalledWith('/api/integrations/connections/conn-42/resume')
  })
})
