import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  integrationsApi: {
    getCatalog: vi.fn(),
    connectChannel: vi.fn(),
    pauseConnection: vi.fn(),
    resumeConnection: vi.fn(),
  },
  channelsApi: { getAll: vi.fn(), rename: vi.fn() },
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

// Часовой пояс фиксирован: подпись «синхронизировано» не должна зависеть от машины с тестами.
vi.mock('@/composables/useTenantToday', async () => {
  const { ref } = await import('vue')
  return {
    useTenantToday: () => ({
      timeZone: ref('Europe/Samara'),
      todayIso: () => '2026-12-07',
    }),
  }
})

import { channelsApi, integrationsApi } from '@/services/api'
import { toast } from 'vue-sonner'
import SalesChannelsView from '@/views/SalesChannelsView.vue'
import type { CatalogCard } from '@/types'
import type { ChannelItem } from '@/services/api'

const getCatalog = integrationsApi.getCatalog as ReturnType<typeof vi.fn>
const pauseConnection = integrationsApi.pauseConnection as ReturnType<typeof vi.fn>
const resumeConnection = integrationsApi.resumeConnection as ReturnType<typeof vi.fn>
const getChannels = channelsApi.getAll as ReturnType<typeof vi.fn>
const renameChannel = channelsApi.rename as ReturnType<typeof vi.fn>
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
    clientId: null,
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

const channelWb: ChannelItem = {
  id: 'channel-wb',
  name: 'Вселадица',
  code: 'wildberries',
  isCustom: false,
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
}

const channelYk: ChannelItem = {
  id: 'channel-yk',
  name: 'Яндекс.Кит',
  code: 'yandex.kit',
  isCustom: false,
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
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
            <span class="card-name">{{ card.channelName }}</span>
            <button class="btn-connect" @click="$emit('connect', card.key)">connect</button>
            <button class="btn-pause" @click="$emit('pause', card.connectionId)">pause</button>
            <button class="btn-resume" @click="$emit('resume', card.connectionId)">resume</button>
            <button class="btn-rename" @click="$emit('rename', card.channelId, 'Магазин')">rename</button>
          </div>`,
        },
        CreateConnectionDialog: {
          name: 'CreateConnectionDialog',
          props: ['modelValue', 'templateCode', 'templateDisplayName', 'existingClientId'],
          emits: ['update:modelValue', 'connected'],
          template: '<div class="create-connection-dialog" />',
        },
        Skeleton: { template: '<div class="skeleton" />' },
        Store: true,
      },
    },
  })
}

const setupLoadedData = (): void => {
  getCatalog.mockResolvedValue([wildberries, ozon, yandexKit])
  getChannels.mockResolvedValue({ items: [channelWb, channelYk] })
}

describe('SalesChannelsView: каталог подключений', () => {
  beforeEach(() => vi.clearAllMocks())

  it('рисует карточки каталога в порядке маркетплейсов', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    expect(getCatalog).toHaveBeenCalledOnce()
    expect(getChannels).toHaveBeenCalledOnce()

    const cards = wrapper.findAll('.channel-card')
    expect(cards).toHaveLength(3)
    expect(cards.map(card => card.find('.card-title').text())).toEqual([
      'Wildberries',
      'Ozon',
      'Яндекс.Кит',
    ])
  })

  it('подставляет имя подключения из канала', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    expect(wrapper.findAll('.card-name')[0].text()).toBe('Вселадица')
  })

  it('не предлагает создание собственного канала', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    expect(wrapper.text()).not.toContain('Свой канал')
    expect(wrapper.findAll('button').filter(button => button.text().includes('Свой канал'))).toHaveLength(0)
  })

  it('показывает скелетоны, пока загрузка не завершилась', () => {
    getCatalog.mockReturnValue(new Promise(() => {}))
    getChannels.mockReturnValue(new Promise(() => {}))

    expect(factory().findAll('.skeleton').length).toBeGreaterThan(0)
  })

  it('показывает пустое состояние, когда каталог пуст', async () => {
    getCatalog.mockResolvedValue([])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    expect(wrapper.findAll('.channel-card')).toHaveLength(0)
    expect(wrapper.text()).toContain('Каталог подключений пуст')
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

describe('SalesChannelsView: подключение, пауза и имя', () => {
  beforeEach(() => vi.clearAllMocks())

  it('открывает диалог по коду шаблона, без заранее созданного канала', async () => {
    setupLoadedData()
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[1].find('.btn-connect').trigger('click')

    expect(wrapper.findComponent({ name: 'CreateConnectionDialog' }).props()).toMatchObject({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
    })
  })

  it('передаёт в диалог сохранённый Client ID отклонённого подключения', async () => {
    getCatalog.mockResolvedValue([{ ...ozon, state: 'CredentialsRejected', clientId: '123456' }])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('.channel-card .btn-connect').trigger('click')

    expect(wrapper.findComponent({ name: 'CreateConnectionDialog' }).props()).toMatchObject({
      templateCode: 'ozon',
      existingClientId: '123456',
    })
  })

  it('не подставляет Client ID для несозданного канала', async () => {
    getCatalog.mockResolvedValue([{ ...ozon, state: 'Failed', clientId: '123456' }])
    getChannels.mockResolvedValue({ items: [] })

    const wrapper = factory()
    await flushPromises()

    await wrapper.find('.channel-card .btn-connect').trigger('click')

    expect(wrapper.findComponent({ name: 'CreateConnectionDialog' }).props('existingClientId')).toBeNull()
  })

  it('ставит паузу по идентификатору подключения и перечитывает данные', async () => {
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

  it('держит ошибку паузы в тосте и не перечитывает данные', async () => {
    setupLoadedData()
    pauseConnection.mockRejectedValue(new Error('Server error'))
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[0].find('.btn-pause').trigger('click')
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith('Не удалось приостановить подключение, попробуйте позже')
    expect(getCatalog).toHaveBeenCalledTimes(1)
  })

  it('переименовывает подключение через канал Catalog', async () => {
    setupLoadedData()
    renameChannel.mockResolvedValue(undefined)
    const wrapper = factory()
    await flushPromises()

    await wrapper.findAll('.channel-card')[0].find('.btn-rename').trigger('click')
    await flushPromises()

    expect(renameChannel).toHaveBeenCalledWith('channel-wb', 'Магазин')
    expect(getChannels).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalledWith('Название подключения обновлено')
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
      .mockResolvedValueOnce([{ ...ozon, state: 'Connected', connectionId: 'conn-ozon', channelId: 'channel-ozon' }])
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

  it('прекращает опрос провижининга после ухода со страницы', async () => {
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

    const callsBeforeUnmount = getCatalog.mock.calls.length

    wrapper.unmount()

    await vi.advanceTimersByTimeAsync(20_000)
    await flushPromises()

    expect(getCatalog.mock.calls.length).toBe(callsBeforeUnmount)
    expect(toast.warning).not.toHaveBeenCalled()
  })
})

describe('SalesChannelsView: свежесть данных', () => {
  beforeEach(() => vi.clearAllMocks())

  it('передаёт в карточку время последней синхронизации в поясе тенанта', async () => {
    getCatalog.mockResolvedValue([
      {
        ...wildberries,
        lastSyncAt: '2026-12-07T09:40:00Z',
        customerLegalName: 'ООО «Вселадица»',
      },
    ])
    getChannels.mockResolvedValue({ items: [channelWb] })

    const wrapper = factory()
    await flushPromises()

    const card = wrapper.findComponent({ name: 'ChannelCard' }).props('card')

    expect(card.lastSyncLabel).toBe('7 дек, 13:40')
  })
})
