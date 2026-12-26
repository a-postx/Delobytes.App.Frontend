<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from "@/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { OAuthButton } from "@/components/ui/oauth-button"

const props = defineProps<{
  class?: HTMLAttributes["class"]
  email: string
  password: string
  loading: boolean
  oauthLoading?: "google" | "yandex" | null
  error: string
}>()

const emit = defineEmits<{
  (e: "update:email", value: string): void
  (e: "update:password", value: string): void
  (e: "submit"): void
  (e: "yandex"): void
  (e: "google"): void
}>()
</script>

<template>
  <div :class="cn('flex flex-col gap-6', props.class)">
    <Card class="auth-card">
      <CardHeader class="text-center">
        <CardTitle class="text-xl">
          Вход в Delobytes
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form @submit.prevent="emit('submit')">
          <FieldGroup>
            <Field>
              <FieldLabel for="email">
                Email
              </FieldLabel>
              <Input
                id="email"
                type="email"
                placeholder="your@email.com"
                required
                :model-value="email"
                @update:model-value="emit('update:email', $event as string)"
              />
            </Field>
            <Field>
              <div class="flex items-center justify-between">
                <FieldLabel for="password">
                  Пароль
                </FieldLabel>
                <!--
                  Ссылка, а не кнопка: она не отправляет форму с введённым паролем.
                -->
                <router-link
                  to="/forgot-password"
                  class="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Забыли пароль?
                </router-link>
              </div>
              <Input
                id="password"
                type="password"
                required
                :model-value="password"
                @update:model-value="emit('update:password', $event as string)"
              />
            </Field>
            <Field v-if="error">
              <div class="rounded-md bg-destructive/10 px-3 py-2 text-center text-xs text-destructive">
                {{ error }}
              </div>
            </Field>
            <Field>
              <Button
                type="submit"
                class="w-full"
                :disabled="loading"
              >
                {{ loading ? 'Вход...' : 'Войти' }}
              </Button>
              <FieldDescription class="text-center">
                Нет аккаунта?
                <router-link to="/register">
                  Зарегистрируйтесь
                </router-link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>

        <!--
          Провайдеры вынесены из <form>: кнопка OAuth не должна отправлять форму
          с email и паролем, а Enter в поле пароля — уходить не туда.
        -->
        <div class="mt-4 flex flex-col gap-4">
          <FieldSeparator>
            или войти через
          </FieldSeparator>
          <div class="flex flex-col gap-2">
            <OAuthButton
              provider="yandex"
              :loading="oauthLoading === 'yandex'"
              @click="emit('yandex')"
            />
            <OAuthButton
              provider="google"
              :loading="oauthLoading === 'google'"
              @click="emit('google')"
            />
          </div>
        </div>
      </CardContent>
    </Card>
    <FieldDescription class="px-6 text-center">
      Продолжая, вы принимаете
      <RouterLink to="/oferta">
        Пользовательское соглашение
      </RouterLink>
      и подтверждаете, что ознакомились с
      <RouterLink to="/privacy-policy">
        политикой конфиденциальности
      </RouterLink>
    </FieldDescription>
  </div>
</template>
