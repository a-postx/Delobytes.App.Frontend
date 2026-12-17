import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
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
    templateCode: 'wildberries',
    channelId: 'channel-1',
    connectionId: 'conn-1',
    title: 'Wildberries',
    subtitle: 'Интеграция с Wildberries',
    channelName: 'Вселадица',
    state: 'Available',
    customerName: null,
    customerLegalName: null,
    customerInn: null,
    ...overrides,
  }

  return mount(ChannelCard, {
    props: { card },
    global: { stubs },
  })
}

type CardWrapper = ReturnType<typeof mountCard>

function footerButtons(wrapper: CardWrapper): string[] {
  return wrapper.findAll('.card-footer button').map(button => button.text())
}

function primaryButton(wrapper: CardWrapper) {
  return wrapper.find('.card-footer button.primary-action')
}

/** Меню рендерится в портал, поэтому пункты ищем в документе. */
async function openMenu(wrapper: CardWrapper): Promise<void> {
  await wrapper.find('[data-slot="dropdown-menu-trigger"]').trigger('click')
  await flushPromises()
}

function menuItemLabels(): string[] {
  return Array.from(document.querySelectorAll('[data-slot="dropdown-menu-item"]'))
    .map(item => item.textContent?.trim() ?? '')
}

async function chooseMenuAction(wrapper: CardWrapper, label: string): Promise<void> {
  await openMenu(wrapper)

  const item = Array.from(document.querySelectorAll('[data-slot="dropdown-menu-item"]'))
    .find(candidate => candidate.textContent?.trim() === label)

  expect(item).toBeTruthy()
  item!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flushPromises()
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('ChannelCard — состояние подключения', () => {
  it('подключённая карточка показывает магазин, аккаунт и действия кнопками', async () => {
    const wrapper = mountCard({
      state: 'Connected',
      customerName: 'ИП Якубина Ю. В.',
      customerLegalName: 'Вселадица',
      customerInn: '635003910281',
    })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Подключено')
    expect(badge.attributes('data-variant')).toBe('success')

    const logo = wrapper.find('.card-title img')
    expect(logo.attributes('src')).toBe('/connectors/wildberries.svg')
    expect(logo.attributes('alt')).toBe('Wildberries')
    expect(wrapper.find('.card-description').text()).toBe('Интеграция с Wildberries')

    expect(wrapper.text()).toContain('ИП Якубина Ю. В.')
    expect(wrapper.text()).toContain('Вселадица')
    expect(wrapper.text()).toContain('ИНН: 635003910281')

    expect(primaryButton(wrapper).exists()).toBe(false)

    await openMenu(wrapper)

    expect(menuItemLabels()).toEqual(['Обновить ключ', 'Приостановить'])
  })

  it('не показывает ключ доступа на карточке', () => {
    const wrapper = mountCard({ state: 'Connected' })

    expect(wrapper.text()).not.toContain('Ключ')
  })

  it('неподключённая карточка показывает нейтральный бейдж и кнопку подключения', () => {
    const wrapper = mountCard({ state: 'Available', channelId: null, connectionId: null, channelName: null })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не подключено')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(footerButtons(wrapper)).toEqual(['Подключить'])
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

  it('пауза показывается предупреждением и предлагает включение без ключа', async () => {
    const wrapper = mountCard({ state: 'Inactive' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Отключено')
    expect(badge.attributes('data-variant')).toBe('warning')
    expect(wrapper.text()).toContain('ключ сохранены')
    expect(primaryButton(wrapper).text()).toBe('Включить снова')

    await openMenu(wrapper)

    expect(menuItemLabels()).toEqual(['Обновить ключ'])
  })

  it('провал провижининга предлагает подключить заново', () => {
    const wrapper = mountCard({ state: 'Failed', connectionId: null, channelId: null })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Не удалось подключить')
    expect(badge.attributes('data-variant')).toBe('secondary')
    expect(footerButtons(wrapper)).toEqual(['Подключить заново'])
  })

  it('отклонённый ключ показывает остановленный импорт и предлагает обновить ключ', () => {
    const wrapper = mountCard({ state: 'CredentialsRejected' })

    const badge = wrapper.find('.badge')
    expect(badge.text()).toBe('Импорт остановлен')
    expect(badge.attributes('data-variant')).toBe('warning')
    expect(wrapper.text()).toContain('Маркетплейс отклонил ключ')
    expect(wrapper.text()).toContain('Канал и данные сохранены')
    expect(footerButtons(wrapper)).toEqual(['Обновить ключ'])
  })

  it('отклонённый ключ оставляет имя канала редактируемым', () => {
    const wrapper = mountCard({ state: 'CredentialsRejected' })

    expect(wrapper.find('.editable-title').exists()).toBe(true)
  })
})

describe('ChannelCard — логотип маркетплейса', () => {
  it('неизвестный шаблон показывается текстом вместо логотипа', () => {
    const wrapper = mountCard({ templateCode: 'unknown', title: 'Новый маркетплейс' })

    expect(wrapper.find('.card-title img').exists()).toBe(false)
    expect(wrapper.find('.card-title').text()).toBe('Новый маркетплейс')
  })
})

describe('ChannelCard — имя подключения', () => {
  it('показывает имя подключения строкой «Название», чуть крупнее прочего текста', () => {
    const wrapper = mountCard({ state: 'Connected' })

    const title = wrapper.find('.editable-title')
    expect(title.text()).toBe('Вселадица')
    expect(title.attributes('data-size')).toBe('sm')

    const labelRow = wrapper.find('.card-content > div')
    expect(labelRow.text()).toContain('Название:')
    expect(labelRow.classes()).toContain('text-sm')
  })

  it('позволяет изменить имя кликом по значению', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    await wrapper.find('.editable-title').trigger('click')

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
  it('«Подключить» — видимая кнопка, а не пункт меню', async () => {
    const wrapper = mountCard({ state: 'Available', channelId: null })

    expect(wrapper.find('[data-slot="dropdown-menu-trigger"]').exists()).toBe(false)

    await primaryButton(wrapper).trigger('click')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
  })

  it('«Обновить ключ» из меню открывает диалог по коду шаблона', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    await chooseMenuAction(wrapper, 'Обновить ключ')

    expect(wrapper.emitted('connect')).toEqual([['wildberries']])
  })

  it('пауза из меню отдаёт идентификатор подключения', async () => {
    const wrapper = mountCard({ state: 'Connected' })

    await chooseMenuAction(wrapper, 'Приостановить')

    expect(wrapper.emitted('pause')).toEqual([['conn-1']])
  })

  it('«Включить снова» отдаёт идентификатор подключения', async () => {
    const wrapper = mountCard({ state: 'Inactive' })

    await primaryButton(wrapper).trigger('click')

    expect(wrapper.emitted('resume')).toEqual([['conn-1']])
  })

  it('называет меню действием конкретного подключения', () => {
    const wrapper = mountCard({ state: 'Connected' })

    expect(wrapper.find('[data-slot="dropdown-menu-trigger"]').attributes('aria-label'))
      .toBe('Действия: Wildberries')
  })
})
