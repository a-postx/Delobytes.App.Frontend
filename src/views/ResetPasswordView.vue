<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getPasswordViolation, PASSWORD_HINT } from '@/utils/passwordPolicy'
import { authApi } from '@/services/api'
import { toApiError } from '@/services/api/errors'
import { useCurrentUser } from '@/composables/useCurrentUser'

const TOKEN_INVALID_CODE = 'identity.user.token_invalid'

const route = useRoute()
const router = useRouter()
const { clearCurrentUser } = useCurrentUser()

const token = computed<string>(() => (typeof route.query.token === 'string' ? route.query.token : ''))

// Токен не должен оставаться в адресной строке, истории и Referer.
if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
  window.history.replaceState({}, '', window.location.pathname)
}

const password = ref<string>('')
const confirmPassword = ref<string>('')
const saving = ref<boolean>(false)
const error = ref<string>('')
const invalid = ref<boolean>(!token.value)
const done = ref<boolean>(false)

const submit = async (): Promise<void> => {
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

  saving.value = true

  try {
    await authApi.resetPassword(token.value, password.value)

    localStorage.removeItem('accessToken')
    localStorage.removeItem('tenantId')
    localStorage.removeItem('userId')
    clearCurrentUser()

    done.value = true
    await router.replace({ name: 'login', query: { reset: 'done' } })
  } catch (err: unknown) {
    const apiError = toApiError(err, 'Не удалось изменить пароль. Попробуйте ещё раз.')

    if (apiError.code === TOKEN_INVALID_CODE) {
      invalid.value = true
      return
    }

    error.value = apiError.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
    <div class="w-full max-w-sm">
      <Card>
        <CardHeader>
          <CardTitle>
            {{ invalid ? 'Ссылка недействительна' : 'Новый пароль' }}
          </CardTitle>
          <CardDescription>
            <template v-if="invalid">
              Ссылка недействительна или истекла. Запросите новую.
            </template>
            <template v-else>
              Придумайте новый пароль для входа в аккаунт.
            </template>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            v-if="invalid"
            class="flex flex-col gap-3"
          >
            <Button as-child>
              <RouterLink
                :to="{ name: 'forgot-password' }"
                class="w-full"
              >
                Запросить новую ссылку
              </RouterLink>
            </Button>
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
                <FieldLabel for="password">
                  Новый пароль
                </FieldLabel>
                <Input
                  id="password"
                  v-model="password"
                  type="password"
                  required
                  :disabled="saving"
                />
                <FieldDescription>{{ PASSWORD_HINT }}</FieldDescription>
              </Field>

              <Field>
                <FieldLabel for="confirm-password">
                  Повторите пароль
                </FieldLabel>
                <Input
                  id="confirm-password"
                  v-model="confirmPassword"
                  type="password"
                  required
                  :disabled="saving"
                />
              </Field>

              <div
                v-if="error"
                class="rounded-md bg-destructive/10 px-3 py-2 text-center text-xs text-destructive"
              >
                {{ error }}
              </div>

              <Field>
                <Button
                  type="submit"
                  class="w-full"
                  :disabled="saving || done"
                >
                  {{ saving ? 'Сохраняем...' : 'Задать новый пароль' }}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
