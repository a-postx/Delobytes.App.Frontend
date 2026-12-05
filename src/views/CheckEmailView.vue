<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { authApi } from '@/services/api'

const RESEND_COOLDOWN_SECONDS = 60

const route = useRoute()

const email = computed<string>(() => String(route.query.email ?? '').trim())

const sending = ref<boolean>(false)
const cooldown = ref<number>(0)
const error = ref<string>('')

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
  error.value = ''

  try {
    // Эндпоинт всегда отвечает 202: результат не должен выдавать, существует ли аккаунт.
    await authApi.resendConfirmation(email.value)
    startCooldown()
  } catch (err: unknown) {
    const apiError = err as { response?: { data?: { message?: string } } }
    error.value = apiError.response?.data?.message ?? 'Не удалось отправить письмо. Попробуйте ещё раз.'
  } finally {
    sending.value = false
  }
}

onBeforeUnmount(stopTimer)
</script>

<template>
  <div class="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
    <div class="w-full max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>Проверьте почту</CardTitle>
          <CardDescription>
            Если аккаунт с адресом {{ email || 'из вашей регистрации' }} существует
            и ещё не подтверждён, мы отправили на него письмо со ссылкой.
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4">
          <p class="text-sm text-muted-foreground">
            Перейдите по ссылке из письма. Ссылка действует 24 часа.
          </p>

          <div
            v-if="error"
            class="rounded-md bg-destructive/10 px-3 py-2 text-center text-xs text-destructive"
          >
            {{ error }}
          </div>

          <Button
            type="button"
            class="w-full"
            :disabled="!email || sending || cooldown > 0"
            @click="resend"
          >
            <template v-if="sending">
              Отправляем...
            </template>
            <template v-else-if="cooldown > 0">
              Повторно через {{ cooldown }} с
            </template>
            <template v-else>
              Отправить письмо ещё раз
            </template>
          </Button>

          <p class="text-center text-sm text-muted-foreground">
            <router-link
              to="/login"
              class="underline underline-offset-4 hover:text-foreground"
            >
              Вернуться к входу
            </router-link>
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
