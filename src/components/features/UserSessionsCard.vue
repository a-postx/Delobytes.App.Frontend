<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ComputedRef } from 'vue'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { sessionsApi, type UserSessionInfo } from '@/services/api'
import { extractErrorMessage } from '@/services/api/errors'
import { toast } from 'vue-sonner'

const PAGE_SIZE = 10

const sessions = ref<UserSessionInfo[]>([])
const loading = ref<boolean>(true)
const error = ref<string | null>(null)
const revokingId = ref<string | null>(null)
const page = ref<number>(1)
const pageSize = ref<number>(PAGE_SIZE)
const totalCount = ref<number>(0)
const hasMore = ref<boolean>(false)

const totalPages: ComputedRef<number> = computed<number>(() =>
  Math.max(1, Math.ceil(totalCount.value / pageSize.value)),
)

const formatDateTime = (value: string): string => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const loadSessions = async (targetPage: number = page.value): Promise<void> => {
  loading.value = true
  error.value = null

  try {
    const response = await sessionsApi.getSessions({
      page: targetPage,
      pageSize: pageSize.value,
    })
    sessions.value = response.items
    page.value = response.page
    pageSize.value = response.pageSize
    totalCount.value = response.totalCount
    hasMore.value = response.hasMore
  } catch (caught: unknown) {
    error.value = extractErrorMessage(caught, 'Не удалось загрузить активные сессии.')
  } finally {
    loading.value = false
  }
}

const goToPage = async (targetPage: number): Promise<void> => {
  if (loading.value || targetPage < 1 || targetPage > totalPages.value) {
    return
  }

  await loadSessions(targetPage)
}

const revokeSession = async (session: UserSessionInfo): Promise<void> => {
  revokingId.value = session.id

  try {
    await sessionsApi.revokeSession(session.id)
    sessions.value = sessions.value.filter((item: UserSessionInfo) => item.id !== session.id)
    totalCount.value = Math.max(0, totalCount.value - 1)
    hasMore.value = page.value * pageSize.value < totalCount.value
    toast.success('Сессия завершена.')

    if (sessions.value.length === 0 && page.value > 1) {
      await loadSessions(page.value - 1)
    }
  } catch (caught: unknown) {
    toast.error(extractErrorMessage(caught, 'Не удалось завершить сессию.'))
  } finally {
    revokingId.value = null
  }
}

onMounted(loadSessions)
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle class="text-lg">
        Активные сессии
      </CardTitle>
      <CardDescription>
        Устройства и браузеры, в которых выполнен вход. Завершите сессию, которой вы не пользуетесь.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <div
        v-if="loading"
        class="text-sm text-muted-foreground"
      >
        Загрузка сессий...
      </div>

      <div
        v-else-if="error"
        class="flex flex-col items-start gap-3"
      >
        <p class="text-sm text-destructive">
          {{ error }}
        </p>
        <Button
          variant="outline"
          size="sm"
          @click="loadSessions"
        >
          Повторить
        </Button>
      </div>

      <div
        v-else-if="sessions.length === 0"
        class="text-sm text-muted-foreground"
      >
        Активных сессий нет.
      </div>

      <template v-else>
        <ul
          class="flex flex-col divide-y"
        >
          <li
            v-for="session in sessions"
            :key="session.id"
            class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
          >
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">
                  {{ session.isCurrent ? 'Текущая сессия' : 'Сессия' }}
                </span>
                <span
                  v-if="session.isCurrent"
                  class="rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                >
                  Это устройство
                </span>
              </div>
              <p class="break-all text-sm text-muted-foreground">
                {{ session.userAgent || 'Неизвестное устройство' }}
              </p>
              <p class="text-xs text-muted-foreground">
                IP: {{ session.ipAddress || 'неизвестен' }} · Активность: {{ formatDateTime(session.lastUsedAt) }} · Создана: {{ formatDateTime(session.createdAt) }}
              </p>
            </div>

            <Button
              v-if="!session.isCurrent"
              variant="outline"
              size="sm"
              :disabled="revokingId === session.id"
              @click="revokeSession(session)"
            >
              {{ revokingId === session.id ? 'Завершение...' : 'Завершить' }}
            </Button>
          </li>
        </ul>

        <div
          v-if="totalCount > 0"
          class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground"
        >
          <span>Показано {{ sessions.length }} из {{ totalCount }}</span>
          <div
            v-if="totalPages > 1"
            class="flex items-center gap-2"
          >
            <Button
              variant="outline"
              size="sm"
              :disabled="loading || page <= 1"
              @click="goToPage(page - 1)"
            >
              Назад
            </Button>
            <span>Страница {{ page }} из {{ totalPages }}</span>
            <Button
              variant="outline"
              size="sm"
              :disabled="loading || !hasMore"
              @click="goToPage(page + 1)"
            >
              Вперёд
            </Button>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
