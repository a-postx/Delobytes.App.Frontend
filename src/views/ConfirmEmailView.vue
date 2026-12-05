<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { authApi } from '@/services/api'
import { useCurrentUser } from '@/composables/useCurrentUser'

const route = useRoute()
const router = useRouter()
const { fetchCurrentUser } = useCurrentUser()

type Status = 'loading' | 'confirmed' | 'session' | 'invalid'

const status = ref<Status>('loading')

const token = typeof route.query.token === 'string' ? route.query.token : ''

// Токен убирается из адресной строки сразу: он попадает в историю браузера и в Referer,
// хотя нужен только для одного запроса.
if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
  window.history.replaceState({}, '', window.location.pathname)
}

onMounted(async () => {
  if (!token) {
    status.value = 'invalid'
    return
  }

  try {
    await authApi.confirmEmail(token)

    if (localStorage.getItem('accessToken')) {
      await fetchCurrentUser()
      status.value = 'session'
      await router.replace('/')
      return
    }

    status.value = 'confirmed'
  } catch {
    // Любая ошибка (неизвестный, просроченный, уже заменённый токен) показывается
    // одинаково: различать причины пользователю нечем и не нужно.
    status.value = 'invalid'
  }
})
</script>

<template>
  <div class="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
    <div class="w-full max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>
            <template v-if="status === 'invalid'">
              Ссылка недействительна
            </template>
            <template v-else-if="status === 'confirmed' || status === 'session'">
              Адрес подтверждён
            </template>
            <template v-else>
              Подтверждение адреса
            </template>
          </CardTitle>
          <CardDescription>
            <template v-if="status === 'invalid'">
              Ссылка недействительна или истекла. Запросите новую — это займёт минуту.
            </template>
            <template v-else-if="status === 'confirmed'">
              Адрес подтверждён. Войдите, чтобы продолжить.
            </template>
            <template v-else-if="status === 'session'">
              Адрес подтверждён. Возвращаем вас в приложение...
            </template>
            <template v-else>
              Проверяем ссылку...
            </template>
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <template v-if="status === 'invalid'">
            <Button as-child>
              <RouterLink
                :to="{ name: 'check-email' }"
                class="w-full"
              >
                Отправить новое письмо
              </RouterLink>
            </Button>
            <p class="text-center text-sm text-muted-foreground">
              <router-link
                to="/login"
                class="underline underline-offset-4 hover:text-foreground"
              >
                Вернуться к входу
              </router-link>
            </p>
          </template>

          <template v-else-if="status === 'confirmed'">
            <Button as-child>
              <RouterLink
                to="/login"
                class="w-full"
              >
                Войти
              </RouterLink>
            </Button>
          </template>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
