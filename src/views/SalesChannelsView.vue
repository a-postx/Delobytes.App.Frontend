<script setup lang="ts">
import { onMounted } from 'vue'
import { Store } from 'lucide-vue-next'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import ChannelCard from '@/components/features/ChannelCard.vue'
import CreateConnectionDialog from '@/components/features/CreateConnectionDialog.vue'
import { useSalesChannelsCatalog } from '@/composables/useSalesChannelsCatalog'

/**
 * Каталог подключений к маркетплейсам. Состояние, загрузка и действия живут в
 * `useSalesChannelsCatalog`; экран отвечает только за раскладку и тексты.
 */
const {
  cards,
  isLoading,
  failureCopy,
  isConnectDialogOpen,
  connectTarget,
  connectTargetClientId,
  renamingChannelId,
  loadAll,
  openConnectDialog,
  handleConnected,
  handlePause,
  handleResume,
  handleRename,
} = useSalesChannelsCatalog()

onMounted(() => {
  void loadAll()
})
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

    <!-- Skeleton grid while loading: повторяет геометрию карточки, иначе контент «прыгает» -->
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
        <Skeleton class="h-3 w-1/3" />
        <div class="mt-auto flex items-center gap-2">
          <Skeleton class="h-9 w-28" />
          <Skeleton class="h-9 w-24" />
        </div>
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
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch"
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
    :existing-client-id="connectTargetClientId"
    @connected="handleConnected"
  />
</template>
