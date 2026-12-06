<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useApi, extractErrorCode } from '@/composables/useApi'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { resolveRedirectTarget, rememberRedirect } from '@/utils/redirect'
import { readPendingInvitationToken } from '@/utils/pendingInvitation'
import { Button } from '@/components/ui/button'
import LoginForm from '@/components/auth/LoginForm.vue'
import AuthBackdrop from '@/components/auth/AuthBackdrop.vue'

const EMAIL_CONFIRMATION_REQUIRED_CODE = 'identity.user.email_confirmation_required'

const route = useRoute()
const router = useRouter()
const { post } = useApi()
const { fetchCurrentUser } = useCurrentUser()

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const confirmationRequired = ref(false)

// Пароль только что сброшен: показываем подтверждение один раз, при следующем
// заходе query уже не содержит reset=done.
const resetNotice = ref(route.query.reset === 'done')

/**
 * Переход после успешного входа. `replace` вместо `push`, чтобы кнопка «назад»
 * не возвращала на форму входа, которую пользователь уже прошёл.
 */
const goAfterLogin = (target: string): void => {
  void router.replace(target)
}

const handleLogin = async () => {
  loading.value = true
  error.value = ''
  confirmationRequired.value = false

  try {
    const response = await post('/api/auth/login', {
      email: email.value,
      password: password.value
    })

    if (response.requiresTenantSetup) {
      localStorage.setItem('accessToken', response.accessToken)
      localStorage.setItem('userId', response.userId)
      void router.push('/setup-tenant')
    } else {
      localStorage.setItem('accessToken', response.accessToken)
      localStorage.setItem('userId', response.userId)
      localStorage.setItem('tenantId', response.tenantId)

      await fetchCurrentUser()

      const pendingToken: string | null = readPendingInvitationToken()
      if (pendingToken) {
        // Приглашение важнее исходного адреса: пользователя ждут в пространстве.
        void router.push({ name: 'accept-invitation', query: { token: pendingToken } })
      } else {
        goAfterLogin(resolveRedirectTarget(route.query.redirect))
      }
    }
  } catch (err: unknown) {
    const apiError = err as { response?: { data?: { message?: string } } }
    error.value = apiError.response?.data?.message || 'Неверный email или пароль.'

    // Аккаунт существует и пароль верный, но срок подтверждения адреса истёк.
    // Токен не сохраняется: сессии не было.
    if (extractErrorCode(err) === EMAIL_CONFIRMATION_REQUIRED_CODE) {
      confirmationRequired.value = true
    }
  } finally {
    loading.value = false
  }
}

/**
 * Redirects the browser to the Yandex OAuth 2.0 authorization endpoint.
 * After the user grants access, Yandex redirects back to /auth/yandex/callback
 * where OAuthCallbackView.vue completes the code exchange.
 */
const handleYandex = () => {
  const clientId = import.meta.env.VITE_YANDEX_CLIENT_ID as string

  if (!clientId) {
    error.value = 'Yandex ID не настроен. Обратитесь к администратору.'
    return
  }

  const state = crypto.randomUUID()
  sessionStorage.setItem('yandex_oauth_state', state)

  // OAuth уводит на сторонний домен и возвращает на callback, теряя query:
  // адрес возврата сохраняем отдельно, callback его прочитает.
  rememberRedirect(route.query.redirect)

  const redirectUri = `${window.location.origin}/auth/yandex/callback`

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'login:info login:email',
    state,
  })

  window.location.href = `https://oauth.yandex.ru/authorize?${params.toString()}`
}

/**
 * Redirects the browser to the Google OAuth 2.0 authorization endpoint.
 * After the user grants access, Google redirects back to /auth/google/callback
 * where OAuthCallbackView.vue completes the code exchange.
 */
const handleGoogle = () => {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string

  if (!clientId) {
    error.value = 'Google не настроен. Обратитесь к администратору.'
    return
  }

  const state = crypto.randomUUID()
  sessionStorage.setItem('google_oauth_state', state)

  rememberRedirect(route.query.redirect)

  const redirectUri = `${window.location.origin}/auth/google/callback`

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'openid email',
    state,
    access_type: 'online',
  })

  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}
</script>

<template>
  <div class="flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
    <AuthBackdrop />

    <div class="relative z-10 flex w-full max-w-sm flex-col gap-6">
      <div
        v-if="resetNotice"
        class="rounded-md border border-emerald-600/30 bg-emerald-600/10 px-4 py-3 text-center text-sm text-emerald-700 dark:text-emerald-400"
      >
        Пароль изменён. Войдите с новым паролем.
      </div>

      <LoginForm
        v-model:email="email"
        v-model:password="password"
        :loading="loading"
        :error="error"
        @submit="handleLogin"
        @yandex="handleYandex"
        @google="handleGoogle"
      />

      <div
        v-if="confirmationRequired"
        class="flex flex-col gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
      >
        <p class="text-destructive">
          Подтвердите адрес электронной почты, чтобы войти.
        </p>
        <div class="flex flex-wrap gap-2">
          <Button
            as-child
            variant="outline"
            size="sm"
          >
            <RouterLink :to="{ name: 'check-email', query: { email } }">
              Отправить письмо ещё раз
            </RouterLink>
          </Button>
          <Button
            as-child
            variant="ghost"
            size="sm"
          >
            <RouterLink to="/forgot-password">
              Восстановить доступ
            </RouterLink>
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
