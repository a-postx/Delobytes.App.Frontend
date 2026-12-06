import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  integrationsApi: {
    getCatalog: vi.fn(),
    connectChannel: vi.fn(),
    pauseConnection: vi.fn(),
    resumeConnection: vi.fn(),
  },
  channelsApi: { getAll: vi.fn(), create: vi.fn(), rename: vi.fn() },
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

import { channelsApi, integrationsApi } from '@/services/api'
import { toast } from 'vue-sonner'
import SalesChannelsView from '@/views/SalesChannelsView.vue'
import type { CatalogCard } from '@/types'
import type { ChannelItem } from '@/services/api'

const getCatalog = integrationsApi.getCatalog as ReturnType<typeof vi.fn>
const pauseConnection = integrationsApi.pauseConnection as ReturnType<typeof vi.fn>
const resumeConnection = integrationsApi.resumeConnection as ReturnType<typeof vi.fn>
const getChannels = channelsApi.getAll as ReturnType<typeof vi.fn>
const toastError = toast.error as ReturnType<typeof vi.fn>

/** Текст тоста для сетевого сбоя: любое отклонение без `response` даёт `status === 0`. */
const NETWORK_FAILURE_TOAST = 'Нет связи с сервером. Проверьте подключение и повторите попытку.'

function buildCard(overrides: Partial<CatalogCard> & Pick<CatalogCard, 'templateCode' | 'displayName' | 'state'>): CatalogCard {
  return {
    description: 'Маркетплейс',
    apiVersion: 'v1',
    channelId: null,
    connectionId: null,
    maskedApiKey: null,
    customerName: null,
    customerLegalName: null,
    customerInn: null,
    lastSyncAt: null,
    ...overrides,
  }
}

const wildberries = buildCard({
  templateCode: 'wildberries',
  displayName: 'Wildberries',
  state: 'Connected',
  channelId: 'channel-wb',
  connectionId: 'conn-wb',
  maskedApiKey: '******4f7a2c',
  customerName: 'ИП Иванов И. И.',
})

const ozon = buildCard({ templateCode: 'ozon', displayName: 'Ozon', state: 'Available' })

const yandexKit = buildCard({
  templateCode: 'yandex.kit',
  displayName: 'Яндекс.Кит',
  state: 'Inactive',
  channelId: 'channel-yk',
  connectionId: 'conn-yk',
})

const customChannel: ChannelItem = {
  id: 'channel-custom',
  name: 'Свой магазин',
  code: null,
  isCustom: true,
  isActive: true,
  createdAt: '2024-01-02T00:00:00Z',
}

function factory() {
  return mount(SalesChannelsView, {
    global: {
      stubs: {
        ChannelCard: {
          name: 'ChannelCard',
          props: ['card', 'isRenaming'],
          emits: ['connect', 'pause', 'resume', 'rename'],
          template: `<div class="channel-card" :data-state="card.state">
            <span class="card-title">{{ card.title }}</span>
            <button class="btn-connect" @click="$emit('connect', card.key)">connect</button>
            <button class="btn-pause" @click="$emit('pause', card.connectionId)">pause</button>
            <button class="btn-resume" @click="$emit('resume', card.connectionId)">resume</button>
          </div>`,
        },
        CreateChannelDialog: {
          name: 'CreateChannelDialog',
          props: ['modelValue', 'templates', 'customOnly'],
          emits: ['update:modelValue', 'created'],
          template: '<div class="create-channel-dialog" />',
        },
        CreateConnectionDialog: {
          name: 'CreateConnectionDialog',
          props: ['modelValue', 'templateCode', 'templateDisplayName'],
          emits: ['update:modelValue', 'connected'],
          template: '<div class="create-connection-dialog" />',
        },
        Skeleton: { template: '<div class="skeleton" />' },
        Button: { emits: ['click'], template: '<button @click="$emit(\'click\')"><slot /></button>' },
        Plus: true,
      },
    },
  })
}

const setupLoadedData = (): void => {
  getCatalog.mockResolvedValue([wildberries, ozon, yandexKit])
  getChannels.mockResolvedValue({ items: [customChannel] })
}

describe('SalesChannelsView: каталог подключений', () => {
  beforeEach(() => vi.clearAllMocks())

  it('рисует карточки каталога и собственный канал', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    expect(getCatalog).toHaveBeenCalledOnce()
    expect(getChannels).toHaveBeenCalledOnce()
    expect(wrapper.findAll('.channel-card')).toHaveLength(4)
    expect(wrapper.text()).toContain('Wildberries')
    expect(wrapper.text()).toContain('Ozon')
    expect(wrapper.text()).toContain('Яндекс.Кит')
    expect(wrapper.text()).toContain('Свой магазин')
  })

  it('показывает скелетоны, пока загрузка не завершилась', () => {
    getCatalog.mockReturnValue(new Promise(() => {}))
    getChannels.mockReturnValue(new Promise(() => {}))

    expect(factory().findAll('.skeleton').length).toBeGreaterThan(0)
  })

  it('показывает пустое состояние, когда каталог и свои каналы пусты', async () => {
    getCatalog.mockResolvedValue([])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.findAll('.channel-card')).toHaveLength(0)
    expect(wrapper.text()).toContain('Каталог подключений пуст')
  })

  it('собственные каналы не смешиваются с шаблонами', async () => {
    getCatalog.mockResolvedValue([ozon])
    getChannels.mockResolvedValue({ items: [customChannel] })

    const wrapper = factory()
    await flushPromises()

    const cards = wrapper.findAll('.channel-card')
    expect(cards).toHaveLength(2)
    expect(cards[1].attributes('data-state')).toBe('CustomNoApi')
  })

  it('показывает уведомление при сетевой ошибке загрузки', async () => {
    getCatalog.mockRejectedValue(new Error('Server error'))
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith(NETWORK_FAILURE_TOAST, { duration: 5000 })
    expect(toastError).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('.skeleton')).toHaveLength(0)
  })
})

describe('SalesChannelsView: подключение и пауза', () => {
  beforeEach(() => vi.clearAllMocks())

  it('открывает диалог по коду шаблона, без заранее созданного канала', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    const ozonCard = wrapper.findAll('.channel-card')[1]
    await ozonCard.find('.btn-connect').trigger('click')

    expect(wrapper.findComponent({ name: 'CreateConnectionDialog' }).props()).toMatchObject({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
    })
  })

  it('ставит паузу по идентификатору подключения и перечитывает каталог', async () => {
    setupLoadedData()
    pauseConnection.mockResolvedValue(undefined)
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[0].find('.btn-pause').trigger('click')
    await flushPromises()

    expect(pauseConnection).toHaveBeenCalledWith('conn-wb')
    expect(getCatalog).toHaveBeenCalledTimes(2)
  })

  it('возобновляет подключение без повторного ключа', async () => {
    setupLoadedData()
    resumeConnection.mockResolvedValue(undefined)
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[2].find('.btn-resume').trigger('click')
    await flushPromises()

    expect(resumeConnection).toHaveBeenCalledWith('conn-yk')
    expect(getCatalog).toHaveBeenCalledTimes(2)
  })

  it('держит ошибку паузы в тосте и не перечитывает каталог', async () => {
    setupLoadedData()
    pauseConnection.mockRejectedValue(new Error('Server error'))
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[0].find('.btn-pause').trigger('click')
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith('Не удалось приостановить подключение, попробуйте позже')
    expect(getCatalog).toHaveBeenCalledTimes(1)
  })
})

describe('SalesChannelsView: ожидание провижининга', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('после подключения перечитывает каталог, пока карточка не выйдет из Provisioning', async () => {
    getCatalog
      .mockResolvedValueOnce([ozon])
      .mockResolvedValueOnce([{ ...ozon, state: 'Provisioning', connectionId: 'conn-ozon' }])
      .mockResolvedValueOnce([{ ...ozon, state: 'Connected', connectionId: 'conn-ozon' }])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    const ozonCard = wrapper.findAll('.channel-card').find(card => card.text().includes('Ozon'))
    await ozonCard!.find('.btn-connect').trigger('click')

    await wrapper.findComponent({ name: 'CreateConnectionDialog' }).vm.$emit('connected', 'ozon')
    await flushPromises()

    // Один шаг поллинга: карточка вышла из Provisioning, опрос прекращается.
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    expect(getCatalog).toHaveBeenCalledTimes(3)
    expect(toast.warning).not.toHaveBeenCalled()
  })

  it('предупреждает, если канал не создался за отведённое время', async () => {
    getCatalog.mockResolvedValue([
      { ...ozon, state: 'Provisioning', connectionId: 'conn-ozon' },
    ])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    const ozonCard = wrapper.findAll('.channel-card').find(card => card.text().includes('Ozon'))
    await ozonCard!.find('.btn-connect').trigger('click')

    await wrapper.findComponent({ name: 'CreateConnectionDialog' }).vm.$emit('connected', 'ozon')
    await flushPromises()

    await vi.advanceTimersByTimeAsync(10_500)
    await flushPromises()

    expect(toast.warning).toHaveBeenCalledWith(
      'Канал создаётся дольше обычного. Состояние обновится само.',
    )
  })
})
