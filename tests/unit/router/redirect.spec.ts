import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import type { Router, RouteRecordRaw } from 'vue-router'
import LoginView from '@/views/LoginView.vue'
import RegisterView from '@/views/RegisterView.vue'
import SetupTenantView from '@/views/SetupTenantView.vue'
import routes from '@/router/routes'
import navigationGuard from '@/router/guards'
import { REDIRECT_STORAGE_KEY } from '@/utils/redirect'

// ── Mocks ────────────────────────────────────────────────────────────────────

let postMock: ReturnType<typeof vi.fn>
let fetchCurrentUserMock: ReturnType<typeof vi.fn>
let registerMock: ReturnType<typeof vi.fn>

vi.mock('@/services/api', () => ({
  authApi: {
    register: (...args: unknown[]) => registerMock(...args),
    resendConfirmation: vi.fn(),
  },
}))

vi.mock('@/composables/useApi', () => ({
  useApi: () => ({ post: postMock, get: vi.fn(), put: vi.fn(), delete: vi.fn(), execute: vi.fn() }),
  extractErrorCode: (error: unknown) =>
    (error as { response?: { data?: { code?: string } } })?.response?.data?.code ?? null,
  extractErrorMessage: (error: unknown, fallback: string) =>
    (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback,
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ fetchCurrentUser: fetchCurrentUserMock }),
}))

// ── Helpers ──────────────────────────────────────────────────────────────────

function createTestRouter(): Router {
  const router: Router = createRouter({
    history: createMemoryHistory(),
    routes: routes as RouteRecordRaw[],
  })
  router.beforeEach(navigationGuard)
  return router
}

async function mountAt(component: unknown, path: string) {
  const router: Router = createTestRouter()
  await router.push(path)
  await router.isReady()

  const wrapper = mount(component as never, { global: { plugins: [router] } })
  await flushPromises()

  return { wrapper, router }
}

async function waitForPath(router: Router, path: string): Promise<void> {
  await vi.waitFor(
    () => {
      expect(router.currentRoute.value.path).toBe(path)
    },
    { timeout: 15000, interval: 50 },
  )
}

describe('гард: адрес возврата', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('кладёт исходный адрес в query при редиректе на вход', async () => {
    const router: Router = createTestRouter()
    await router.push('/catalogs/suppliers?tab=prices')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/catalogs/suppliers?tab=prices')
  })

  it('кладёт в query полный путь с якорем', async () => {
    const router: Router = createTestRouter()
    await router.push('/settings#profile')
    await router.isReady()

    expect(router.currentRoute.value.query.redirect).toBe('/settings#profile')
  })

  it('сохраняет путь с query и якорем целиком, без обрыва по &', async () => {
    const router: Router = createTestRouter()
    await router.push('/catalogs/suppliers?tab=prices&page=2#top')
    await router.isReady()

    // Значение должно вернуться ровно таким, каким ушло: обрыв по & или #
    // вернул бы пользователя не на ту страницу.
    expect(router.currentRoute.value.query.redirect).toBe('/catalogs/suppliers?tab=prices&page=2#top')
    expect(sessionStorage.getItem(REDIRECT_STORAGE_KEY)).toBe('/catalogs/suppliers?tab=prices&page=2#top')
  })

  it('не сохраняет адрес возврата для «не найдено» — возвращаться туда незачем', async () => {
    const router: Router = createTestRouter()
    await router.push('/no-such-page')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('not-found')
    expect(router.currentRoute.value.query.redirect).toBeUndefined()
  })

  it('дублирует адрес в sessionStorage — query не переживёт уход на OAuth', async () => {
    const router: Router = createTestRouter()
    await router.push('/catalogs/suppliers')
    await router.isReady()

    expect(sessionStorage.getItem(REDIRECT_STORAGE_KEY)).toBe('/catalogs/suppliers')
  })

  it('не подставляет адрес возврата для страницы «не найдено»', async () => {
    const router: Router = createTestRouter()
    await router.push('/definitely-not-a-page')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('not-found')
    expect(sessionStorage.getItem(REDIRECT_STORAGE_KEY)).toBeNull()
  })

  it('авторизованного не отправляет на вход и не portит адрес', async () => {
    localStorage.setItem('accessToken', 'test-token')
    const router: Router = createTestRouter()
    await router.push('/catalogs/suppliers')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('suppliers')
    expect(sessionStorage.getItem(REDIRECT_STORAGE_KEY)).toBeNull()
  }, 30000)
})

describe('LoginView: возврат после входа', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()

    postMock = vi.fn().mockResolvedValue({
      accessToken: 'token',
      userId: 'user-1',
      tenantId: 'tenant-1',
    })
    registerMock = vi.fn().mockResolvedValue({
      userId: 'user-1',
      accessToken: 'token',
      tenantId: 'tenant-1',
      requiresTenantSetup: false,
      success: true,
      emailConfirmationRequired: true,
    })
    fetchCurrentUserMock = vi.fn()
  })

  it('возвращает на адрес из query', async () => {
    const { wrapper, router } = await mountAt(RegisterView, '/register?redirect=/catalogs/components')

    await wrapper.findComponent({ name: 'SignupForm' }).vm.$emit('submit')
    await waitForPath(router, '/catalogs/components')
  }, 30000)

  it('игнорирует внешний адрес', async () => {
    const { wrapper, router } = await mountAt(RegisterView, '/register?redirect=//evil.com')

    await wrapper.findComponent({ name: 'SignupForm' }).vm.$emit('submit')
    await waitForPath(router, '/')
  }, 30000)
})

describe('SetupTenantView: возврат после создания пространства', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('accessToken', 'token')

    postMock = vi.fn().mockResolvedValue({
      accessToken: 'new-token',
      tenantId: 'tenant-2',
    })
    fetchCurrentUserMock = vi.fn()
  })

  it('возвращает на сохранённый адрес после создания пространства', async () => {
    sessionStorage.setItem(REDIRECT_STORAGE_KEY, '/catalogs/suppliers')

    const { wrapper, router } = await mountAt(SetupTenantView, '/setup-tenant')

    await wrapper.findComponent({ name: 'CreateTenantForm' }).vm.$emit('submit')
    await waitForPath(router, '/catalogs/suppliers')
  }, 30000)

  it('уходит на главную, если адрес возврата не сохранялся', async () => {
    const { wrapper, router } = await mountAt(SetupTenantView, '/setup-tenant')

    await wrapper.findComponent({ name: 'CreateTenantForm' }).vm.$emit('submit')
    await waitForPath(router, '/')
  }, 30000)
})
