import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ChannelCard from '@/components/features/ChannelCard.vue'
import type { SalesChannelCardModel } from '@/components/features/ChannelCard.vue'

const stubs = {
  Card: { template: '<div class="card"><slot /></div>' },
  CardHeader: { template: '<div class="card-header"><slot /></div>' },
  CardTitle: { template: '<h3 class="card-title"><slot /></h3>' },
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
    props: ['title', 'disabled', 'size'],
    emits: ['save'],
    template: '<button class="editable-title" :data-size="size" @click="$emit(\'save\', \'Магазин\')">{{ title }}</button>',
  },
}

function mountCard(overrides: Partial<SalesChannelCardModel> = {}) {
  const card: SalesChannelCardModel = {
    key: 'wildberries',
    channelId: 'channel-1',
    connectionId: 'conn-1',
    title: 'Wildberries',
    subtitle: 'Интеграция с Wildberries',
    channelName: 'Вселадица',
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
    const wrapper = mountCard({ state: 'Available', channelId: null, connectionId: null, channelName: null })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не подключено')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.find('.card-footer').text()).toContain('Подключить')
  })

  it('«Подключается…» показывается нейтральным цветом, как и «Не подключено»', () => {
    const wrapper = mountCard({ state: 'Provisioning' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Подключается…')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.text()).toContain('Создаём канал')
  })

  it('во время провижининга карточка не предлагает действий', () => {
    const wrapper = mountCard({ state: 'Provisioning' })

    expect(wrapper.findAll('.card-footer button')).toHaveLength(0)
  })

  it('пауза показывается предупреждением и предлагает включение без ключа', () => {
    const wrapper = mountCard({ state: 'Inactive', maskedApiKey: '******4f7a2c' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Отключено')
    expect(badge.attributes('data-variant')).toBe('warning')
    expect(wrapper.text()).toContain('ключ сохранены')
    expect(wrapper.find('.card-footer').text()).toContain('Включить снова')
  })

  it('провал провижининга предлагает подключить заново', () => {
    const wrapper = mountCard({ state: 'Failed', connectionId: null, channelId: null })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не удалось подключить')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(wrapper.find('.card-footer').text()).toContain('Подключить заново')
  })

  it('отклонённый ключ показывает остановленный импорт и предлагает обновить ключ', () => {
    const wrapper = mountCard({ state: 'CredentialsRejected', maskedApiKey: '******4f7a2c' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Импорт остановлен')
    expect(badge.attributes('data-variant')).toBe('warning')
    expect(wrapper.text()).toContain('Маркетплейс отклонил ключ')
    expect(wrapper.text()).toContain('Канал и данные сохранены')
    expect(wrapper.find('.card-footer').text()).toContain('Обновить ключ')
    expect(wrapper.find('.card-footer').text()).not.toContain('Включить снова')
    expect(wrapper.find('.card-footer').text()).not.toContain('Подключить заново')
  })

  it('отклонённый ключ оставляет имя канала редактируемым', () => {
    const wrapper = mountCard({ state: 'CredentialsRejected' })

    expect(wrapper.find('.editable-title').exists()).toBe(true)
  })

  it('название маркетплейса остаётся заголовком карточки', () => {
    const wrapper = mountCard({ state: 'Connected' })

    expect(wrapper.find('.card-title').text()).toBe('Wildberries')
    expect(wrapper.find('.card-description').text()).toBe('Интеграция с Wildberries')
  })
})

describe('ChannelCard — имя подключения', () => {
  it('показывает имя подключения и позволяет его изменить', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    const title = wrapper.find('.editable-title')
    expect(title.text()).toBe('Вселадица')
    expect(title.attributes('data-size')).toBe('sm')

    await title.trigger('click')

    expect(wrapper.emitted('rename')).toEqual([['channel-1', 'Магазин']])
  })

  it('не показывает имя, пока канала ещё нет', () => {
    const wrapper = mountCard({ state: 'Available', channelId: null, channelName: null })

    expect(wrapper.find('.editable-title').exists()).toBe(false)
  })

  it('не предлагает переименование, пока канал не подтверждён Catalog', () => {
    const wrapper = mountCard({ state: 'Provisioning', channelId: 'channel-1', channelName: null })

    expect(wrapper.find('.editable-title').exists()).toBe(false)
  })
})

describe('ChannelCard — действия', () => {
  it('«Подключить» отдаёт код шаблона', async () => {
    const wrapper = mountCard({ state: 'Available', channelId: null })

    await wrapper.findAll('.card-footer button')[0].trigger('click')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
  })

  it('«Обновить ключ» открывает диалог по коду шаблона', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    const replaceButton = wrapper.findAll('.card-footer button').find(button => button.text() === 'Обновить ключ')
    await replaceButton!.trigger('click')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
    expect(wrapper.find('.card-footer').text()).not.toContain('Заменить ключ')
  })

  it('«Обновить ключ» после отклонения ключа отдаёт код шаблона', async () => {
    const wrapper = mountCard({ state: 'CredentialsRejected' })

    const replaceButton = wrapper.findAll('.card-footer button').find(button => button.text() === 'Обновить ключ')
    await replaceButton!.trigger('click')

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
})
