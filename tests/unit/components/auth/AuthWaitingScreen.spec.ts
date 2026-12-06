import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AuthWaitingScreen from '@/components/auth/AuthWaitingScreen.vue'

/**
 * Экран ожидания OAuth: вместо спиннера — карточка статуса с прогресс-полосой,
 * текст фиксирован, а маркетплейс подставляется пропсом providerName.
 */
const stubs = {
  RouterLink: {
    props: ['to'],
    template: '<a class="router-link" :data-to="to"><slot /></a>',
  },
}

function factory(props: Record<string, unknown> = {}) {
  return mount(AuthWaitingScreen, {
    props,
    global: { stubs },
  })
}

describe('AuthWaitingScreen — текст по умолчанию', () => {
  it('показывает заголовок и объяснение с провайдером по умолчанию', () => {
    const wrapper = factory()

    expect(wrapper.text()).toContain('Почти готово')
    expect(wrapper.text()).toContain('Проверяем ответ Яндекс ID и загружаем профиль.')
  })

  it('подставляет имя провайдера в подпись и объяснение', () => {
    const wrapper = factory({ providerName: 'VK ID' })

    expect(wrapper.text()).toContain('VK ID')
    expect(wrapper.text()).toContain('Проверяем ответ VK ID и загружаем профиль.')
    expect(wrapper.text()).not.toContain('Яндекс ID')
  })
})

describe('AuthWaitingScreen — доступность', () => {
  it('объявляет область статуса вежливой для скринридера', () => {
    const wrapper = factory()
    const status = wrapper.find('[role="status"]')

    expect(status.exists()).toBe(true)
    expect(status.attributes('aria-live')).toBe('polite')
  })

  it('держит прогресс-полосу внутри области статуса', () => {
    const wrapper = factory()
    const progress = wrapper.find('[role="status"] [role="progressbar"]')

    expect(progress.exists()).toBe(true)
    expect(progress.attributes('aria-label')).toBe('Загрузка профиля')
    expect(progress.find('.auth-waiting__bar').exists()).toBe(true)
  })

  it('не использует удалённый спиннер', () => {
    const wrapper = factory()

    expect(wrapper.find('.app-spinner').exists()).toBe(false)
  })
})

describe('AuthWaitingScreen — выход из ожидания', () => {
  it('предлагает вернуться на страницу входа', () => {
    const wrapper = factory()
    const link = wrapper.find('.router-link')

    expect(link.exists()).toBe(true)
    expect(link.attributes('data-to')).toBe('/login')
    expect(link.text()).toContain('Вернуться на страницу входа')
  })
})
