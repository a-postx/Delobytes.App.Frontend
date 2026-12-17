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
import { channelLogoUrl } from '@/utils/channelLogos'

/**
 * Карточка каталога: маркетплейс, а не созданный канал. Состояние приходит с сервера
 * (CatalogCardState), имя подключения хранится в Catalog.Channel и правится здесь же.
 */
export interface SalesChannelCardModel {
  key: string
  templateCode: string
  channelId: string | null
  connectionId: string | null
  title: string
  subtitle: string
  channelName: string | null
  state: CatalogCardState
  customerName: string | null
  customerLegalName: string | null
  customerInn: string | null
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

const logoSrc = computed<string | null>(() => channelLogoUrl(props.card.templateCode))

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
        <img
          v-if="logoSrc"
          :src="logoSrc"
          :alt="props.card.title"
          class="h-9 w-auto"
        >
        <template v-else>
          {{ props.card.title }}
        </template>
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
        class="flex min-w-0 items-center gap-1.5 text-sm text-foreground"
      >
        <span class="shrink-0 text-muted-foreground">Название:</span>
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
          class="text-sm font-semibold text-foreground leading-tight"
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

    <CardFooter class="mt-auto flex flex-wrap items-center gap-2">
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
