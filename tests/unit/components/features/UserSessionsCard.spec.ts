import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import UserSessionsCard from '@/components/features/UserSessionsCard.vue'
import { sessionsApi } from '@/services/api'

vi.mock('@/services/api', () => ({
  sessionsApi: {
    getSessions: vi.fn(),
    revokeSession: vi.fn(),
  },
}))

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const sessions = [
  {
    id: 'session-current',
    createdAt: '2026-01-01T10:00:00Z',
    lastUsedAt: '2026-01-02T11:30:00Z',
    expiresAt: '2026-02-01T10:00:00Z',
    userAgent: 'Mozilla/5.0 CurrentBrowser',
    ipAddress: '127.0.0.1',
    isCurrent: true,
  },
  {
    id: 'session-other',
    createdAt: '2026-01-01T12:00:00Z',
    lastUsedAt: '2026-01-02T09:00:00Z',
    expiresAt: '2026-02-01T12:00:00Z',
    userAgent: 'Mozilla/5.0 OtherBrowser',
    ipAddress: '203.0.113.5',
    isCurrent: false,
  },
]

const buildResponse = (items: typeof sessions, overrides: Partial<Record<string, unknown>> = {}) => ({
  items,
  totalCount: items.length,
  page: 1,
  pageSize: 10,
  hasMore: false,
  ...overrides,
})

const findButtonByText = (wrapper: ReturnType<typeof mount>, text: string) => {
  const button = wrapper.findAll('button').find((candidate) => candidate.text().includes(text))
  expect(button).toBeTruthy()
  return button!
}

describe('UserSessionsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads and renders active sessions with the current one marked', async () => {
    vi.mocked(sessionsApi.getSessions).mockResolvedValue(buildResponse(sessions))

    const wrapper = mount(UserSessionsCard)
    await flushPromises()

    expect(sessionsApi.getSessions).toHaveBeenCalledWith({ page: 1, pageSize: 10 })
    expect(wrapper.text()).toContain('Текущая сессия')
    expect(wrapper.text()).toContain('Это устройство')
    expect(wrapper.text()).toContain('Mozilla/5.0 CurrentBrowser')
    expect(wrapper.text()).toContain('Mozilla/5.0 OtherBrowser')
    expect(wrapper.text()).toContain('203.0.113.5')
    expect(wrapper.text()).toContain('Показано 2 из 2')
    expect(wrapper.findAll('button')).toHaveLength(1)
    expect(wrapper.find('button').text()).toContain('Завершить')
  })

  it('revokes a non-current session and removes it from the list', async () => {
    vi.mocked(sessionsApi.getSessions).mockResolvedValue(buildResponse(sessions))
    vi.mocked(sessionsApi.revokeSession).mockResolvedValue()

    const wrapper = mount(UserSessionsCard)
    await flushPromises()

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(sessionsApi.revokeSession).toHaveBeenCalledWith('session-other')
    expect(wrapper.text()).not.toContain('Mozilla/5.0 OtherBrowser')
    expect(wrapper.text()).toContain('Mozilla/5.0 CurrentBrowser')
    expect(wrapper.text()).toContain('Показано 1 из 1')
  })

  it('loads the next page and disables forward navigation on the last page', async () => {
    vi.mocked(sessionsApi.getSessions)
      .mockResolvedValueOnce(buildResponse([sessions[0]], {
        totalCount: 15,
        page: 1,
        pageSize: 10,
        hasMore: true,
      }))
      .mockResolvedValueOnce(buildResponse([sessions[1]], {
        totalCount: 15,
        page: 2,
        pageSize: 10,
        hasMore: false,
      }))

    const wrapper = mount(UserSessionsCard)
    await flushPromises()

    expect(wrapper.text()).toContain('Страница 1 из 2')

    await findButtonByText(wrapper, 'Вперёд').trigger('click')
    await flushPromises()

    expect(sessionsApi.getSessions).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 })
    expect(wrapper.text()).toContain('Mozilla/5.0 OtherBrowser')
    expect(wrapper.text()).toContain('Страница 2 из 2')
    expect(findButtonByText(wrapper, 'Вперёд').attributes('disabled')).toBeDefined()
  })

  it('shows an error and retry when loading fails', async () => {
    vi.mocked(sessionsApi.getSessions).mockRejectedValueOnce({
      response: { data: { message: 'Сервер недоступен' } },
    })

    const wrapper = mount(UserSessionsCard)
    await flushPromises()

    expect(wrapper.text()).toContain('Сервер недоступен')

    vi.mocked(sessionsApi.getSessions).mockResolvedValueOnce(buildResponse([]))
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Активных сессий нет.')
  })
})
