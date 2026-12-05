<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useApi, extractErrorMessage } from '@/composables/useApi'
import { resolveRedirectTarget, DEFAULT_REDIRECT } from '@/utils/redirect'
import { readPendingInvitationToken } from '@/utils/pendingInvitation'
import { authApi } from '@/services/api'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import CreateTenantForm from '@/components/auth/CreateTenantForm.vue'

const RESEND_COOLDOWN_SECONDS = 60

const router = useRouter()
const { post } = useApi()

const tenantName = ref('')
const loading = ref(false)
const error = ref('')

/**
 * Адрес из регистрации. `/api/me` здесь недоступен: у токена ещё нет tenant claim,
 * поэтому сервер отвечает 401 — email берём из того, что сохранила форма регистрации.
 */
const pendingEmail = ref<string>(sessionStorage.getItem('pendingConfirmationEmail') ?? '')

const resending = ref(false)
const resendCooldown = ref(0)
let resendTimer: ReturnType<typeof setInterval> | null = null

const stopResendTimer = (): void => {
  if (resendTimer !== null) {
    clearInterval(resendTimer)
    resendTimer = null
  }
}

const startResendCooldown = (): void => {
  resendCooldown.value = RESEND_COOLDOWN_SECONDS
  stopResendTimer()
  resendTimer = setInterval(() => {
    resendCooldown.value -= 1
    if (resendCooldown.value <= 0) {
      resendCooldown.value = 0
      stopResendTimer()
    }
  }, 1000)
}

const resendConfirmation = async (): Promise<void> => {
  if (!pendingEmail.value || resending.value || resendCooldown.value > 0) {
    return
  }

  resending.value = true

  try {
    await authApi.resendConfirmation(pendingEmail.value)
    startResendCooldown()
    toast.success('Письмо отправлено')
  } catch {
    toast.error('Не удалось отправить письмо. Попробуйте ещё раз.')
  } finally {
    resending.value = false
  }
}

/**
 * Куда вернуть пользователя после создания пространства. Читаем сразу, пока
 * значение не перетёрлось: гард сохранил его, когда отправлял на вход.
 */
const returnTarget: string = resolveRedirectTarget(null, DEFAULT_REDIRECT)

onMounted(() => {
  const token = localStorage.getItem('accessToken')

  if (!token) {
    void router.push('/login')
    return
  }

  // Тот же инвариант, что и в callback'ах, но уже на уровне экрана: если токен
  // приглашения пережил вход, создавать своё пространство нельзя — пользователя
  // ждут в чужом.
  const pendingInvitationToken: string | null = readPendingInvitationToken()

  if (pendingInvitationToken) {
    void router.replace({ name: 'accept-invitation', query: { token: pendingInvitationToken } })
  }
})

onBeforeUnmount(stopResendTimer)

const handleSetup = async () => {
  loading.value = true
  error.value = ''

  try {
    // userId is now extracted from JWT token by backend
    const response = await post('/api/auth/create-tenant', {
      tenantName: tenantName.value.trim()
    })

    localStorage.setItem('accessToken', response.accessToken)
    localStorage.setItem('tenantId', response.tenantId)

    void router.replace(returnTarget)
  } catch (err: unknown) {
    error.value = extractErrorMessage(err, 'Ошибка создания рабочего пространства. Попробуйте ещё раз.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-svh w-full items-start justify-center p-6 pt-20 md:p-10 md:pt-20">
    <div class="flex w-full max-w-sm flex-col gap-4">
      <div
        v-if="pendingEmail"
        data-testid="setup-email-confirmation-notice"
        class="flex flex-col gap-2 rounded-md border border-amber-600/30 bg-amber-500/10 px-4 py-3 text-sm"
      >
        <p class="text-amber-800 dark:text-amber-300">
          Подтвердите адрес электронной почты — письмо отправлено на {{ pendingEmail }}.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="self-start"
          :disabled="resending || resendCooldown > 0"
          @click="resendConfirmation"
        >
          <template v-if="resendCooldown > 0">
            Повторно через {{ resendCooldown }} с
          </template>
          <template v-else>
            Отправить ещё раз
          </template>
        </Button>
      </div>

      <CreateTenantForm
        v-model:tenant-name="tenantName"
        :loading="loading"
        :error="error"
        @submit="handleSetup"
      />
    </div>
  </div>
</template>
