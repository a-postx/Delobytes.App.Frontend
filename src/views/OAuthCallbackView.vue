<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi } from '@/services/api'
import { extractErrorMessage } from '@/services/api/errors'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { consumeRedirect } from '@/utils/redirect'
import { readPendingInvitationToken } from '@/utils/pendingInvitation'
import { resolveOAuthProvider, type OAuthProviderConfig } from '@/utils/oauthProviders'
import AuthWaitingScreen from '@/components/auth/AuthWaitingScreen.vue'

const route = useRoute()
const router = useRouter()
const { fetchCurrentUser } = useCurrentUser()

const provider: OAuthProviderConfig = resolveOAuthProvider(route.meta.oauthProvider)
const providerLabel: string = provider.id === 'yandex' ? 'Яндекс ID' : provider.displayName

const OAUTH_ERROR_CODES: Readonly<Record<string, string>> = {
  oauth_denied: 'Вы отменили вход через внешний сервис.',
  oauth_state_invalid: 'Сессия входа истекла. Попробуйте войти ещё раз.',
  oauth_provider_unavailable: `Вход через ${provider.genitiveName} временно недоступен.`,
  oauth_failed: `Не удалось войти через ${provider.displayName}. Попробуйте ещё раз.`,
}

const error = ref('')

const describeOAuthError = (code: string): string => {
  if (code === 'oauth_denied') {
    return `Вы отменили вход через ${provider.displayName}.`
  }

  return OAUTH_ERROR_CODES[code] ?? 'Не удалось завершить вход. Попробуйте ещё раз.'
}

onMounted(async () => {
  const params = new URLSearchParams(window.location.search)
  const ticket = params.get('ticket')
  const oauthError = params.get('error')

  if (oauthError) {
    error.value = describeOAuthError(oauthError)
    return
  }

  if (!ticket) {
    error.value = `Не получен тикет входа от ${provider.genitiveName}.`
    return
  }

  // Читаем до запроса: при ошибке адрес возврата всё равно больше не нужен.
  const returnTarget: string = consumeRedirect() ?? '/'

  try {
    const response = await authApi.exchangeOAuthTicket(ticket)

    localStorage.setItem('accessToken', response.accessToken)
    localStorage.setItem('userId', response.userId)

    // Приглашение важнее создания тенанта: иначе приглашённый попадёт в чужое пространство.
    const pendingInvitationToken: string | null = readPendingInvitationToken()

    if (pendingInvitationToken) {
      void router.replace({ name: 'accept-invitation', query: { token: pendingInvitationToken } })
      return
    }

    if (response.requiresTenantSetup) {
      void router.push('/setup-tenant')
    } else {
      if (response.tenantId) {
        localStorage.setItem('tenantId', response.tenantId)
      }

      await fetchCurrentUser()

      void router.replace(returnTarget)
    }
  } catch (err: unknown) {
    error.value = extractErrorMessage(err, `Не удалось выполнить вход через ${provider.displayName}.`)
  }
})
</script>

<template>
  <div v-if="!error">
    <AuthWaitingScreen :provider-name="providerLabel" />
  </div>

  <div
    v-else
    class="flex min-h-svh items-center justify-center bg-background p-6 md:p-10"
  >
    <div class="flex w-full max-w-sm flex-col items-center gap-4">
      <div
        class="auth-card flex w-full flex-col gap-2.5 rounded-xl border bg-card px-6 py-6"
        role="alert"
      >
        <span class="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span
            class="size-1.5 rounded-full bg-destructive"
            aria-hidden="true"
          />
          {{ providerLabel }}
        </span>

        <h1 class="text-xl font-semibold tracking-tight">
          Не удалось войти
        </h1>

        <p class="text-sm leading-relaxed text-muted-foreground">
          {{ error }}
        </p>
      </div>

      <p class="text-center text-xs text-muted-foreground">
        <router-link
          to="/login"
          class="font-medium text-primary underline-offset-4 hover:underline"
        >
          Вернуться на страницу входа
        </router-link>
      </p>
    </div>
  </div>
</template>
