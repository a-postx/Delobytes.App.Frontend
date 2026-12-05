<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { authApi } from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { toast } from 'vue-sonner'

const RESEND_COOLDOWN_SECONDS = 60

const { currentUser } = useCurrentUser()

const visible = computed<boolean>(() => currentUser.value?.emailConfirmed === false)
const email = computed<string>(() => currentUser.value?.email ?? '')

const sending = ref<boolean>(false)
const cooldown = ref<number>(0)

let timer: ReturnType<typeof setInterval> | null = null

const stopTimer = (): void => {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

const startCooldown = (): void => {
  cooldown.value = RESEND_COOLDOWN_SECONDS
  stopTimer()
  timer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) {
      cooldown.value = 0
      stopTimer()
    }
  }, 1000)
}

const resend = async (): Promise<void> => {
  if (!email.value || cooldown.value > 0 || sending.value) {
    return
  }

  sending.value = true

  try {
    await authApi.resendConfirmation(email.value)
    startCooldown()
    toast.success('Письмо отправлено')
  } catch {
    toast.error('Не удалось отправить письмо. Попробуйте ещё раз.')
  } finally {
    sending.value = false
  }
}

onBeforeUnmount(stopTimer)

defineExpose({ resend })
</script>

<template>
  <div
    v-if="visible"
    data-testid="email-confirmation-banner"
    class="flex flex-col gap-2 rounded-md border border-amber-600/30 bg-amber-500/10 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
  >
    <p class="text-amber-800 dark:text-amber-300">
      Подтвердите адрес электронной почты. Мы отправили ссылку на {{ email }}.
    </p>
    <Button
      type="button"
      variant="outline"
      size="sm"
      class="shrink-0"
      :disabled="sending || cooldown > 0"
      @click="resend"
    >
      <template v-if="cooldown > 0">
        Повторно через {{ cooldown }} с
      </template>
      <template v-else>
        Отправить ещё раз
      </template>
    </Button>
  </div>
</template>
