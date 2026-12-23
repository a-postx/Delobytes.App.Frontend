<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import StatsStrip from '@/components/ui/stats-strip/StatsStrip.vue'
import { integrationsApi } from '@/services/api'
import type { ProductImportJob, SyncStatusResponse } from '@/types'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { usePolling } from '@/composables/usePolling'
import { usePermissions } from '@/composables/usePermissions'
import { useTenantToday } from '@/composables/useTenantToday'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import { formatTenantShortDateTime } from '@/utils/financeFormat'
import ErrorState from '@/components/feedback/ErrorState.vue'
import SyncAttentionList from '@/components/sync/SyncAttentionList.vue'
import SyncStreamsTable from '@/components/sync/SyncStreamsTable.vue'
import SyncRunsTable from '@/components/sync/SyncRunsTable.vue'
import {
  buildAttentionItems,
  buildRunViews,
  buildStreamViews,
  buildSyncKpis,
  filterRunsBySource,
  filterStreamsBySource,
  sourceOptions,
} from '@/components/sync/syncStatusModel'
import type {
  StreamSource,
  SyncAttentionItem,
  SyncRunView,
  SyncStreamView,
} from '@/components/sync/syncStatusModel'

const { timeZone } = useTenantToday()
const { isAdministrator } = usePermissions()

const statusResource = useAsyncResource<SyncStatusResponse>({
  fetcher: (signal) => integrationsApi.getSyncStatus(signal),
  fallbackMessage: 'Не удалось загрузить статус синхронизации',
})

const jobsResource = useAsyncResource<ProductImportJob[]>({
  fetcher: async (signal) => {
    const response = await integrationsApi.getJobs({ page: 1, pageSize: 20 }, signal)
    return response.jobs
  },
  fallbackMessage: 'Не удалось загрузить историю запусков',
})

const selectedSource: Ref<string | null> = ref<string | null>(null)
const isManualRefreshing: Ref<boolean> = ref<boolean>(false)

const statusData: ComputedRef<SyncStatusResponse | null> = computed<SyncStatusResponse | null>(
  () => statusResource.data.value,
)

const streams: ComputedRef<SyncStreamView[]> = computed<SyncStreamView[]>(() => {
  const data: SyncStatusResponse | null = statusData.value
  if (data === null) {
    return []
  }
  return buildStreamViews(data.streams, data.asOf, timeZone.value)
})

const sources: ComputedRef<Array<{ code: string; label: string }>> = computed(() =>
  sourceOptions(statusData.value?.streams ?? []),
)

const visibleStreams: ComputedRef<SyncStreamView[]> = computed<SyncStreamView[]>(() =>
  filterStreamsBySource(streams.value, selectedSource.value),
)

const kpis: ComputedRef<ReturnType<typeof buildSyncKpis>> = computed(() =>
  buildSyncKpis(streams.value, timeZone.value),
)

const attentionItems: ComputedRef<SyncAttentionItem[]> = computed<SyncAttentionItem[]>(() =>
  buildAttentionItems(visibleStreams.value),
)

const sourceMap: ComputedRef<Map<string, StreamSource>> = computed(() => {
  const map: Map<string, StreamSource> = new Map()
  for (const stream of statusData.value?.streams ?? []) {
    map.set(stream.connectionId, {
      templateCode: stream.templateCode,
      templateDisplayName: stream.templateDisplayName,
    })
  }
  return map
})

const runs: ComputedRef<SyncRunView[]> = computed<SyncRunView[]>(() =>
  buildRunViews(jobsResource.data.value ?? [], sourceMap.value, timeZone.value),
)

const visibleRuns: ComputedRef<SyncRunView[]> = computed<SyncRunView[]>(() =>
  filterRunsBySource(runs.value, selectedSource.value),
)

const hasActiveRuns: ComputedRef<boolean> = computed<boolean>(() =>
  (jobsResource.data.value ?? []).some(
    (job: ProductImportJob) => job.status === 'Pending' || job.status === 'Running',
  ),
)

const asOfLabel: ComputedRef<string> = computed<string>(() => {
  const asOf: string = statusData.value?.asOf ?? ''
  return asOf ? formatTenantShortDateTime(asOf, timeZone.value) : ''
})

const isInitialLoading: ComputedRef<boolean> = computed<boolean>(
  () => statusResource.isInitialLoading.value || jobsResource.isInitialLoading.value,
)

const statusFailureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() => {
  const error = statusResource.error.value
  return error && statusResource.isLoadingError.value
    ? describeFailure(error, 'Не удалось загрузить статус синхронизации')
    : null
})

const loadAll = async (): Promise<boolean> => {
  const [status, jobs] = await Promise.all([statusResource.load(), jobsResource.load()])
  return status !== null && jobs !== null
}

const { start: startPolling } = usePolling(
  async () => loadAll(),
  {
    interval: 5000,
    shouldContinue: () => hasActiveRuns.value,
    onError: (err) => console.error('Sync status polling error:', err),
  },
)

const refresh = async (): Promise<void> => {
  isManualRefreshing.value = true
  try {
    await loadAll()
    if (hasActiveRuns.value) {
      startPolling()
    }
  } finally {
    isManualRefreshing.value = false
  }
}

onMounted(async () => {
  await loadAll()
  if (hasActiveRuns.value) {
    startPolling()
  }
})
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-semibold tracking-tight">
          Синхронизация данных
        </h1>
        <p
          v-if="asOfLabel"
          class="text-xs text-muted-foreground tabular-nums"
        >
          Обновлено {{ asOfLabel }} · время сервера
        </p>
      </div>
      <div class="flex items-center gap-2">
        <div
          v-if="sources.length > 1"
          class="inline-flex rounded-lg bg-muted p-0.5"
          role="tablist"
          aria-label="Фильтр источников"
        >
          <button
            type="button"
            class="rounded-md px-2.5 py-1 text-xs"
            :class="selectedSource === null ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'"
            @click="selectedSource = null"
          >
            Все
          </button>
          <button
            v-for="source in sources"
            :key="source.code"
            type="button"
            class="rounded-md px-2.5 py-1 text-xs"
            :class="selectedSource === source.code ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'"
            @click="selectedSource = source.code"
          >
            {{ source.label }}
          </button>
        </div>
        <Button
          variant="outline"
          size="sm"
          class="gap-1.5"
          :disabled="isInitialLoading || isManualRefreshing"
          @click="refresh"
        >
          <RefreshCw
            class="size-4"
            :class="{ 'animate-spin': isManualRefreshing }"
          />
          Обновить
        </Button>
      </div>
    </div>

    <div
      v-if="isInitialLoading"
      class="flex flex-col gap-4"
    >
      <Skeleton class="h-20 w-full rounded-xl" />
      <Skeleton class="h-64 w-full rounded-xl" />
    </div>

    <ErrorState
      v-else-if="statusFailureCopy"
      variant="embedded"
      :title="statusFailureCopy.title"
      :description="statusFailureCopy.description"
      retry-label="Повторить"
      @retry="refresh"
    />

    <div
      v-else-if="streams.length === 0"
      class="rounded-xl border border-border bg-card p-12"
    >
      <div class="flex flex-col items-center gap-3 text-center">
        <h2 class="text-base font-semibold">
          Подключения отсутствуют
        </h2>
        <p class="max-w-md text-sm text-muted-foreground">
          Подключите маркетплейс, чтобы начать загрузку заказов, товаров и финансовых отчётов.
        </p>
        <Button
          size="sm"
          as-child
        >
          <RouterLink :to="{ name: 'sales-channels' }">
            Подключить канал
          </RouterLink>
        </Button>
      </div>
    </div>

    <template v-else>
      <StatsStrip :items="kpis" />

      <SyncAttentionList :items="attentionItems" />

      <SyncStreamsTable
        :streams="visibleStreams"
        :can-launch-import="isAdministrator"
      />

      <SyncRunsTable
        v-if="visibleRuns.length > 0"
        :runs="visibleRuns"
      />
    </template>
  </div>
</template>
