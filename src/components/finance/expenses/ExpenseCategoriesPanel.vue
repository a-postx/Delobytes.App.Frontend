<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { PnlExpenseCategory } from '@/types/financeExpenses'

interface Props {
  categories: PnlExpenseCategory[]
  loading: boolean
  error: string | null
  canWrite: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'add'): void
  (event: 'retry'): void
}>()

const sortedCategories: ComputedRef<PnlExpenseCategory[]> = computed<PnlExpenseCategory[]>(() =>
  [...props.categories].sort((left: PnlExpenseCategory, right: PnlExpenseCategory) =>
    left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'ru')),
)
</script>

<template>
  <DashboardWidget
    title="Категории"
    title-class="text-base"
    description="Можно создать для ручных расходов"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <Button
        v-if="props.canWrite"
        size="sm"
        variant="outline"
        @click="emit('add')"
      >
        <Plus class="size-3.5" />
        Добавить
      </Button>
    </template>

    <template #skeleton>
      <div class="flex flex-col gap-3">
        <Skeleton class="h-4 w-32" />
        <Skeleton class="h-4 w-44" />
        <Skeleton class="h-4 w-28" />
      </div>
    </template>

    <p
      v-if="sortedCategories.length === 0"
      class="text-sm text-muted-foreground"
    >
      Категорий пока нет. Добавьте категорию, чтобы выбрать её при ручном вводе расхода.
    </p>

    <ul
      v-else
      class="flex flex-col divide-y divide-border/70"
    >
      <li
        v-for="category in sortedCategories"
        :key="category.id"
        class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
      >
        <span class="truncate text-sm font-medium">{{ category.name }}</span>
        <Badge
          v-if="category.isSystem"
          variant="secondary"
          class="shrink-0"
        >
          Системная
        </Badge>
      </li>
    </ul>
  </DashboardWidget>
</template>
