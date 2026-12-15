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

const error = ref('')

onMounted(async () => {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const state = params.get('state')
  const oauthError = params.get('error')

  if (oauthError) {
    error.value = oauthError === 'access_denied'
      ? `Вы отменили вход через ${provider.displayName}.`
      : `Ошибка авторизации: ${oauthError}`
    return
  }

  if (!code) {
    error.value = `Не получен код авторизации от ${provider.genitiveName}.`
    return
  }

  const savedState = sessionStorage.getItem(provider.stateStorageKey)
  sessionStorage.removeItem(provider.stateStorageKey)

  if (!savedState || savedState !== state) {
    error.value = 'Неверный параметр state.'
    return
  }

  // Читаем до запроса: при ошибке адрес возврата всё равно больше не нужен.
  const returnTarget: string = consumeRedirect() ?? '/'

  try {
    const redirectUri = `${window.location.origin}${provider.callbackPath}`

    const response = await authApi.completeOAuthCallback(provider.id, {
      code,
      redirectUri,
    })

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
