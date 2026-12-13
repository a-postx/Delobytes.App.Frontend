<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Package } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui/tabs'
import ProductPageHeader from '@/components/products/ProductPageHeader.vue'
import ProductOverviewTab from '@/components/products/ProductOverviewTab.vue'
import ProductChannelsTab from '@/components/products/ProductChannelsTab.vue'
import ProductCostTab from '@/components/products/ProductCostTab.vue'
import SaveBar from '@/components/draft/SaveBar.vue'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { toast } from 'vue-sonner'
import { catalogProductsApi } from '@/services/api'
import { extractErrorCode, extractErrorMessage } from '@/composables/useApi'
import { describeFailure, failureMessage } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import { useAsyncResource } from '@/composables/useAsyncResource'
import type { UseAsyncResource } from '@/composables/useAsyncResource'
import type { GetProductResponse, GetProductChannelLinksResponse, ProductChannelLink } from '@/types/products'
import type { ApiError } from '@/types/errors'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { provideDraftRegistry } from '@/composables/usePageDraft'

type ProductTab = 'overview' | 'channels' | 'cost'

type SavedPatch = Pick<GetProductResponse, 'sku' | 'name' | 'description' | 'barcodes' | 'packingUnit'>

const PRODUCT_TABS: readonly ProductTab[] = ['overview', 'channels', 'cost']
const DEFAULT_TAB: ProductTab = 'overview'

const route = useRoute()
const router = useRouter()
const { canWrite } = useCurrentUser()

provideDraftRegistry()

const productId = computed<string>(() => route.params.id as string)

const FALLBACK_LOAD_MESSAGE = 'Не удалось загрузить товар'

const isLoading = ref<boolean>(true)
const notFound = ref<boolean>(false)
const loadError = ref<FailureCopy | null>(null)
const product = ref<GetProductResponse | null>(null)

const isProductTab = (value: unknown): value is ProductTab =>
  typeof value === 'string' && (PRODUCT_TABS as readonly string[]).includes(value)

const activeTab = ref<ProductTab>(DEFAULT_TAB)

/** Раз true — остаётся true: правки состава не должны теряться при переключении вкладок. */
const costTabVisited = ref<boolean>(false)

const channelCount = computed<number>(() => product.value?.channelLinks?.length ?? 0)

/**
 * Содержимое привязок к каналам (баркоды, фото и габариты карточек). Карточка товара отдаёт
 * только идентичность привязок, поэтому вкладка «Каналы продаж» читает это отдельным запросом
 * при первом открытии. Состояние живёт на странице, а не во вкладке: вкладка размонтируется при
 * переключении, и данные не должны перечитываться при каждом возврате.
 */
const channelLinks: UseAsyncResource<GetProductChannelLinksResponse> =
  useAsyncResource<GetProductChannelLinksResponse>({
    fetcher: (signal) => catalogProductsApi.getChannelLinks(productId.value, signal),
    fallbackMessage: 'Не удалось загрузить каналы продаж',
  })

/** Запрос уже отправлялся: повторный вход во вкладку данные не перечитывает. */
const channelLinksRequested = ref<boolean>(false)

const channelLinkItems = computed<ProductChannelLink[]>(() => channelLinks.data.value?.items ?? [])

const channelLinksLoading = channelLinks.loading

const channelLinksError = computed<string | null>(() => {
  if (!channelLinks.isLoadingError.value || channelLinks.error.value === null) {
    return null
  }
  return failureMessage(channelLinks.error.value)
})

const loadChannelLinks = (): void => {
  if (!productId.value) {
    return
  }

  channelLinksRequested.value = true
  void channelLinks.load()
}

/**
 * Повтор после сбоя. Сброс обязателен: без него ресурс остаётся в статусе ошибки, и на время
 * повторного запроса пользователь видел бы тот же блок ошибки без признака загрузки.
 */
const retryChannelLinks = (): void => {
  channelLinks.reset()
  loadChannelLinks()
}

const resetChannelLinks = (): void => {
  channelLinksRequested.value = false
  channelLinks.reset()
}

/** Загружает содержимое каналов ровно один раз за визит страницы. */
const ensureChannelLinksLoaded = (): void => {
  if (channelLinksRequested.value) {
    return
  }

  loadChannelLinks()
}

watch(activeTab, (tab: ProductTab) => {
  if (tab === 'cost') {
    costTabVisited.value = true
  }
  if (tab === 'channels') {
    ensureChannelLinksLoaded()
  }
}, { immediate: true })

const resetActiveTabFromQuery = (): void => {
  const requested = route.query.tab
  activeTab.value = isProductTab(requested) ? requested : DEFAULT_TAB
}

const loadProduct = async (): Promise<void> => {
  if (!productId.value) {
    notFound.value = true
    isLoading.value = false
    return
  }

  isLoading.value = true
  notFound.value = false
  loadError.value = null

  try {
    product.value = await catalogProductsApi.getById(productId.value)
  } catch (error: unknown) {
    const status: number = (error as { response?: { status?: number } })?.response?.status ?? 0

    // Бэкенд сообщает об отсутствии товара через 404: это состояние страницы, а не сбой загрузки.
    if (status === 404) {
      notFound.value = true
      return
    }

    const apiError: ApiError = {
      code: extractErrorCode(error) ?? 'common.unexpected_error',
      message: extractErrorMessage(error, FALLBACK_LOAD_MESSAGE),
      status,
    }
    loadError.value = describeFailure(apiError, FALLBACK_LOAD_MESSAGE)
    toast.error(apiError.message)
  } finally {
    isLoading.value = false
  }
}

const syncTabQuery = (tab: ProductTab): void => {
  if (route.query.tab === tab) {
    return
  }

  void router.replace({ query: { ...route.query, tab } })
}

/**
 * Смена вкладки — не разрушительное действие: панели остаются смонтированными,
 * черновики живут в реестре страницы. Поэтому вопроса здесь нет, есть только query.
 */
const applyTab = (value: string | number): void => {
  if (!isProductTab(value) || value === activeTab.value) {
    return
  }

  activeTab.value = value
  syncTabQuery(value)
}

const handleProductSaved = (patch: SavedPatch): void => {
  if (!product.value) {
    return
  }

  product.value = { ...product.value, ...patch }
}

/**
 * Возврат идёт по истории, чтобы сохранить выборку списка (поиск, вкладку, страницу):
 * она целиком записана в адресе, который пользователь покинул. У прямой ссылки на карточку
 * истории нет, и тогда открывается каталог по умолчанию.
 */
const hasPreviousRoute = (): boolean => {
  const state: unknown = window.history.state
  if (state === null || typeof state !== 'object' || !('back' in state)) {
    return false
  }

  const back: unknown = (state as { back?: unknown }).back
  return typeof back === 'string' && back.length > 0
}

const handleCancel = (): void => {
  if (hasPreviousRoute()) {
    router.back()
    return
  }

  void router.push({ name: 'products' })
}

watch(() => route.query.tab, (tab) => {
  if (isProductTab(tab) && tab !== activeTab.value) {
    activeTab.value = tab
  }
})

watch(() => route.params.id, () => {
  resetActiveTabFromQuery()
  costTabVisited.value = false
  resetChannelLinks()
  void loadProduct()

  // Тот же таб, другой товар: watcher на activeTab не сработает, поэтому содержимое каналов
  // запрашивается явно.
  if (activeTab.value === 'channels') {
    ensureChannelLinksLoaded()
  }
})

onMounted(() => {
  resetActiveTabFromQuery()
  void loadProduct()
})
</script>

<template>
  <div class="container mx-auto max-w-7xl px-4 py-6">
    <div class="mb-4">
      <Button
        variant="ghost"
        size="sm"
        class="-ml-2 gap-2"
        @click="handleCancel"
      >
        <ArrowLeft class="size-4" />
        Назад к каталогу
      </Button>
    </div>

    <div
      v-if="isLoading"
      class="flex flex-col gap-6"
    >
      <div class="flex items-center gap-4">
        <Skeleton class="size-12 rounded-lg" />
        <div class="flex flex-1 flex-col gap-1.5">
          <Skeleton class="h-7 w-64 rounded-md" />
          <Skeleton class="h-5 w-48 rounded-md" />
        </div>
      </div>
      <Skeleton class="h-10 w-80 rounded-lg" />
      <Skeleton class="h-96 w-full rounded-xl" />
    </div>

    <!-- Ошибка загрузки: отличается от "товар не найден" текстом и не стирает форму молча -->
    <ErrorState
      v-else-if="loadError"
      variant="embedded"
      :title="loadError.title"
      :description="loadError.description"
      retry-label="Повторить"
      @retry="loadProduct"
    />

    <div
      v-else-if="notFound"
      class="flex flex-col items-center justify-center gap-4 py-12"
    >
      <Package class="size-16 text-muted-foreground/40" />
      <div class="text-center">
        <h2 class="mb-2 text-xl font-semibold">
          Товар не найден
        </h2>
        <p class="mb-4 text-sm text-muted-foreground">
          Товар с таким идентификатором не существует или был удалён.
        </p>
        <Button
          variant="outline"
          @click="handleCancel"
        >
          Вернуться к каталогу
        </Button>
      </div>
    </div>

    <div
      v-else-if="product"
      class="flex flex-col gap-6"
    >
      <ProductPageHeader :product="product" />

      <TabsRoot
        :model-value="activeTab"
        class="flex flex-col gap-4"
        @update:model-value="applyTab"
      >
        <TabsList
          class="w-full justify-start overflow-x-auto sm:w-auto sm:justify-center"
          aria-label="Разделы товара"
        >
          <TabsTrigger value="overview">
            Основные данные
          </TabsTrigger>
          <TabsTrigger value="channels">
            Каналы продаж
            <span
              v-if="channelCount > 0"
              class="rounded-full bg-muted-foreground/15 px-1.5 text-xs tabular-nums"
            >
              {{ channelCount }}
            </span>
          </TabsTrigger>
          <TabsTrigger value="cost">
            Себестоимость
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="overview"
          class="mt-0 border-0 bg-transparent p-0"
        >
          <ProductOverviewTab
            :product-id="productId"
            :product="product"
            @saved="handleProductSaved"
          />
        </TabsContent>

        <TabsContent
          value="channels"
          class="mt-0 border-0 bg-transparent p-0"
        >
          <ProductChannelsTab
            :links="channelLinkItems"
            :loading="channelLinksLoading"
            :error="channelLinksError"
            @retry="retryChannelLinks"
          />
        </TabsContent>

        <TabsContent
          value="cost"
          class="mt-0 border-0 bg-transparent p-0"
        >
          <ProductCostTab
            v-if="costTabVisited"
            :product-id="productId"
            :product-sku="product.sku"
          />
        </TabsContent>
      </TabsRoot>
    </div>

    <SaveBar v-if="canWrite" />
  </div>
</template>
