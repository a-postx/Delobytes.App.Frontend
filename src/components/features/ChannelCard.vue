<script setup lang="ts">
import { computed } from 'vue'
import { MoreVertical } from 'lucide-vue-next'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
  channelName: string | null
  state: CatalogCardState
  customerName: string | null
  customerLegalName: string | null
  customerInn: string | null
  lastSyncAt: string | null
  // Отформатировано в часовом поясе тенанта: карточка не должна знать про часовые пояса.
  lastSyncLabel: string | null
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

const canRename = computed<boolean>(() =>
  // The channel identifier is minted before the Catalog row exists, so only a confirmed channel may
  // be renamed; otherwise the request would target a channel that is not there yet.
  Boolean(props.card.channelId)
  && (props.card.state === 'Connected'
    || props.card.state === 'Inactive'
    || props.card.state === 'CredentialsRejected'),
)

// Заголовок — имя подключения: это то, что пользователь узнаёт, а маркетплейс уходит в подпись.
const titleText = computed<string>(() =>
  canRename.value ? (props.card.channelName ?? props.card.title) : props.card.title,
)

const descriptionText = computed<string | null>(() => {
  const identity = props.card.customerLegalName
    ?? props.card.customerName
    ?? (props.card.customerInn ? `ИНН ${props.card.customerInn}` : null)

  if (identity) {
    return `${props.card.title} · ${identity}`
  }

  if (props.card.state === 'Available') {
    return 'Подключите маркетплейс, чтобы начать импорт.'
  }

  // Состояние объясняет подсказка в теле карточки, дублировать название в подписи незачем.
  return null
})

const syncLine = computed<string | null>(() => {
  if (props.card.state !== 'Connected' && props.card.state !== 'Inactive') {
    return null
  }

  return props.card.lastSyncLabel
    ? `Синхронизировано: ${props.card.lastSyncLabel}`
    : 'Синхронизация ещё не запускалась'
})

type CardActionKey = 'connect' | 'pause' | 'resume'

interface CardAction {
  key: CardActionKey
  label: string
  disabled?: boolean
}

/**
 * Одно главное действие живёт в подвале кнопкой, редкие — в меню «три точки»: у Available и
 * CredentialsRejected подключение кабинета и есть задача пользователя, прятать её в меню нельзя.
 */
const primaryAction = computed<CardAction | null>(() => {
  switch (props.card.state) {
    case 'Available':
      return { key: 'connect', label: 'Подключить' }
    case 'Failed':
      return { key: 'connect', label: 'Подключить заново' }
    case 'CredentialsRejected':
      return { key: 'connect', label: 'Обновить ключ' }
    case 'Inactive':
      return { key: 'resume', label: 'Включить снова', disabled: props.card.connectionId === null }
    default:
      return null
  }
})

const menuActions = computed<CardAction[]>(() => {
  switch (props.card.state) {
    case 'Connected':
      return [
        { key: 'connect', label: 'Обновить ключ' },
        { key: 'pause', label: 'Приостановить', disabled: props.card.connectionId === null },
      ]
    case 'Inactive':
      return [{ key: 'connect', label: 'Обновить ключ' }]
    default:
      return []
  }
})

const menuLabel = computed<string>(() => `Действия: ${props.card.title}`)

const handleRename = (newName: string): void => {
  if (props.card.channelId) {
    emit('rename', props.card.channelId, newName)
  }
}

const runAction = (action: CardAction): void => {
  if (action.key === 'connect') {
    emit('connect', props.card.key)
    return
  }

  if (action.key === 'pause') {
    emit('pause', props.card.connectionId ?? '')
    return
  }

  emit('resume', props.card.connectionId ?? '')
}
</script>

<template>
  <Card class="flex flex-col">
    <CardHeader class="relative gap-1 pr-28">
      <CardTitle class="text-lg">
        <EditableChannelTitle
          v-if="canRename"
          :title="titleText"
          size="lg"
          :disabled="props.isRenaming === true"
          @save="handleRename"
        />
        <span v-else>{{ titleText }}</span>
      </CardTitle>
      <CardDescription v-if="descriptionText">
        {{ descriptionText }}
      </CardDescription>
      <Badge
        :variant="badgeVariant"
        class="absolute top-5 right-5"
      >
        {{ badgeLabel }}
      </Badge>
    </CardHeader>

    <CardContent class="flex flex-col gap-2">
      <!-- Свежесть данных: главный признак того, что подключение работает -->
      <span
        v-if="syncLine"
        class="text-xs text-muted-foreground leading-tight"
      >
        {{ syncLine }}
      </span>

      <!-- Пауза: ключ сохранён, возврат одним действием -->
      <span
        v-if="props.card.state === 'Inactive'"
        class="text-xs text-muted-foreground leading-tight"
      >
        Синхронизация остановлена. Данные и ключ сохранены — включение без повторного ввода.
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

      <!-- Маркетплейс отклонил ключ: канал и данные на месте -->
      <span
        v-if="props.card.state === 'CredentialsRejected'"
        class="text-xs text-warning leading-tight"
      >
        Маркетплейс отклонил ключ, импорт остановлен. Канал и данные сохранены — обновите ключ,
        чтобы продолжить.
      </span>
    </CardContent>

    <CardFooter class="mt-auto flex items-center gap-2">
      <Button
        v-if="primaryAction"
        class="primary-action"
        :disabled="primaryAction.disabled === true"
        @click="runAction(primaryAction)"
      >
        {{ primaryAction.label }}
      </Button>

      <DropdownMenu v-if="menuActions.length > 0">
        <DropdownMenuTrigger
          class="ml-auto inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="menuLabel"
        >
          <MoreVertical class="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            v-for="action in menuActions"
            :key="action.key"
            :disabled="action.disabled === true"
            @select="runAction(action)"
          >
            {{ action.label }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </CardFooter>
  </Card>
</template>
