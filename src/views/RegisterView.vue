<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { extractErrorMessage } from '@/services/api/errors'
import { resolveRedirectTarget } from '@/utils/redirect'
import { readPendingInvitationToken } from '@/utils/pendingInvitation'
import { getPasswordViolation } from '@/utils/passwordPolicy'
import { authApi } from '@/services/api'
import SignupForm from '@/components/auth/SignupForm.vue'
import AuthBackdrop from '@/components/auth/AuthBackdrop.vue'

const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref('')

const handleRegister = async () => {
  error.value = ''

  if (password.value !== confirmPassword.value) {
    error.value = 'Пароли не совпадают'
    return
  }

  const passwordViolation: string | null = getPasswordViolation(password.value)

  if (passwordViolation) {
    error.value = passwordViolation
    return
  }

  loading.value = true

  try {
    await authApi.register(email.value, password.value)

    // Регистрация отвечает одинаково для нового и существующего адреса, а сессию не
    // выдаёт. Для нового аккаунта вход сразу проходит, и пользователь без лишнего
    // шага попадает в настройку пространства; для существующего — остаётся
    // нейтральный экран с инструкцией проверить почту.
    try {
      const session = await authApi.login(email.value, password.value)

      localStorage.setItem('accessToken', session.accessToken)
      localStorage.setItem('userId', session.userId)

      if (session.requiresTenantSetup) {
        void router.push('/setup-tenant')
        return
      }

      if (session.tenantId) {
        localStorage.setItem('tenantId', session.tenantId)
      }

      const pendingInvitationToken: string | null = readPendingInvitationToken()
      if (pendingInvitationToken) {
        void router.push({ name: 'accept-invitation', query: { token: pendingInvitationToken } })
      } else {
        void router.replace(resolveRedirectTarget(route.query.redirect))
      }
    } catch {
      void router.push({ name: 'check-email', query: { email: email.value } })
    }
  } catch (err: unknown) {
    error.value = extractErrorMessage(err, 'Ошибка регистрации. Попробуйте ещё раз.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
    <AuthBackdrop />

    <div class="relative z-10 w-full max-w-sm">
      <SignupForm
        v-model:email="email"
        v-model:password="password"
        v-model:confirm-password="confirmPassword"
        :loading="loading"
        :error="error"
        @submit="handleRegister"
      />
    </div>
  </div>
</template>
