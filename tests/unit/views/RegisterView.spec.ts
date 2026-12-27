import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import RegisterView from '@/views/RegisterView.vue'

const registerMock = vi.fn()
const loginMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    register: (...args: unknown[]) => registerMock(...args),
    login: (...args: unknown[]) => loginMock(...args),
  },
}))

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/register', name: 'register', component: RegisterView },
      { path: '/setup-tenant', name: 'setup-tenant', component: { template: '<div>Setup</div>' } },
      { path: '/check-email', name: 'check-email', component: { template: '<div>Check</div>' } },
      { path: '/forgot-password', name: 'forgot-password', component: { template: '<div>Forgot</div>' } },
      { path: '/login', name: 'login', component: { template: '<div>Login</div>' } },
      { path: '/', component: { template: '<div>Home</div>' } },
    ],
  })
}

async function mountView() {
  const router = buildRouter()
  await router.push('/register')
  await router.isReady()

  const wrapper = mount(RegisterView, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

async function submit(wrapper: ReturnType<typeof mount>, email = 'user@example.com') {
  await wrapper.find('#email').setValue(email)
  await wrapper.find('#password').setValue('Secret123!Ab')
  await wrapper.find('#confirm-password').setValue('Secret123!Ab')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('RegisterView: регистрация и немедленный вход', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('после 202 выполняет login и уходит в настройку пространства', async () => {
    registerMock.mockResolvedValue({
      success: true,
      emailConfirmationRequired: true,
    })
    loginMock.mockResolvedValue({
      accessToken: 'jwt-token',
      userId: 'user-1',
      tenantId: null,
      requiresTenantSetup: true,
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'new@example.com')

    expect(registerMock).toHaveBeenCalledWith('new@example.com', 'Secret123!Ab')
    expect(loginMock).toHaveBeenCalledWith('new@example.com', 'Secret123!Ab')
    expect(localStorage.getItem('accessToken')).toBe('jwt-token')
    expect(localStorage.getItem('userId')).toBe('user-1')
    expect(router.currentRoute.value.path).toBe('/setup-tenant')
  })

  it('если login после регистрации не удался, уходит на /check-email без токена', async () => {
    registerMock.mockResolvedValue({
      success: true,
      emailConfirmationRequired: true,
    })
    loginMock.mockRejectedValue({
      response: {
        status: 401,
        data: {
          code: 'common.unauthorized',
          message: 'Неверный адрес или пароль.',
        },
      },
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'pending@example.com')

    expect(registerMock).toHaveBeenCalledWith('pending@example.com', 'Secret123!Ab')
    expect(loginMock).toHaveBeenCalledWith('pending@example.com', 'Secret123!Ab')
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(router.currentRoute.value.name).toBe('check-email')
    expect(router.currentRoute.value.query.email).toBe('pending@example.com')
  })

  it('не отправляет запрос, когда пароль не проходит политику', async () => {
    const { wrapper, router } = await mountView()

    await wrapper.find('#email').setValue('user@example.com')
    await wrapper.find('#password').setValue('Weak12')
    await wrapper.find('#confirm-password').setValue('Weak12')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Пароль должен содержать не менее 12 символов.')
    expect(registerMock).not.toHaveBeenCalled()
    expect(loginMock).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/register')
  })

  it('показывает ошибку регистрации и не вызывает login', async () => {
    registerMock.mockRejectedValue({
      response: {
        status: 422,
        data: {
          code: 'common.validation_failed',
          message: 'Проверьте корректность отправленных данных.',
        },
      },
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'broken@example.com')

    expect(loginMock).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Проверьте корректность отправленных данных.')
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(router.currentRoute.value.path).toBe('/register')
  })
})
