<script setup lang="ts">
import { computed } from 'vue'
import { Package } from 'lucide-vue-next'
import { CopyButton } from '@/components/ui/copy-button'
import ProductChannelBadges from '@/components/products/ProductChannelBadges.vue'
import type { GetProductResponse, ProductChannelLink } from '@/types/products'

const props = defineProps<{
  product: GetProductResponse | null
}>()

const channelLinks = computed<ProductChannelLink[]>(() => props.product?.channelLinks ?? [])

const channelCount = computed<number>(() => channelLinks.value.length)
</script>

<template>
  <div class="flex items-center gap-4">
    <!--
      Плашка товара выровнена по центру двухстрочного блока, а не по его верху: при выравнивании
      по верху она начиналась выше заглавной буквы названия и заканчивалась раньше строки с кодом.
      Вторая строка собрана группами «Код», «SKU», «Каналы»: значение идёт сразу за подписью,
      поэтому взгляду не приходится сверять подпись и число с разных концов строки.
    -->
    <div class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10">
      <Package class="size-6 text-primary" />
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <h1 class="truncate text-2xl font-bold leading-tight tracking-tight">
        {{ product?.name || 'Редактирование товара' }}
      </h1>

      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="inline-flex items-center gap-2">
          <span class="text-sm text-muted-foreground">Код</span>
          <span class="font-mono text-sm text-muted-foreground">{{ product?.code || '—' }}</span>
          <CopyButton
            v-if="product?.code"
            :value="product.code"
            size="icon-xs"
            tooltip-text="Копировать код"
          />
        </span>

        <span
          v-if="product?.sku"
          class="inline-flex items-center gap-2"
        >
          <span class="text-sm text-muted-foreground">SKU</span>
          <span class="font-mono text-sm text-muted-foreground">{{ product.sku }}</span>
        </span>

        <div
          v-if="channelCount > 0"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="text-sm text-muted-foreground">Каналы</span>
          <ProductChannelBadges :links="channelLinks" />
        </div>
        <span
          v-else
          class="text-sm text-muted-foreground"
        >Каналов нет</span>
      </div>
    </div>
  </div>
</template>
