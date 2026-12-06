<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { CatalogCardState } from '@/types'
import EditableChannelTitle from './EditableChannelTitle.vue'

/**
 * Карточка каталога: маркетплейс, а не созданный канал. Состояние приходит с сервера
 * (CatalogCardState), кастомные каналы живут отдельным видом карточки без подключения.
 */
export type SalesChannelCardState = CatalogCardState | 'CustomNoApi'

export interface SalesChannelCardModel {
  key: string
  kind: 'template' | 'custom'
  channelId: string | null
  connectionId: string | null
  title: string
  subtitle: string
  state: SalesChannelCardState
  maskedApiKey: string | null
  customerName: string | null
  customerLegalName: string | null
  customerInn: string | null
  lastSyncAt: string | null
}

const props = defineProps<{
  card: SalesChannelCardModel
  isRenaming?: boolean
}>()

const emit = defineEmits<{
  connect: [templateCode: string]
  pause: [connectionId: string]
  resume: [connectionId: string]
  rename: [channelId: string, name: string]
}>()

const isPausing = ref<boolean>(false)
const isResuming = ref<boolean>(false)

const isBusy = computed<boolean>(() => isPausing.value || isResuming.value)

const badgeVariant = computed<'success' | 'warning' | 'secondary'>(() => {
  switch (props.card.state) {
    case 'Connected':
      return 'success'
    case 'Inactive':
      return 'warning'
    default:
      // Provisioning and Available share the neutral look on purpose: a connection that is still
      // being created is not connected yet.
      return 'secondary'
  }
})

const badgeLabel = computed<string>(() => {
  switch (props.card.state) {
    case 'Connected':
      return 'Подключено'
    case 'Provisioning':
      return 'Подключается…'
    case 'Inactive':
      return 'Отключено'
    case 'Failed':
      return 'Не удалось подключить'
    case 'CustomNoApi':
      return 'Без API'
    default:
      return 'Не подключено'
  }
})

const hasAccountInfo = computed<boolean>(() =>
  Boolean(props.card.customerName || props.card.customerLegalName || props.card.customerInn),
)

const handlePause = async (): Promise<void> => {
  if (!props.card.connectionId) {
    return
  }

  isPausing.value = true

  try {
    emit('pause', props.card.connectionId)
  } finally {
    isPausing.value = false
  }
}

const handleResume = async (): Promise<void> => {
  if (!props.card.connectionId) {
    return
  }

  isResuming.value = true

  try {
    emit('resume', props.card.connectionId)
  } finally {
    isResuming.value = false
  }
}

const handleRename = (newName: string): void => {
  if (props.card.channelId) {
    emit('rename', props.card.channelId, newName)
  }
}
</script>

<template>
  <Card
    class="flex flex-col"
    :class="props.card.state === 'Inactive' ? '' : 'bg-muted/40'"
  >
    <CardHeader class="relative">
      <EditableChannelTitle
        v-if="props.card.kind === 'custom'"
        :title="props.card.title"
        :disabled="props.isRenaming === true"
        @save="handleRename"
      />
      <h3
        v-else
        class="text-base font-semibold leading-tight"
      >
        {{ props.card.title }}
      </h3>
      <CardDescription>
        {{ props.card.subtitle }}
      </CardDescription>
      <Badge
        :variant="badgeVariant"
        class="absolute top-3 right-3"
      >
        {{ badgeLabel }}
      </Badge>
    </CardHeader>

    <CardContent class="flex flex-col gap-2">
      <!-- Подключено: данные аккаунта -->
      <div
        v-if="props.card.state === 'Connected' && hasAccountInfo"
        class="flex flex-col gap-0.5"
      >
        <span
          v-if="props.card.customerName"
          class="text-xs font-medium text-foreground leading-tight"
        >{{ props.card.customerName }}</span>
        <span
          v-if="props.card.customerLegalName"
          class="text-xs text-muted-foreground leading-tight"
        >{{ props.card.customerLegalName }}</span>
        <span
          v-if="props.card.customerInn"
          class="text-xs text-muted-foreground leading-tight"
        >ИНН: {{ props.card.customerInn }}</span>
      </div>

      <span
        v-if="props.card.maskedApiKey"
        class="text-xs text-muted-foreground leading-tight"
      >Ключ: {{ props.card.maskedApiKey }}</span>

      <!-- Пауза: ключ сохранён, возврат одним действием -->
      <span
        v-if="props.card.state === 'Inactive'"
        class="text-xs text-muted-foreground leading-tight"
      >
        Синхронизация остановлена. Данные сохранены, ключ сохранён — включение без повторного ввода.
      </span>

      <!-- Канал ещё создаётся -->
      <span
        v-if="props.card.state === 'Provisioning'"
        class="flex items-center gap-2 text-xs text-muted-foreground leading-tight"
      >
        <Spinner size="sm" />
        Создаём канал, это занимает несколько секунд.
      </span>

      <!-- Канал так и не появился -->
      <span
        v-if="props.card.state === 'Failed'"
        class="text-xs text-warning leading-tight"
      >
        Канал не создан, ключ удалён. Подключите маркетплейс заново.
      </span>

      <!-- Свой канал: без интеграции -->
      <span
        v-if="props.card.state === 'CustomNoApi'"
        class="text-xs text-muted-foreground leading-tight"
      >
        Ручной учёт: заказы и затраты вносятся без синхронизации.
      </span>
    </CardContent>

    <CardFooter class="mt-auto flex items-center gap-2">
      <!-- Доступно подключение -->
      <Button
        v-if="props.card.state === 'Available' || props.card.state === 'Failed'"
        :disabled="isBusy"
        @click="emit('connect', props.card.key)"
      >
        {{ props.card.state === 'Failed' ? 'Подключить заново' : 'Подключить' }}
      </Button>

      <!-- Подключено: пауза и замена ключа -->
      <template v-if="props.card.state === 'Connected'">
        <Button
          variant="outline"
          :disabled="isBusy"
          @click="emit('connect', props.card.key)"
        >
          Заменить ключ
        </Button>
        <Button
          variant="ghost"
          :disabled="isBusy"
          @click="handlePause"
        >
          <Spinner
            v-if="isPausing"
            size="sm"
            class="mr-2"
          />
          Приостановить
        </Button>
      </template>

      <!-- Пауза: включение без ключа -->
      <template v-if="props.card.state === 'Inactive'">
        <Button
          :disabled="isBusy"
          @click="handleResume"
        >
          <Spinner
            v-if="isResuming"
            size="sm"
            class="mr-2"
          />
          Включить снова
        </Button>
        <Button
          variant="ghost"
          :disabled="isBusy"
          @click="emit('connect', props.card.key)"
        >
          Заменить ключ
        </Button>
      </template>
    </CardFooter>
  </Card>
</template>
