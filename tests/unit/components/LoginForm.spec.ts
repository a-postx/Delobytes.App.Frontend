import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import LoginForm from '@/components/auth/LoginForm.vue'

const mountForm = (
  props: { loading?: boolean; oauthLoading?: 'google' | 'yandex' | null; error?: string } = {},
): VueWrapper =>
  mount(LoginForm, {
    props: {
      email: '',
      password: '',
      loading: false,
      error: '',
      ...props,
    },
    global: {
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
      },
    },
  })

describe('LoginForm', () => {
  describe('block order', () => {
    it('places the email form first, the separator second and the providers last', () => {
      const wrapper = mountForm()
      const ordered = wrapper.element.querySelectorAll(
        'form, [data-slot="field-separator"], [data-provider]',
      )

      const sequence: string[] = Array.from(ordered).map((element: Element): string => {
        if (element.tagName === 'FORM') {
          return 'form'
        }
        if (element.getAttribute('data-slot') === 'field-separator') {
          return 'separator'
        }
        return element.getAttribute('data-provider') ?? 'unknown'
      })

      expect(sequence).toEqual(['form', 'separator', 'yandex', 'google'])
    })

    it('captions the separator with the provider invitation', () => {
      const wrapper = mountForm()
      const separator = wrapper.find('[data-slot="field-separator"]')

      expect(separator.text()).toBe('или войти через')
    })

    it('renders exactly one separator, so the two groups are split once', () => {
      const wrapper = mountForm()

      expect(wrapper.findAll('[data-slot="field-separator"]')).toHaveLength(1)
    })
  })

  describe('form boundaries', () => {
    it('keeps the email and password inputs inside the form', () => {
      const wrapper = mountForm()

      expect(wrapper.find('form input#email').exists()).toBe(true)
      expect(wrapper.find('form input#password').exists()).toBe(true)
    })

    it('keeps the provider buttons outside the form so they cannot submit it', () => {
      const wrapper = mountForm()

      expect(wrapper.find('form [data-provider="yandex"]').exists()).toBe(false)
      expect(wrapper.find('form [data-provider="google"]').exists()).toBe(false)
    })
  })

  describe('provider labels', () => {
    it('uses the short provider names on the buttons', () => {
      const wrapper = mountForm()

      expect(wrapper.find('[data-provider="yandex"]').text()).toBe('Яндекс')
      expect(wrapper.find('[data-provider="google"]').text()).toBe('Google')
    })

    it('keeps the full wording in the accessible name', () => {
      const wrapper = mountForm()

      expect(wrapper.find('[data-provider="yandex"]').attributes('aria-label')).toBe(
        'Войти через Яндекс ID',
      )
      expect(wrapper.find('[data-provider="google"]').attributes('aria-label')).toBe(
        'Войти через учётную запись Google',
      )
    })
  })

  describe('events', () => {
    it('emits submit from the email form', async () => {
      const wrapper = mountForm()

      await wrapper.find('form').trigger('submit')

      expect(wrapper.emitted('submit')).toHaveLength(1)
    })

    it('emits yandex when the Yandex button is pressed', async () => {
      const wrapper = mountForm()

      await wrapper.find('[data-provider="yandex"]').trigger('click')

      expect(wrapper.emitted('yandex')).toHaveLength(1)
    })

    it('emits google when the Google button is pressed', async () => {
      const wrapper = mountForm()

      await wrapper.find('[data-provider="google"]').trigger('click')

      expect(wrapper.emitted('google')).toHaveLength(1)
    })
  })

  describe('states', () => {
    it('renders the error message inside the form above the submit button', () => {
      const wrapper = mountForm({ error: 'Неверный email или пароль.' })

      expect(wrapper.find('form').text()).toContain('Неверный email или пароль.')
    })

    it('renders the clickwrap wording with links to both legal documents', () => {
      const wrapper = mountForm()
      const text: string = wrapper.text()

      expect(text).toContain('Продолжая, вы принимаете')
      expect(text).toContain('Пользовательское соглашение')
      expect(text).toContain('политикой конфиденциальности')
    })

    it('keeps the provider buttons enabled and labelled while the local login is loading', () => {
      const wrapper = mountForm({ loading: true })

      const submit = wrapper.find('button[type="submit"]').element as HTMLButtonElement
      const yandex = wrapper.find('[data-provider="yandex"]')
      const google = wrapper.find('[data-provider="google"]')

      expect(submit.disabled).toBe(true)
      expect(wrapper.find('button[type="submit"]').text()).toBe('Вход...')
      expect((yandex.element as HTMLButtonElement).disabled).toBe(false)
      expect((google.element as HTMLButtonElement).disabled).toBe(false)
      expect(yandex.text()).toBe('Яндекс')
      expect(google.text()).toBe('Google')
      expect(wrapper.text()).not.toContain('Подождите...')
    })

    it('shows progress only on the provider whose OAuth login is starting', () => {
      const wrapper = mountForm({ oauthLoading: 'yandex' })

      const submit = wrapper.find('button[type="submit"]').element as HTMLButtonElement
      const yandex = wrapper.find('[data-provider="yandex"]')
      const google = wrapper.find('[data-provider="google"]')

      expect(submit.disabled).toBe(false)
      expect(submit.textContent).toBe('Войти')
      expect(yandex.text()).toBe('Подождите...')
      expect((yandex.element as HTMLButtonElement).disabled).toBe(true)
      expect(google.text()).toBe('Google')
      expect((google.element as HTMLButtonElement).disabled).toBe(false)
    })
  })
})
