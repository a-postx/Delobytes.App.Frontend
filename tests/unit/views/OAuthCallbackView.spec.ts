import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import type { Router } from 'vue-router'
import OAuthCallbackView from '@/views/OAuthCallbackView.vue'
import {
  OAUTH_PROVIDERS,
  type OAuthProviderConfig,
  type OAuthProviderId,
} from '@/utils/oauthProviders'

let exchangeTicketMock: ReturnType<typeof vi.fn>
let useCurrentUserMock: () => { fetchCurrentUser: ReturnType<typeof vi.fn> }

vi.mock('@/services/api', () => ({
  authApi: {
    exchangeOAuthTicket: (...args: unknown[]) => exchangeTicketMock(...args),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => useCurrentUserMock(),
}))

interface MountedCallback {
  wrapper: ReturnType<typeof mount>
  router: Router
}

function buildRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/auth/google/callback',
        component: OAuthCallbackView,
        meta: { oauthProvider: 'google' },
      },
      {
        path: '/auth/yandex/callback',
        component: OAuthCallbackView,
        meta: { oauthProvider: 'yandex' },
      },
      { path: '/', component: { template: '<div>Home</div>' } },
      { path: '/setup-tenant', component: { template: '<div>Setup</div>' } },
      { path: '/invite', name: 'accept-invitation', component: { template: '<div>Invite</div>' } },
      { path: '/login', component: { template: '<div>Login</div>' } },
    ],
  })
}

function setQueryParams(params: Record<string, string>): void {
  Object.defineProperty(window, 'location', {
    writable: true,
    value: {
      ...window.location,
      search: '?' + new URLSearchParams(params).toString(),
      origin: 'http://localhost:3000',
    },
  })
}

async function mountCallback(providerConfig: OAuthProviderConfig): Promise<MountedCallback> {
  const router: Router = buildRouter()
  await router.push(providerConfig.callbackPath)
  await router.isReady()

  const wrapper = mount(OAuthCallbackView, {
    global: { plugins: [router] },
  })

  return { wrapper, router }
}

const providers: ReadonlyArray<OAuthProviderConfig> = [
  OAUTH_PROVIDERS.google,
  OAUTH_PROVIDERS.yandex,
]

describe('OAuthCallbackView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    localStorage.clear()

    exchangeTicketMock = vi.fn()
    useCurrentUserMock = () => ({ fetchCurrentUser: vi.fn() })
  })

  describe.each(providers)('провайдер $id', (provider: OAuthProviderConfig) => {
    it('показывает сообщение об отмене при error=oauth_denied', async () => {
      setQueryParams({ error: 'oauth_denied' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain(`Вы отменили вход через ${provider.displayName}.`)
    })

    it('показывает сообщение об истёкшей сессии при error=oauth_state_invalid', async () => {
      setQueryParams({ error: 'oauth_state_invalid' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain('Сессия входа истекла. Попробуйте войти ещё раз.')
      expect(exchangeTicketMock).not.toHaveBeenCalled()
    })

    it('показывает сообщение о недоступности провайдера при error=oauth_provider_unavailable', async () => {
      setQueryParams({ error: 'oauth_provider_unavailable' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain(`Вход через ${provider.genitiveName} временно недоступен.`)
    })

    it('показывает общее сообщение при error=oauth_failed', async () => {
      setQueryParams({ error: 'oauth_failed' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain(`Не удалось войти через ${provider.displayName}.`)
    })

    it('не показывает произвольный текст ошибки из query', async () => {
      setQueryParams({ error: '<script>alert(1)</script>' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).not.toContain('script')
      expect(wrapper.text()).toContain('Не удалось завершить вход. Попробуйте ещё раз.')
    })

    it('требует тикет входа', async () => {
      setQueryParams({})

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain(`Не получен тикет входа от ${provider.genitiveName}.`)
      expect(exchangeTicketMock).not.toHaveBeenCalled()
    })

    it('показывает индикатор загрузки до ответа бэкенда', async () => {
      exchangeTicketMock = vi.fn(() => new Promise(() => { /* never resolves */ }))
      setQueryParams({ ticket: 'login-ticket' })

      const providerLabel: string = provider.id === 'yandex' ? 'Яндекс ID' : provider.displayName
      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.find('[role="status"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Почти готово')
      expect(wrapper.text()).toContain(`Проверяем ответ ${providerLabel} и загружаем профиль.`)
      expect(wrapper.find('a[href="/login"]').text()).toContain('Вернуться на страницу входа')
    })

    it('обменивает тикет и сохраняет сессию, уходит на главную', async () => {
      exchangeTicketMock = vi.fn().mockResolvedValue({
        accessToken: `${provider.id}-jwt`,
        userId: `user-${provider.id}`,
        tenantId: `tenant-${provider.id}`,
        requiresTenantSetup: false,
      })

      const fetchMock = vi.fn().mockResolvedValue(undefined)
      useCurrentUserMock = () => ({ fetchCurrentUser: fetchMock })

      setQueryParams({ ticket: `${provider.id}-login-ticket` })

      const { router } = await mountCallback(provider)
      await flushPromises()

      expect(exchangeTicketMock).toHaveBeenCalledOnce()
      expect(exchangeTicketMock).toHaveBeenCalledWith(`${provider.id}-login-ticket`)
      expect(localStorage.getItem('accessToken')).toBe(`${provider.id}-jwt`)
      expect(localStorage.getItem('userId')).toBe(`user-${provider.id}`)
      expect(localStorage.getItem('tenantId')).toBe(`tenant-${provider.id}`)
      expect(fetchMock).toHaveBeenCalledOnce()
      expect(router.currentRoute.value.path).toBe('/')
    })

    it('уходит на /setup-tenant, когда требуется создать пространство', async () => {
      exchangeTicketMock = vi.fn().mockResolvedValue({
        accessToken: 'temporary-token',
        userId: 'new-user',
        requiresTenantSetup: true,
      })
      setQueryParams({ ticket: 'login-ticket' })

      const { router } = await mountCallback(provider)
      await flushPromises()

      expect(router.currentRoute.value.path).toBe('/setup-tenant')
    })

    it('приглашение приоритетнее создания пространства', async () => {
      exchangeTicketMock = vi.fn().mockResolvedValue({
        accessToken: 'temporary-token',
        userId: 'invited-user',
        tenantId: null,
        requiresTenantSetup: true,
      })
      sessionStorage.setItem('pendingInvitationToken', `invite-${provider.id}`)
      setQueryParams({ ticket: 'login-ticket' })

      const { router } = await mountCallback(provider)
      await flushPromises()

      expect(router.currentRoute.value.path).toBe('/invite')
      expect(router.currentRoute.value.query.token).toBe(`invite-${provider.id}`)
      expect(localStorage.getItem('tenantId')).toBeNull()
    })

    it('показывает сообщение бэкенда при ошибке обмена тикета', async () => {
      exchangeTicketMock = vi.fn().mockRejectedValue({
        response: { data: { message: 'Сессия входа истекла. Войдите ещё раз.' } },
      })
      setQueryParams({ ticket: 'login-ticket' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain('Сессия входа истекла. Войдите ещё раз.')
    })

    it('показывает запасное сообщение, если бэкенд не вернул текст', async () => {
      exchangeTicketMock = vi.fn().mockRejectedValue(new Error('Network Error'))
      setQueryParams({ ticket: 'login-ticket' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      expect(wrapper.text()).toContain(`Не удалось выполнить вход через ${provider.displayName}.`)
    })

    it('даёт ссылку возврата на страницу входа при ошибке', async () => {
      setQueryParams({ error: 'oauth_failed' })

      const { wrapper } = await mountCallback(provider)
      await flushPromises()

      const link = wrapper.find('a[href="/login"]')
      expect(link.exists()).toBe(true)
      expect(link.text()).toContain('Вернуться на страницу входа')
    })
  })
})

describe('resolveOAuthProvider', () => {
  it('возвращает конфигурацию для известных провайдеров', async () => {
    const { resolveOAuthProvider } = await import('@/utils/oauthProviders')

    expect(resolveOAuthProvider('google').callbackPath).toBe('/auth/google/callback')
    expect(resolveOAuthProvider('yandex').callbackPath).toBe('/auth/yandex/callback')
  })

  it('падает на неизвестном провайдере, а не уходит молча в дефолт', async () => {
    const { resolveOAuthProvider } = await import('@/utils/oauthProviders')

    expect(() => resolveOAuthProvider('vk' as OAuthProviderId)).toThrow(/Неизвестный OAuth-провайдер/)
  })
})
