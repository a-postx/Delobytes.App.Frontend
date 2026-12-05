import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import LoginView from '@/views/LoginView.vue'

const postMock = vi.fn()
const fetchCurrentUserMock = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: () => ({ post: (...args: unknown[]) => postMock(...args) }),
  extractErrorCode: (error: unknown) =>
    (error as { response?: { data?: { code?: string } } })?.response?.data?.code ?? null,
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
