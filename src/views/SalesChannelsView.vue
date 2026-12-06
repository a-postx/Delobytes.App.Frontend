<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus } from 'lucide-vue-next'
import { toast } from 'vue-sonner'
import { integrationsApi, channelsApi } from '@/services/api'
import type { CatalogCard } from '@/types'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import type { ApiError } from '@/types/errors'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import ChannelCard from '@/components/features/ChannelCard.vue'
import type { SalesChannelCardModel } from '@/components/features/ChannelCard.vue'
import CreateChannelDialog from '@/components/features/CreateChannelDialog.vue'
import CreateConnectionDialog from '@/components/features/CreateConnectionDialog.vue'

/** Поллинг после подключения: канал создаётся в Catalog асинхронно, обычно за доли секунды. */
const PROVISIONING_POLL_INTERVAL_MS = 500
const PROVISIONING_POLL_TIMEOUT_MS = 10_000

const catalog = ref<CatalogCard[]>([])
const customChannels = ref<ChannelItem[]>([])
const isLoading = ref<boolean>(true)
const loadError = ref<ApiError | null>(null)

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  loadError.value ? describeFailure(loadError.value, 'Не удалось загрузить каналы продаж') : null,
)

const isCreateChannelDialogOpen = ref<boolean>(false)
const isConnectDialogOpen = ref<boolean>(false)
const connectTarget = ref<CatalogCard | null>(null)
const renamingChannelId = ref<string | null>(null)

/**
 * Карточки каталога и собственные каналы показываются вместе, но это разные сущности:
 * у каталога есть шаблон и подключение, у собственного канала — только имя и ручной учёт.
 */
const cards = computed<SalesChannelCardModel[]>(() => {
  const templateCards: SalesChannelCardModel[] = catalog.value.map((item: CatalogCard) => ({
    key: item.templateCode,
    kind: 'template',
    channelId: item.channelId,
    connectionId: item.connectionId,
    title: item.displayName,
    subtitle: item.description ?? 'Интеграция с маркетплейсом',
    state: item.state,
    maskedApiKey: item.maskedApiKey,
    customerName: item.customerName,
    customerLegalName: item.customerLegalName,
    customerInn: item.customerInn,
    lastSyncAt: item.lastSyncAt,
  }))

  const ownCards: SalesChannelCardModel[] = customChannels.value.map((channel: ChannelItem) => ({
    key: channel.id,
    kind: 'custom',
    channelId: channel.id,
    connectionId: null,
    title: channel.name,
    subtitle: 'Собственный канал',
    state: 'CustomNoApi',
    maskedApiKey: null,
    customerName: null,
    customerLegalName: null,
    customerInn: null,
    lastSyncAt: null,
  }))

  return [...templateCards, ...ownCards]
})

const loadCatalog = async (): Promise<CatalogCard[] | null> => {
  const call = useApiCall<CatalogCard[]>({ fallbackMessage: 'Не удалось загрузить каталог подключений' })
  const result = await call.executeSafe(() => integrationsApi.getCatalog())

  if (call.error.value) {
    loadError.value ??= call.error.value
  }

  return result
}

const loadCustomChannels = async (): Promise<ChannelItem[]> => {
  const call = useApiCall<GetChannelsResponse>({ fallbackMessage: 'Не удалось загрузить собственные каналы' })
  const result = await call.executeSafe(() => channelsApi.getAll())

  if (call.error.value) {
    loadError.value ??= call.error.value
  }

  return (result?.items ?? []).filter((channel: ChannelItem) => channel.isCustom)
}

const loadAll = async (): Promise<void> => {
  isLoading.value = true
  loadError.value = null

  const [catalogItems, channels] = await Promise.all([loadCatalog(), loadCustomChannels()])

  catalog.value = catalogItems ?? []
  customChannels.value = channels
  isLoading.value = false
}

onMounted(loadAll)

/**
 * Ждёт, пока карточка перестанет быть Provisioning. Таймаут не ошибка: канал продолжает
 * создаваться на бэкенде, а реконсилер доведёт его до Active или Failed.
 */
const waitForProvisioning = async (templateCode: string): Promise<void> => {
  const deadline = Date.now() + PROVISIONING_POLL_TIMEOUT_MS

  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, PROVISIONING_POLL_INTERVAL_MS))

    const items = await loadCatalog()

    if (items) {
      catalog.value = items
    }

    const card = catalog.value.find((item: CatalogCard) => item.templateCode === templateCode)

    if (card && card.state !== 'Provisioning') {
      return
    }
  }

  toast.warning('Канал создаётся дольше обычного. Состояние обновится само.')
}

const openConnectDialog = (templateCode: string): void => {
  connectTarget.value = catalog.value.find((item: CatalogCard) => item.templateCode === templateCode) ?? null
  isConnectDialogOpen.value = true
}

const handleConnected = async (templateCode: string): Promise<void> => {
  await loadAll()
  await waitForProvisioning(templateCode)
}

const handlePause = async (connectionId: string): Promise<void> => {
  try {
    await integrationsApi.pauseConnection(connectionId)
    toast.success('Подключение приостановлено. Данные и ключ сохранены.')
    await loadAll()
  } catch {
    toast.error('Не удалось приостановить подключение, попробуйте позже')
  }
}

const handleResume = async (connectionId: string): Promise<void> => {
  try {
    await integrationsApi.resumeConnection(connectionId)
    toast.success('Подключение возобновлено')
    await loadAll()
  } catch {
    toast.error('Не удалось возобновить подключение, попробуйте позже')
  }
}

const handleRename = async (channelId: string, name: string): Promise<void> => {
  renamingChannelId.value = channelId

  try {
    await channelsApi.rename(channelId, name)
    toast.success('Название канала обновлено')
    await loadAll()
  } catch {
    toast.error('Не удалось переименовать канал, попробуйте позже')
  } finally {
    renamingChannelId.value = null
  }
}

const handleCustomChannelCreated = async (): Promise<void> => {
  await loadAll()
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div class="flex items-center justify-between">
      <div class="flex flex-col gap-2">
        <h1 class="text-xl font-bold">
          Каналы продаж
        </h1>
        <p class="text-muted-foreground">
          Подключите маркетплейс и введите ключ доступа. Подключение можно приостановить в любой
          момент — канал, товары и история останутся на месте.
        </p>
      </div>
      <Button
        class="gap-2"
        variant="outline"
        @click="isCreateChannelDialogOpen = true"
      >
        <Plus class="size-4" />
        Свой канал
      </Button>
    </div>

    <!-- Skeleton grid while loading -->
    <div
      v-if="isLoading"
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <div
        v-for="n in 3"
        :key="n"
        class="rounded-lg border bg-card p-6 flex flex-col gap-4"
      >
        <div class="flex flex-col gap-2">
          <Skeleton class="h-5 w-2/3" />
          <Skeleton class="h-4 w-full" />
          <Skeleton class="h-4 w-4/5" />
        </div>
        <Skeleton class="h-3 w-1/4" />
        <Skeleton class="h-9 w-28 mt-auto" />
      </div>
    </div>

    <ErrorState
      v-else-if="failureCopy && cards.length === 0"
      variant="embedded"
      :title="failureCopy.title"
      :description="failureCopy.description"
      retry-label="Повторить"
      @retry="loadAll"
    />

    <div
      v-else-if="cards.length === 0"
      class="rounded-lg border border-dashed p-10 text-center text-muted-foreground"
    >
      Каталог подключений пуст. Создайте собственный канал, чтобы вести учёт вручную.
    </div>

    <div
      v-else
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <ChannelCard
        v-for="card in cards"
        :key="card.key"
        :card="card"
        :is-renaming="renamingChannelId === card.channelId"
        @connect="openConnectDialog"
        @pause="handlePause"
        @resume="handleResume"
        @rename="handleRename"
      />
    </div>
  </div>

  <!-- Создание собственного канала: без API, ручной учёт -->
  <CreateChannelDialog
    v-model="isCreateChannelDialogOpen"
    :templates="[]"
    custom-only
    @created="handleCustomChannelCreated"
  />

  <!-- Подключение маркетплейса: один шаг, канал создаётся на бэкенде -->
  <CreateConnectionDialog
    v-if="connectTarget"
    v-model="isConnectDialogOpen"
    :template-code="connectTarget.templateCode"
    :template-display-name="connectTarget.displayName"
    @connected="handleConnected"
  />
</template>
