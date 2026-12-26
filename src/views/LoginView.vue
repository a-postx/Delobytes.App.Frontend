<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi, type OAuthProviderId } from '@/services/api'
import { toApiError } from '@/services/api/errors'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { resolveRedirectTarget, rememberRedirect } from '@/utils/redirect'
import { readPendingInvitationToken } from '@/utils/pendingInvitation'
import { Button } from '@/components/ui/button'
import LoginForm from '@/components/auth/LoginForm.vue'
import AuthBackdrop from '@/components/auth/AuthBackdrop.vue'

const EMAIL_CONFIRMATION_REQUIRED_CODE = 'identity.user.email_confirmation_required'

const route = useRoute()
const router = useRouter()
const { fetchCurrentUser } = useCurrentUser()

const email = ref('')
const password = ref('')
const loading = ref(false)
const oauthLoading = ref<OAuthProviderId | null>(null)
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
    const response = await authApi.login(email.value, password.value)

    if (response.requiresTenantSetup) {
      localStorage.setItem('accessToken', response.accessToken)
      localStorage.setItem('userId', response.userId)
      void router.push('/setup-tenant')
    } else {
      localStorage.setItem('accessToken', response.accessToken)
      localStorage.setItem('userId', response.userId)
      if (response.tenantId) {
        localStorage.setItem('tenantId', response.tenantId)
      }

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
    const apiError = toApiError(err, 'Неверный email или пароль.')
    error.value = apiError.message

    // Аккаунт существует и пароль верный, но срок подтверждения адреса истёк.
    // Токен не сохраняется: сессии не было.
    if (apiError.code === EMAIL_CONFIRMATION_REQUIRED_CODE) {
      confirmationRequired.value = true
    }
  } finally {
    loading.value = false
  }
}

/**
 * Starts an OAuth 2.0 login through the backend. The backend builds the provider URL with
 * server-side state, PKCE and a fixed redirect URI, so the frontend only stores the return
 * address and navigates to the backend start endpoint.
 */
const startOAuth = (provider: OAuthProviderId): void => {
  error.value = ''
  confirmationRequired.value = false

  // OAuth уводит на сторонний домен и возвращает на callback, теряя query:
  // адрес возврата сохраняем отдельно, callback его прочитает.
  rememberRedirect(route.query.redirect)

  oauthLoading.value = provider
  window.location.href = authApi.getOAuthAuthorizeUrl(provider)
}

const handleYandex = () => {
  startOAuth('yandex')
}

const handleGoogle = () => {
  startOAuth('google')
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
        :oauth-loading="oauthLoading"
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
