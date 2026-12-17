import { computed, onScopeDispose, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { toast } from 'vue-sonner'
import { integrationsApi, channelsApi } from '@/services/api'
import { useChannelsStore } from '@/stores/channels'
import type { CatalogCard } from '@/types'
import type { ChannelItem, GetChannelsResponse } from '@/services/api'
import type { ApiError } from '@/types/errors'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import type { SalesChannelCardModel } from '@/components/features/ChannelCard.vue'

/** Поллинг после подключения: канал создаётся в Catalog асинхронно, обычно за доли секунды. */
const PROVISIONING_POLL_INTERVAL_MS = 500
const PROVISIONING_POLL_TIMEOUT_MS = 10_000

export interface UseSalesChannelsCatalogReturn {
  catalog: Ref<CatalogCard[]>
  channels: Ref<ChannelItem[]>
  cards: ComputedRef<SalesChannelCardModel[]>
  isLoading: Ref<boolean>
  failureCopy: ComputedRef<FailureCopy | null>
  isConnectDialogOpen: Ref<boolean>
  connectTarget: Ref<CatalogCard | null>
  connectTargetClientId: ComputedRef<string | null>
  renamingChannelId: Ref<string | null>
  loadAll: () => Promise<void>
  openConnectDialog: (templateCode: string) => void
  handleConnected: (templateCode: string) => Promise<void>
  handlePause: (connectionId: string) => Promise<void>
  handleResume: (connectionId: string) => Promise<void>
  handleRename: (channelId: string, name: string) => Promise<void>
}

/**
 * Состояние экрана «Каналы продаж»: каталог шаблонов с состоянием подключений, имена каналов,
 * диалог подключения и действия над подключением. Экран остаётся композицией разметки.
 */
export function useSalesChannelsCatalog(): UseSalesChannelsCatalogReturn {
  const catalog = ref<CatalogCard[]>([])
  // Каналы нужны только ради имён подключения: состояние карточки приходит из каталога.
  const channels = ref<ChannelItem[]>([])
  const isLoading = ref<boolean>(true)
  const loadError = ref<ApiError | null>(null)

  const isConnectDialogOpen = ref<boolean>(false)
  const connectTarget = ref<CatalogCard | null>(null)
  const renamingChannelId = ref<string | null>(null)

  const failureCopy = computed<FailureCopy | null>(() =>
    loadError.value ? describeFailure(loadError.value, 'Не удалось загрузить каналы продаж') : null,
  )

  const channelNameById = computed<Map<string, string>>(() =>
    new Map(channels.value.map((channel: ChannelItem) => [channel.id, channel.name])),
  )

  const cards = computed<SalesChannelCardModel[]>(() =>
    catalog.value.map((item: CatalogCard) => ({
      key: item.templateCode,
      templateCode: item.templateCode,
      channelId: item.channelId,
      connectionId: item.connectionId,
      title: item.displayName,
      subtitle: item.description ?? 'Интеграция с маркетплейсом',
      channelName: item.channelId ? (channelNameById.value.get(item.channelId) ?? null) : null,
      state: item.state,
      customerName: item.customerName,
      customerLegalName: item.customerLegalName,
      customerInn: item.customerInn,
    })),
  )

  /**
   * Client ID подставляется только для живого подключения: у Available и Failed кабинета ещё нет —
   * Failed его так и не создал и ключ стёрт, поэтому диалог должен спросить Client ID заново.
   */
  const connectTargetClientId = computed<string | null>(() => {
    const target = connectTarget.value

    if (!target || target.state === 'Available' || target.state === 'Failed') {
      return null
    }

    return target.clientId
  })

  interface LoadOptions {
    /** Не показывать toast и не переводить экран в состояние ошибки (фоновый опрос). */
    silent?: boolean
  }

  const loadCatalog = async (options: LoadOptions = {}): Promise<CatalogCard[] | null> => {
    const call = useApiCall<CatalogCard[]>({
      fallbackMessage: 'Не удалось загрузить каталог подключений',
      showErrorToast: options.silent !== true,
    })
    const result = await call.executeSafe(() => integrationsApi.getCatalog())

    if (call.error.value && options.silent !== true) {
      loadError.value ??= call.error.value
    }

    return result
  }

  const loadChannels = async (options: LoadOptions = {}): Promise<ChannelItem[]> => {
    const call = useApiCall<GetChannelsResponse>({
      fallbackMessage: 'Не удалось загрузить каналы продаж',
      showErrorToast: options.silent !== true,
    })
    const result = await call.executeSafe(() => useChannelsStore().fetchChannels({ force: true }))

    if (call.error.value && options.silent !== true) {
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

  // Поллинг живёт до размонтирования экрана: без отмены он дотикивал бы после ухода со страницы.
  let provisioningController: AbortController | null = null
  let disposed = false

  const delay = (ms: number, signal: AbortSignal): Promise<void> =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms)
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        resolve()
      }, { once: true })
    })

  /**
   * Ждёт, пока карточка перестанет быть Provisioning. Таймаут — не ошибка: канал продолжает
   * создаваться на бэкенде, а реконсилер доведёт его до Active или Failed.
   */
  const waitForProvisioning = async (templateCode: string): Promise<void> => {
    if (disposed) {
      return
    }

    provisioningController?.abort()

    const controller = new AbortController()
    provisioningController = controller

    const deadline = Date.now() + PROVISIONING_POLL_TIMEOUT_MS

    try {
      while (!controller.signal.aborted && !disposed && Date.now() < deadline) {
        await delay(PROVISIONING_POLL_INTERVAL_MS, controller.signal)

        if (controller.signal.aborted) {
          return
        }

        const items = await loadCatalog({ silent: true })

        if (items) {
          catalog.value = items
          channels.value = await loadChannels({ silent: true })
        }

        const card = catalog.value.find((item: CatalogCard) => item.templateCode === templateCode)

        if (card && card.state !== 'Provisioning') {
          return
        }
      }

      if (!controller.signal.aborted) {
        toast.warning('Канал создаётся дольше обычного. Состояние обновится само.')
      }
    } finally {
      if (provisioningController === controller) {
        provisioningController = null
      }
    }
  }

  onScopeDispose(() => {
    disposed = true
    provisioningController?.abort()
    provisioningController = null
  })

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

  return {
    catalog,
    channels,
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
  }
}
