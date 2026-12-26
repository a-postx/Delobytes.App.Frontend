import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import LoginView from '@/views/LoginView.vue'
import { REDIRECT_STORAGE_KEY } from '@/utils/redirect'

const postMock = vi.fn()
const authorizeUrlMock = vi.fn()
const fetchCurrentUserMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    login: (...args: unknown[]) => postMock(...args),
    getOAuthAuthorizeUrl: (...args: unknown[]) => authorizeUrlMock(...args),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ fetchCurrentUser: fetchCurrentUserMock }),
}))

async function mountView(path = '/login') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/check-email', name: 'check-email', component: { template: '<div>Check</div>' } },
      { path: '/forgot-password', name: 'forgot-password', component: { template: '<div>Forgot</div>' } },
      { path: '/', component: { template: '<div>Home</div>' } },
    ],
  })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(LoginView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

async function submit(wrapper: ReturnType<typeof mount>, email = 'user@example.com') {
  await wrapper.find('#email').setValue(email)
  await wrapper.find('#password').setValue('Secret123!')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('LoginView: подтверждение адреса и сброс пароля', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('на 403 email_confirmation_required показывает действия и не сохраняет токен', async () => {
    postMock.mockRejectedValue({
      response: {
        data: {
          code: 'identity.user.email_confirmation_required',
          message: 'Подтвердите адрес электронной почты.',
        },
      },
    })

    const { wrapper } = await mountView()

    await submit(wrapper, 'pending@example.com')

    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(wrapper.text()).toContain('Отправить письмо ещё раз')
    expect(wrapper.text()).toContain('Восстановить доступ')

    const resendLink = wrapper.find('a[href^="/check-email"]')
    expect(resendLink.exists()).toBe(true)
    expect(resendLink.attributes('href')).toContain('email=pending@example.com')
  })

  it('показывает сообщение об успешном сбросе пароля по query reset=done', async () => {
    const { wrapper } = await mountView('/login?reset=done')

    expect(wrapper.text()).toContain('Пароль изменён. Войдите с новым паролем.')
  })
})

describe('LoginView: во время локального входа социальные кнопки не меняют подпись', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('оставляет кнопки Яндекс и Google активными с прежними названиями', async () => {
    postMock.mockReturnValue(new Promise(() => { /* запрос ещё выполняется */ }))

    const { wrapper } = await mountView()

    await wrapper.find('#email').setValue('user@example.com')
    await wrapper.find('#password').setValue('Secret123!')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('button[type="submit"]').text()).toBe('Вход...')
    expect(wrapper.find('[data-provider="yandex"]').text()).toBe('Яндекс')
    expect(wrapper.find('[data-provider="google"]').text()).toBe('Google')
    expect((wrapper.find('[data-provider="yandex"]').element as HTMLButtonElement).disabled).toBe(false)
    expect((wrapper.find('[data-provider="google"]').element as HTMLButtonElement).disabled).toBe(false)
    expect(wrapper.text()).not.toContain('Подождите...')
  })
})

describe('LoginView: старт OAuth-входа через бэкенд', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    authorizeUrlMock.mockReset()
    Object.defineProperty(window, 'location', {
      writable: true,
      value: {
        ...window.location,
        href: 'http://localhost:3000/login',
        origin: 'http://localhost:3000',
      },
    })
  })

  it.each([
    ['yandex', 'https://api.example.test/api/auth/yandex/authorize'],
    ['google', 'https://api.example.test/api/auth/google/authorize'],
  ])('кнопка %s уводит на бэкенд-старт и сохраняет адрес возврата', async (provider, authorizeUrl) => {
    authorizeUrlMock.mockReturnValue(authorizeUrl)

    const { wrapper } = await mountView('/login?redirect=/catalogs/suppliers')

    await wrapper.find(`[data-provider="${provider}"]`).trigger('click')
    await flushPromises()

    expect(authorizeUrlMock).toHaveBeenCalledWith(provider)
    expect(window.location.href).toBe(authorizeUrl)
    expect(sessionStorage.getItem(REDIRECT_STORAGE_KEY)).toBe('/catalogs/suppliers')
  })

  it('старт OAuth сбрасывает предыдущее сообщение об ошибке', async () => {
    authorizeUrlMock.mockReturnValue('https://api.example.test/api/auth/yandex/authorize')
    postMock.mockRejectedValue({
      response: {
        data: {
          code: 'common.unauthorized',
          message: 'Неверный email или пароль.',
        },
      },
    })

    const { wrapper } = await mountView()

    await submit(wrapper)
    expect(wrapper.text()).toContain('Неверный email или пароль.')

    await wrapper.find('[data-provider="yandex"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('Неверный email или пароль.')
  })
})
