<script setup lang="ts">
import { Button } from "@/components/ui/button"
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
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PASSWORD_HINT } from "@/utils/passwordPolicy"

defineProps<{
  email: string
  password: string
  confirmPassword: string
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  (e: "update:email", value: string): void
  (e: "update:password", value: string): void
  (e: "update:confirmPassword", value: string): void
  (e: "submit"): void
}>()
</script>

<template>
  <Card class="auth-card">
    <CardHeader>
      <CardTitle>Регистрация в Delobytes</CardTitle>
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
            <FieldLabel for="password">
              Пароль
            </FieldLabel>
            <Input
              id="password"
              type="password"
              required
              :model-value="password"
              @update:model-value="emit('update:password', $event as string)"
            />
            <FieldDescription>{{ PASSWORD_HINT }}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel for="confirm-password">
              Повторите введённый пароль
            </FieldLabel>
            <Input
              id="confirm-password"
              type="password"
              required
              :model-value="confirmPassword"
              @update:model-value="emit('update:confirmPassword', $event as string)"
            />
          </Field>
          <Field v-if="error">
            <div class="rounded-md bg-destructive/10 px-3 py-2 text-center text-xs text-destructive">
              {{ error }}
            </div>
          </Field>
          <FieldGroup>
            <Field>
              <Button
                type="submit"
                class="w-full"
                :disabled="loading"
              >
                {{ loading ? 'Регистрация...' : 'Создать аккаунт' }}
              </Button>
              <FieldDescription class="text-center">
                Уже есть аккаунт?
                <router-link to="/login">
                  Войти
                </router-link>
              </FieldDescription>
              <FieldDescription class="text-center">
                Продолжая, вы принимаете
                <RouterLink to="/oferta">
                  Пользовательское соглашение
                </RouterLink>
                и подтверждаете, что ознакомились с
                <RouterLink to="/privacy-policy">
                  политикой конфиденциальности
                </RouterLink>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </FieldGroup>
      </form>
    </CardContent>
  </Card>
</template>
