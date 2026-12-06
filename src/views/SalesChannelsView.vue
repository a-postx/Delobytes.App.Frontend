<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ComputedRef } from 'vue'
import { Store } from 'lucide-vue-next'
import { toast } from 'vue-sonner'
import { integrationsApi, channelsApi } from '@/services/api'
import type { CatalogCard } from '@/types'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import type { ApiError } from '@/types/errors'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import ChannelCard from '@/components/features/ChannelCard.vue'
import type { SalesChannelCardModel } from '@/components/features/ChannelCard.vue'
import CreateConnectionDialog from '@/components/features/CreateConnectionDialog.vue'

/** Поллинг после подключения: канал создаётся в Catalog асинхронно, обычно за доли секунды. */
const PROVISIONING_POLL_INTERVAL_MS = 500
const PROVISIONING_POLL_TIMEOUT_MS = 10_000

const catalog = ref<CatalogCard[]>([])
// Каналы нужны только ради имени подключения: состояние карточки приходит из каталога.
const channels = ref<ChannelItem[]>([])
const isLoading = ref<boolean>(true)
const loadError = ref<ApiError | null>(null)

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  loadError.value ? describeFailure(loadError.value, 'Не удалось загрузить каналы продаж') : null,
)

const isConnectDialogOpen = ref<boolean>(false)
const connectTarget = ref<CatalogCard | null>(null)
const renamingChannelId = ref<string | null>(null)

const channelNameById = computed<Map<string, string>>(() =>
  new Map(channels.value.map((channel: ChannelItem) => [channel.id, channel.name])),
)

const cards = computed<SalesChannelCardModel[]>(() =>
  catalog.value.map((item: CatalogCard) => ({
    key: item.templateCode,
    channelId: item.channelId,
    connectionId: item.connectionId,
    title: item.displayName,
    subtitle: item.description ?? 'Интеграция с маркетплейсом',
    channelName: item.channelId ? (channelNameById.value.get(item.channelId) ?? null) : null,
    state: item.state,
    maskedApiKey: item.maskedApiKey,
    customerName: item.customerName,
    customerLegalName: item.customerLegalName,
    customerInn: item.customerInn,
    lastSyncAt: item.lastSyncAt,
  })),
)

const loadCatalog = async (): Promise<CatalogCard[] | null> => {
  const call = useApiCall<CatalogCard[]>({ fallbackMessage: 'Не удалось загрузить каталог подключений' })
  const result = await call.executeSafe(() => integrationsApi.getCatalog())

  if (call.error.value) {
    loadError.value ??= call.error.value
  }

  return result
}

const loadChannels = async (): Promise<ChannelItem[]> => {
  const call = useApiCall<GetChannelsResponse>({ fallbackMessage: 'Не удалось загрузить каналы продаж' })
  const result = await call.executeSafe(() => channelsApi.getAll())

  if (call.error.value) {
    loadError.value ??= call.error.value
  }

  return result?.items ?? []
}

const loadAll = async (): Promise<void> => {
  isLoading.value = true
  loadError.value = null

  const [catalogItems, channelItems] = await Promise.all([loadCatalog(), loadChannels()])

  catalog.value = catalogItems ?? []
  channels.value = channelItems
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
      channels.value = await loadChannels()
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
    toast.success('Название подключения обновлено')
    channels.value = await loadChannels()
  } catch {
    toast.error('Не удалось переименовать подключение, попробуйте позже')
  } finally {
    renamingChannelId.value = null
  }
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div class="flex flex-col gap-1">
      <h1 class="text-xl font-bold flex items-center gap-2">
        <Store class="size-5 text-primary" />
        Каналы продаж
      </h1>
      <p class="text-sm text-muted-foreground">
        Подключите маркетплейс и введите ключ доступа. Подключение можно приостановить в любой
        момент — канал, товары и история останутся на месте.
      </p>
    </div>

    <!-- Skeleton grid while loading -->
    <div
      v-if="isLoading"
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <div
        v-for="n in 3"
        :key="n"
        class="rounded-xl border border-border bg-card p-6 flex flex-col gap-4"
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
      class="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card py-16 text-center"
    >
      <Store class="size-10 text-muted-foreground/40" />
      <p class="text-sm text-muted-foreground">
        Каталог подключений пуст
      </p>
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

  <!-- Подключение маркетплейса: один шаг, канал создаётся на бэкенде -->
  <CreateConnectionDialog
    v-if="connectTarget"
    v-model="isConnectDialogOpen"
    :template-code="connectTarget.templateCode"
    :template-display-name="connectTarget.displayName"
    @connected="handleConnected"
  />
</template>
