<script setup lang="ts">
withDefaults(
  defineProps<{
    providerName?: string
  }>(),
  {
    providerName: 'Яндекс ID',
  }
)
</script>

<template>
  <div class="flex min-h-svh items-center justify-center bg-background p-6 md:p-10">
    <div class="flex w-full max-w-sm flex-col items-center gap-4">
      <div
        class="auth-card flex w-full flex-col gap-2.5 rounded-xl border bg-card px-6 py-6"
        role="status"
        aria-live="polite"
      >
        <span class="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span
            class="size-1.5 rounded-full bg-primary"
            aria-hidden="true"
          />
          {{ providerName }}
        </span>

        <h1 class="text-xl font-semibold tracking-tight">
          Почти готово
        </h1>

        <p class="text-sm leading-relaxed text-muted-foreground">
          Проверяем ответ {{ providerName }} и загружаем профиль.
        </p>

        <div
          class="mt-2 h-[3px] overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Загрузка профиля"
        >
          <span class="auth-waiting__bar block h-full rounded-full bg-primary" />
        </div>
      </div>

      <p class="text-center text-xs text-muted-foreground">
        Долго не переходит?
        <router-link
          to="/login"
          class="font-medium text-primary underline-offset-4 hover:underline"
        >
          Вернуться на страницу входа
        </router-link>
      </p>
    </div>
  </div>
</template>

<style scoped>
.auth-waiting__bar {
  width: 14%;
  animation: auth-waiting-fill 1.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

@keyframes auth-waiting-fill {
  0% {
    width: 12%;
    opacity: 0.55;
  }

  70% {
    width: 88%;
    opacity: 1;
  }

  100% {
    width: 100%;
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-waiting__bar {
    width: 55%;
    animation: none;
    opacity: 1;
  }
}
</style>
