import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ChannelCard from '@/components/features/ChannelCard.vue'
import type { SalesChannelCardModel } from '@/components/features/ChannelCard.vue'

const stubs = {
  Card: { template: '<div class="card"><slot /></div>' },
  CardHeader: { template: '<div class="card-header"><slot /></div>' },
  CardDescription: { template: '<p class="card-description"><slot /></p>' },
  CardContent: { template: '<div class="card-content"><slot /></div>' },
  CardFooter: { template: '<div class="card-footer"><slot /></div>' },
  Badge: {
    props: ['variant'],
    template: '<span class="badge" :data-variant="variant"><slot /></span>',
  },
  Button: {
    props: ['disabled', 'variant'],
    emits: ['click'],
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  Spinner: { template: '<span class="spinner" />' },
  EditableChannelTitle: {
    props: ['title', 'disabled'],
    emits: ['save'],
    template: '<button class="editable-title" @click="$emit(\'save\', \'Новое имя\')">{{ title }}</button>',
  },
}

function mountCard(overrides: Partial<SalesChannelCardModel> = {}) {
  const card: SalesChannelCardModel = {
    key: 'wildberries',
    kind: 'template',
    channelId: 'channel-1',
    connectionId: 'conn-1',
    title: 'Wildberries',
    subtitle: 'Интеграция с маркетплейсом',
    state: 'Available',
    maskedApiKey: null,
    customerName: null,
    customerLegalName: null,
    customerInn: null,
    lastSyncAt: null,
    ...overrides,
  }

  return mount(ChannelCard, {
    props: { card },
    global: { stubs },
  })
}

describe('ChannelCard — состояние подключения', () => {
  it('подключённая карточка показывает бейдж «Подключено» и данные аккаунта', () => {
    const wrapper = mountCard({
      state: 'Connected',
      maskedApiKey: '******4f7a2c',
      customerName: 'ИП Иванов И. И.',
      customerInn: '771234567890',
    })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Подключено')
    expect(badge.attributes('data-variant')).toBe('success')
    expect(wrapper.text()).toContain('ИП Иванов И. И.')
    expect(wrapper.text()).toContain('771234567890')
    expect(wrapper.text()).toContain('******4f7a2c')
  })

  it('неподключённая карточка показывает нейтральный бейдж и кнопку подключения', () => {
    const wrapper = mountCard()

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не подключено')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.text()).toContain('Подключить')
  })

  it('«Подключается…» показывается нейтральным цветом, как и «Не подключено»', () => {
    const wrapper = mountCard({ state: 'Provisioning' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Подключается…')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.text()).toContain('Создаём канал')
    expect(wrapper.find('.card-footer').exists()).toBe(true)
  })

  it('во время провижининга карточка не предлагает действий', () => {
    const wrapper = mountCard({
      state: 'Provisioning',
      connectionId: 'conn-1',
      channelId: 'channel-1',
    })

    expect(wrapper.findAll('.card-footer button')).toHaveLength(0)
  })

  it('пауза показывается предупреждением и предлагает включение без ключа', () => {
    const wrapper = mountCard({
      state: 'Inactive',
      maskedApiKey: '******4f7a2c',
    })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Отключено')
    expect(badge.attributes('data-variant')).toBe('warning')
    expect(wrapper.text()).toContain('ключ сохранён')
    expect(wrapper.find('.card-footer').text()).toContain('Включить снова')
  })

  it('провал провижининга предлагает подключить заново', () => {
    const wrapper = mountCard({ state: 'Failed', connectionId: null, channelId: null })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не удалось подключить')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.find('.card-footer').text()).toContain('Подключить заново')
  })

  it('собственный канал помечен «Без API» и не предлагает подключения', () => {
    const wrapper = mountCard({
      key: 'channel-custom',
      kind: 'custom',
      channelId: 'channel-custom',
      connectionId: null,
      title: 'Свой магазин',
      state: 'CustomNoApi',
    })

    expect(wrapper.find('.badge').text()).toBe('Без API')
    expect(wrapper.find('.card-footer button').exists()).toBe(false)
    expect(wrapper.find('.editable-title').exists()).toBe(true)
  })
})

describe('ChannelCard — действия', () => {
  it('«Подключить» отдаёт код шаблона', async () => {
    const wrapper = mountCard()

    await wrapper.findAll('.card-footer button')[0].trigger('click')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
  })

  it('«Приостановить» отдаёт идентификатор подключения', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    const pauseButton = wrapper.findAll('.card-footer button').find(button => button.text() === 'Приостановить')
    await pauseButton!.trigger('click')

    expect(wrapper.emitted('pause')).toEqual([['conn-1']])
  })

  it('«Включить снова» отдаёт идентификатор подключения', async () => {
    const wrapper = mountCard({ state: 'Inactive' })

    const resumeButton = wrapper.findAll('.card-footer button').find(button => button.text() === 'Включить снова')
    await resumeButton!.trigger('click')

    expect(wrapper.emitted('resume')).toEqual([['conn-1']])
  })

  it('«Заменить ключ» открывает диалог по коду шаблона', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    const replaceButton = wrapper.findAll('.card-footer button').find(button => button.text() === 'Заменить ключ')
    await replaceButton!.trigger('click')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
  })

  it('переименование собственного канала отдаёт идентификатор и имя', async () => {
    const wrapper = mountCard({
      key: 'channel-custom',
      kind: 'custom',
      channelId: 'channel-custom',
      connectionId: null,
      title: 'Свой магазин',
      state: 'CustomNoApi',
    })

    await wrapper.find('.editable-title').trigger('click')

    expect(wrapper.emitted('rename')).toEqual([['channel-custom', 'Новое имя']])
  })
})
