<script setup lang="ts">
import { ref } from 'vue'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Field,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import AuthBackdrop from '@/components/auth/AuthBackdrop.vue'
import { authApi } from '@/services/api'

const email = ref<string>('')
const sending = ref<boolean>(false)
const submitted = ref<boolean>(false)

/**
 * Ответ не ветвится по результату: и для существующего, и для неизвестного адреса
 * показывается одна и та же фраза, иначе форма превращается в проверку наличия аккаунта.
 */
const NEUTRAL_MESSAGE = 'Мы отправили письмо со ссылкой для сброса пароля если такой аккаунт существует.'

const submit = async (): Promise<void> => {
  if (sending.value) {
    return
  }

  sending.value = true

  try {
    await authApi.forgotPassword(email.value.trim())
  } catch (err: unknown) {
    // Ошибка сети не меняет сообщение: пользователь всё равно должен проверить почту.
    console.error('Forgot password request failed:', err)
  } finally {
    sending.value = false
    submitted.value = true
  }
}
</script>

<template>
  <div class="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
    <AuthBackdrop />

    <div class="relative z-10 w-full max-w-sm">
      <Card class="auth-card">
        <CardHeader>
          <CardTitle>Восстановление пароля</CardTitle>
          <CardDescription v-if="!submitted">
            Укажите адрес, на который зарегистрирован аккаунт.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            v-if="submitted"
            class="flex flex-col gap-4"
          >
            <p class="rounded-md bg-muted px-3 py-2 text-center text-sm text-muted-foreground">
              {{ NEUTRAL_MESSAGE }}
            </p>
            <p class="text-center text-sm text-muted-foreground">
              <router-link
                to="/login"
                class="underline underline-offset-4 hover:text-foreground"
              >
                Вернуться ко входу
              </router-link>
            </p>
          </div>

          <form
            v-else
            @submit.prevent="submit"
          >
            <FieldGroup>
              <Field>
                <FieldLabel for="email">
                  Email
                </FieldLabel>
                <Input
                  id="email"
                  v-model="email"
                  type="email"
                  placeholder="your@email.com"
                  required
                  :disabled="sending"
                />
              </Field>

              <Field>
                <Button
                  type="submit"
                  class="w-full"
                  :disabled="sending || !email.trim()"
                >
                  {{ sending ? 'Отправляем...' : 'Отправить ссылку' }}
                </Button>
              </Field>

              <p class="text-center text-sm text-muted-foreground">
                <router-link
                  to="/login"
                  class="underline underline-offset-4 hover:text-foreground"
                >
                  Вернуться ко входу
                </router-link>
              </p>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
