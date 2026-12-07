<script setup lang="ts">
import { computed } from 'vue'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { CatalogCardState } from '@/types'
import EditableChannelTitle from './EditableChannelTitle.vue'

/**
 * Карточка каталога: маркетплейс, а не созданный канал. Состояние приходит с сервера
 * (CatalogCardState), имя подключения хранится в Catalog.Channel и правится здесь же.
 */
export interface SalesChannelCardModel {
  key: string
  channelId: string | null
  connectionId: string | null
  title: string
  subtitle: string
  channelName: string | null
  state: CatalogCardState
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

const badgeVariant = computed<'success' | 'warning' | 'secondary'>(() => {
  switch (props.card.state) {
    case 'Connected':
      return 'success'
    case 'Inactive':
    case 'CredentialsRejected':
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
    case 'CredentialsRejected':
      return 'Импорт остановлен'
    default:
      return 'Не подключено'
  }
})

const hasAccountInfo = computed<boolean>(() =>
  Boolean(props.card.customerName || props.card.customerLegalName || props.card.customerInn),
)

const canRename = computed<boolean>(() =>
  // The channel identifier is minted before the Catalog row exists, so only a confirmed channel may
  // be renamed; otherwise the request would target a channel that is not there yet.
  Boolean(props.card.channelId)
  && (props.card.state === 'Connected'
    || props.card.state === 'Inactive'
    || props.card.state === 'CredentialsRejected'),
)

const handleRename = (newName: string): void => {
  if (props.card.channelId) {
    emit('rename', props.card.channelId, newName)
  }
}
</script>

<template>
  <Card class="flex flex-col">
    <CardHeader class="relative gap-1 pr-28">
      <CardTitle class="text-lg">
        {{ props.card.title }}
      </CardTitle>
      <CardDescription>
        {{ props.card.subtitle }}
      </CardDescription>
      <Badge
        :variant="badgeVariant"
        class="absolute top-5 right-5"
      >
        {{ badgeLabel }}
      </Badge>
    </CardHeader>

    <CardContent class="flex flex-col gap-2">
      <!-- Имя подключения: правится здесь, хранится в канале Catalog -->
      <div
        v-if="canRename"
        class="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
      >
        <span class="shrink-0">Название:</span>
        <EditableChannelTitle
          :title="props.card.channelName ?? props.card.title"
          size="sm"
          :disabled="props.isRenaming === true"
          @save="handleRename"
        />
      </div>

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
        class="truncate text-xs text-muted-foreground leading-tight"
        :title="props.card.maskedApiKey"
      >Ключ: {{ props.card.maskedApiKey }}</span>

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

      <!-- Маркетплейс отклонил ключ: канал и данные на месте -->
      <span
        v-if="props.card.state === 'CredentialsRejected'"
        class="text-xs text-warning leading-tight"
      >
        Маркетплейс отклонил ключ, импорт остановлен.
      </span>
    </CardContent>

    <CardFooter class="mt-auto flex items-center gap-2">
      <Button
        v-if="props.card.state === 'Available' || props.card.state === 'Failed'"
        @click="emit('connect', props.card.key)"
      >
        {{ props.card.state === 'Failed' ? 'Подключить заново' : 'Подключить' }}
      </Button>

      <template v-if="props.card.state === 'Connected'">
        <Button
          variant="outline"
          @click="emit('connect', props.card.key)"
        >
          Обновить ключ
        </Button>
        <Button
          variant="ghost"
          :disabled="props.card.connectionId === null"
          @click="emit('pause', props.card.connectionId ?? '')"
        >
          Приостановить
        </Button>
      </template>

      <template v-if="props.card.state === 'Inactive'">
        <Button
          :disabled="props.card.connectionId === null"
          @click="emit('resume', props.card.connectionId ?? '')"
        >
          Включить
        </Button>
        <Button
          variant="ghost"
          @click="emit('connect', props.card.key)"
        >
          Обновить ключ
        </Button>
      </template>

      <template v-if="props.card.state === 'CredentialsRejected'">
        <Button @click="emit('connect', props.card.key)">
          Обновить ключ
        </Button>
      </template>
    </CardFooter>
  </Card>
</template>
