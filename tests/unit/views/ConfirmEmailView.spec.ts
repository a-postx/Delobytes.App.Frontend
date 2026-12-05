import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import ConfirmEmailView from '@/views/ConfirmEmailView.vue'

const confirmEmailMock = vi.fn()
const fetchCurrentUserMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    confirmEmail: (...args: unknown[]) => confirmEmailMock(...args),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ fetchCurrentUser: fetchCurrentUserMock }),
}))

async function mountView(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/confirm-email', name: 'confirm-email', component: ConfirmEmailView },
      { path: '/check-email', name: 'check-email', component: { template: '<div>Check</div>' } },
      { path: '/login', component: { template: '<div>Login</div>' } },
      { path: '/', component: { template: '<div>Home</div>' } },
    ],
  })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(ConfirmEmailView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

describe('ConfirmEmailView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => undefined)
    localStorage.clear()
    confirmEmailMock.mockResolvedValue(undefined)
    fetchCurrentUserMock.mockResolvedValue(undefined)
  })

  it('подтверждает адрес, обновляет пользователя и возвращает в приложение при активной сессии', async () => {
    localStorage.setItem('accessToken', 'jwt-token')

    const { router } = await mountView('/confirm-email?token=raw-token')

    expect(confirmEmailMock).toHaveBeenCalledWith('raw-token')
    expect(fetchCurrentUserMock).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('без сессии предлагает войти', async () => {
    const { wrapper, router } = await mountView('/confirm-email?token=raw-token')

    expect(wrapper.text()).toContain('Войдите, чтобы продолжить')
    expect(fetchCurrentUserMock).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/confirm-email')
  })

  it('показывает экран недействительной ссылки при ошибке токена', async () => {
    confirmEmailMock.mockRejectedValue({
      response: { data: { code: 'identity.user.token_invalid' } },
    })

    const { wrapper } = await mountView('/confirm-email?token=bad-token')

    expect(wrapper.text()).toContain('Ссылка недействительна')
    expect(wrapper.find('a[href="/check-email"]').exists()).toBe(true)
  })

  it('без токена сразу показывает недействительную ссылку', async () => {
    const { wrapper } = await mountView('/confirm-email')

    expect(wrapper.text()).toContain('Ссылка недействительна')
    expect(confirmEmailMock).not.toHaveBeenCalled()
  })

  it('убирает токен из адресной строки', async () => {
    await mountView('/confirm-email?token=raw-token')

    expect(window.history.replaceState).toHaveBeenCalled()
  })
})
