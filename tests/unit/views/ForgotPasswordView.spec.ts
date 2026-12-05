import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import ForgotPasswordView from '@/views/ForgotPasswordView.vue'

const forgotPasswordMock = vi.fn()

vi.mock('@/services/api', () => ({
  authApi: {
    forgotPassword: (...args: unknown[]) => forgotPasswordMock(...args),
  },
}))

const NEUTRAL_MESSAGE =
  'Мы отправили письмо со ссылкой для сброса пароля если такой аккаунт существует.'

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/forgot-password', component: ForgotPasswordView },
      { path: '/login', component: { template: '<div>Login</div>' } },
    ],
  })

  await router.push('/forgot-password')
  await router.isReady()

  const wrapper = mount(ForgotPasswordView, { global: { plugins: [router] } })
  await flushPromises()

  return wrapper
}

async function submit(wrapper: ReturnType<typeof mount>, email: string) {
  await wrapper.find('#email').setValue(email)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('ForgotPasswordView: нейтральный ответ', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('показывает одно и то же сообщение при успешном запросе', async () => {
    forgotPasswordMock.mockResolvedValue(undefined)
    const wrapper = await mountView()

    await submit(wrapper, 'known@example.com')

    expect(wrapper.text()).toContain(NEUTRAL_MESSAGE)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('#email').exists()).toBe(false)
    expect(wrapper.find('a[href="/login"]').text()).toContain('Вернуться ко входу')
  })

  it('показывает то же сообщение, когда запрос отклонён', async () => {
    forgotPasswordMock.mockRejectedValue({
      response: { data: { code: 'common.validation_failed' } },
    })
    const wrapper = await mountView()

    await submit(wrapper, 'unknown@example.com')

    expect(wrapper.text()).toContain(NEUTRAL_MESSAGE)
  })

  it('показывает то же сообщение при сетевой ошибке', async () => {
    forgotPasswordMock.mockRejectedValue(new Error('Network Error'))
    const wrapper = await mountView()

    await submit(wrapper, 'sometimes@example.com')

    expect(wrapper.text()).toContain(NEUTRAL_MESSAGE)
  })
})
