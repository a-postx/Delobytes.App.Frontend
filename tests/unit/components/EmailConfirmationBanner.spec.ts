import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import EmailConfirmationBanner from '@/components/auth/EmailConfirmationBanner.vue'

const resendConfirmationMock = vi.fn()
const toastSuccessMock = vi.fn()
const toastErrorMock = vi.fn()

const currentUser = ref<Record<string, unknown> | null>(null)

vi.mock('@/services/api', () => ({
  authApi: {
    resendConfirmation: (...args: unknown[]) => resendConfirmationMock(...args),
  },
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ({ currentUser }),
}))

vi.mock('vue-sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}))

function mountBanner() {
  return mount(EmailConfirmationBanner)
}

describe('EmailConfirmationBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentUser.value = null
    resendConfirmationMock.mockResolvedValue(undefined)
  })

  it('скрыт, когда пользователь не загружен', () => {
    const wrapper = mountBanner()

    expect(wrapper.find('[data-testid="email-confirmation-banner"]').exists()).toBe(false)
  })

  it('скрыт, когда адрес подтверждён', () => {
    currentUser.value = { email: 'user@example.com', emailConfirmed: true }

    const wrapper = mountBanner()

    expect(wrapper.find('[data-testid="email-confirmation-banner"]').exists()).toBe(false)
  })

  it('виден и показывает адрес, когда адрес не подтверждён', () => {
    currentUser.value = { email: 'user@example.com', emailConfirmed: false }

    const wrapper = mountBanner()

    expect(wrapper.find('[data-testid="email-confirmation-banner"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('user@example.com')
  })

  it('отправляет письмо повторно и включает кулдаун', async () => {
    currentUser.value = { email: 'user@example.com', emailConfirmed: false }

    const wrapper = mountBanner()

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(resendConfirmationMock).toHaveBeenCalledWith('user@example.com')
    expect(toastSuccessMock).toHaveBeenCalledWith('Письмо отправлено')

    const button = wrapper.find('button').element as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(wrapper.text()).toContain('Повторно через')
  })

  it('показывает ошибку, когда отправка не удалась', async () => {
    currentUser.value = { email: 'user@example.com', emailConfirmed: false }
    resendConfirmationMock.mockRejectedValue(new Error('network'))

    const wrapper = mountBanner()

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(toastErrorMock).toHaveBeenCalledTimes(1)
  })
})
