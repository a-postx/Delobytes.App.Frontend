<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Store } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import ProductChannelSummaryRow from '@/components/products/ProductChannelSummaryRow.vue'
import type { ProductChannelLink } from '@/types/products'

/**
 * Содержимое привязок к каналам грузится страницей при первом открытии этой вкладки: карточка
 * товара отдаёт только идентичность привязок (канал и внешний артикул). Поэтому таб умеет
 * показывать загрузку и сбой наравне с данными — как и соседняя вкладка «Себестоимость».
 */
const props = defineProps<{
  links: ProductChannelLink[]
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

const router = useRouter()

const hasLinks = computed<boolean>(() => props.links.length > 0)

const goToSalesChannels = (): void => {
  void router.push({ name: 'sales-channels' })
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      v-if="loading"
      class="flex flex-col gap-2"
      aria-busy="true"
    >
      <Skeleton
        v-for="n in 3"
        :key="n"
        class="h-[68px] w-full rounded-xl"
      />
    </div>

    <ErrorState
      v-else-if="error"
      variant="compact"
      title="Не удалось загрузить каналы продаж"
      :description="error"
      retry-label="Повторить"
      @retry="emit('retry')"
    />

    <div
      v-else-if="!hasLinks"
      class="flex flex-col items-center justify-center gap-4 py-16 text-center"
    >
      <Store class="size-16 text-muted-foreground/40" />
      <div>
        <h2 class="mb-2 text-lg font-semibold">
          Товар не привязан ни к одному каналу
        </h2>
        <p class="mb-4 max-w-sm text-sm text-muted-foreground">
          Карточки на Wildberries, Ozon и других площадках появятся здесь после привязки товара к каналу продаж.
        </p>
        <Button
          variant="outline"
          @click="goToSalesChannels"
        >
          Перейти к каналам продаж
        </Button>
      </div>
    </div>

    <div
      v-else
      class="flex flex-col gap-2"
    >
      <ProductChannelSummaryRow
        v-for="link in links"
        :key="link.channelId"
        :link="link"
      />
    </div>
  </div>
</template>
