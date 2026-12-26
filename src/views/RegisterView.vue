<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { extractErrorCode, extractErrorMessage } from '@/services/api/errors'
import { resolveRedirectTarget } from '@/utils/redirect'
import { getPasswordViolation } from '@/utils/passwordPolicy'
import { authApi } from '@/services/api'
import SignupForm from '@/components/auth/SignupForm.vue'
import AuthBackdrop from '@/components/auth/AuthBackdrop.vue'

const EMAIL_CONFLICT_CODE = 'identity.user.email_conflict'

const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref('')
const emailConflict = ref(false)

const handleRegister = async () => {
  error.value = ''
  emailConflict.value = false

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
    const response = await authApi.register(email.value, password.value)

    // Ветка 2: адрес уже принадлежит неподтверждённому аккаунту. Пароль не менялся,
    // токен не выдавался — только ушло новое письмо.
    if (!response.accessToken && response.emailConfirmationRequired) {
      void router.push({ name: 'check-email', query: { email: email.value } })
      return
    }

    // Ветка 1: аккаунт создан, сессия выдана.
    if (response.userId) {
      localStorage.setItem('userId', response.userId)
    }

    if (response.accessToken) {
      localStorage.setItem('accessToken', response.accessToken)
    }

    if (response.requiresTenantSetup) {
      void router.push('/setup-tenant')
    } else {
      if (response.tenantId) {
        localStorage.setItem('tenantId', response.tenantId)
      }

      const pendingToken: string | null = sessionStorage.getItem('pendingInvitationToken')
      if (pendingToken) {
        // Приглашение важнее исходного адреса.
        sessionStorage.removeItem('pendingInvitationToken')
        void router.push(`/invite?token=${pendingToken}`)
      } else {
        // `replace`: кнопка «назад» не должна возвращать на форму регистрации.
        void router.replace(resolveRedirectTarget(route.query.redirect))
      }
    }
  } catch (err: unknown) {
    // Ветка 3: подтверждённый аккаунт с таким адресом уже есть.
    if (extractErrorCode(err) === EMAIL_CONFLICT_CODE) {
      emailConflict.value = true
    } else {
      error.value = extractErrorMessage(err, 'Ошибка регистрации. Попробуйте ещё раз.')
    }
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

      <div
        v-if="emailConflict"
        class="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
      >
        <p class="font-medium">
          Аккаунт с таким адресом уже существует
        </p>
        <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <router-link
            to="/login"
            class="underline underline-offset-4"
          >
            Войти
          </router-link>
          <router-link
            to="/forgot-password"
            class="underline underline-offset-4"
          >
            Забыли пароль?
          </router-link>
        </p>
      </div>
    </div>
  </div>
</template>
