<script setup lang="ts">
import ProductBomEditor from '@/components/products/ProductBomEditor.vue'

defineProps<{
  productId: string
  /** SKU нужен ссылке на нормы выработки: по нему страница норм находит этот товар. */
  productSku?: string
}>()
</script>

<template>
  <ProductBomEditor
    :product-id="productId"
    :product-sku="productSku"
  />
</template>
