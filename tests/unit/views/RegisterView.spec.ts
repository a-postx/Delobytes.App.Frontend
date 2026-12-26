import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import RegisterView from '@/views/RegisterView.vue'

const registerMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    register: (...args: unknown[]) => registerMock(...args),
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

describe('RegisterView: три исхода регистрации', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('201: сохраняет сессию и уходит в настройку пространства', async () => {
    registerMock.mockResolvedValue({
      userId: 'user-1',
      accessToken: 'jwt-token',
      tenantId: null,
      requiresTenantSetup: true,
      success: true,
      emailConfirmationRequired: true,
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'new@example.com')

    expect(localStorage.getItem('accessToken')).toBe('jwt-token')
    expect(localStorage.getItem('userId')).toBe('user-1')
    expect(router.currentRoute.value.path).toBe('/setup-tenant')
  })

  it('202: не сохраняет токен и уходит на /check-email с адресом', async () => {
    registerMock.mockResolvedValue({
      userId: null,
      accessToken: null,
      tenantId: null,
      requiresTenantSetup: false,
      success: true,
      emailConfirmationRequired: true,
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'pending@example.com')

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
    expect(router.currentRoute.value.path).toBe('/register')
  })

  it('409: показывает ссылку на восстановление пароля и не сохраняет сессию', async () => {
    registerMock.mockRejectedValue({
      response: {
        data: {
          code: 'identity.user.email_conflict',
          message: 'Аккаунт с таким email уже существует.',
        },
      },
    })

    const { wrapper, router } = await mountView()

    await submit(wrapper, 'taken@example.com')

    expect(wrapper.text()).toContain('Аккаунт с таким адресом уже существует')
    expect(wrapper.find('a[href="/forgot-password"]').exists()).toBe(true)
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(router.currentRoute.value.path).toBe('/register')
  })
})
