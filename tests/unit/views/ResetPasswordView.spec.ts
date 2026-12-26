import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import ResetPasswordView from '@/views/ResetPasswordView.vue'

const resetPasswordMock = vi.fn()
const clearCurrentUserMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    resetPassword: (...args: unknown[]) => resetPasswordMock(...args),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ clearCurrentUser: clearCurrentUserMock }),
}))

async function mountView(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/reset-password', name: 'reset-password', component: ResetPasswordView },
      { path: '/forgot-password', name: 'forgot-password', component: { template: '<div>Forgot</div>' } },
      { path: '/login', name: 'login', component: { template: '<div>Login</div>' } },
    ],
  })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(ResetPasswordView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

async function fill(wrapper: ReturnType<typeof mount>, password: string, confirm: string) {
  await wrapper.find('#password').setValue(password)
  await wrapper.find('#confirm-password').setValue(confirm)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('ResetPasswordView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => undefined)
    localStorage.clear()
  })

  it('не отправляет запрос, когда пароли не совпадают', async () => {
    const { wrapper } = await mountView('/reset-password?token=raw-token')

    await fill(wrapper, 'NewPassword123!', 'OtherPassword123!')

    expect(wrapper.text()).toContain('Пароли не совпадают')
    expect(resetPasswordMock).not.toHaveBeenCalled()
  })

  it('не отправляет запрос, когда новый пароль не проходит политику', async () => {
    const { wrapper } = await mountView('/reset-password?token=raw-token')

    await fill(wrapper, 'Weak12', 'Weak12')

    expect(wrapper.text()).toContain('Пароль должен содержать не менее 12 символов.')
    expect(resetPasswordMock).not.toHaveBeenCalled()
  })

  it('очищает сессию и уводит на вход после успешной смены', async () => {
    resetPasswordMock.mockResolvedValue(undefined)
    localStorage.setItem('accessToken', 'old-token')
    localStorage.setItem('tenantId', 'tenant-1')
    localStorage.setItem('userId', 'user-1')

    const { wrapper, router } = await mountView('/reset-password?token=raw-token')

    await fill(wrapper, 'NewPassword123!', 'NewPassword123!')

    expect(resetPasswordMock).toHaveBeenCalledWith('raw-token', 'NewPassword123!')
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(localStorage.getItem('tenantId')).toBeNull()
    expect(localStorage.getItem('userId')).toBeNull()
    expect(clearCurrentUserMock).toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.reset).toBe('done')
  })

  it('показывает экран недействительной ссылки по коду token_invalid', async () => {
    resetPasswordMock.mockRejectedValue({
      response: { data: { code: 'identity.user.token_invalid', message: 'Ссылка недействительна' } },
    })

    const { wrapper } = await mountView('/reset-password?token=raw-token')

    await fill(wrapper, 'NewPassword123!', 'NewPassword123!')

    expect(wrapper.text()).toContain('Ссылка недействительна')
    expect(wrapper.find('a[href="/forgot-password"]').exists()).toBe(true)
  })

  it('не отправляет форму без токена и сразу показывает недействительную ссылку', async () => {
    const { wrapper } = await mountView('/reset-password')

    expect(wrapper.text()).toContain('Ссылка недействительна')
    expect(resetPasswordMock).not.toHaveBeenCalled()
  })

  it('убирает токен из адресной строки', async () => {
    await mountView('/reset-password?token=raw-token')

    expect(window.history.replaceState).toHaveBeenCalled()
  })
})
