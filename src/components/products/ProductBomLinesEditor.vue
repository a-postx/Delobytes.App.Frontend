<script setup lang="ts">
import { Plus, Trash2, Boxes } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import ComponentCombobox from './ComponentCombobox.vue'
import type { ComponentItem } from '@/services/api'
import type { EditableBomRow } from '@/composables/useProductBomRows'
import { COMPONENT_CATEGORY_LABELS } from '@/types/bom'
import { UNIT_LABELS } from '@/utils/units'
import { categoryBadgeVariant } from '@/utils/bomPresentation'
import type { ComponentDisplayInfo } from '@/utils/bomPresentation'

const props = defineProps<{
  rows: EditableBomRow[]
  canWrite: boolean
  isLoadingBom: boolean
  bomLoadError: string | null
  componentDisplay: (componentId: string) => ComponentDisplayInfo | null
  usedComponentIds: (row: EditableBomRow) => string[]
  setRowComponent: (row: EditableBomRow, componentId: string) => void
  rememberComponent: (component: ComponentItem) => void
  removeRow: (key: string) => void
  addRow: () => void
}>()

const emit = defineEmits<{
  retry: []
}>()
</script>

<template>
  <ErrorState
    v-if="props.bomLoadError"
    variant="compact"
    title="Не удалось загрузить состав товара"
    :description="props.bomLoadError"
    retry-label="Повторить"
    @retry="emit('retry')"
  />

  <div
    v-else-if="props.isLoadingBom"
    class="flex flex-col gap-3"
  >
    <Skeleton
      v-for="n in 3"
      :key="n"
      class="h-12 w-full rounded-lg"
    />
  </div>

  <div
    v-else-if="props.rows.length === 0"
    class="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border py-12 text-center"
  >
    <Boxes class="size-10 text-muted-foreground/40" />
    <div class="flex flex-col gap-1">
      <p class="text-sm font-medium text-foreground">
        Состав товара не задан
      </p>
      <p class="text-xs text-muted-foreground">
        Добавьте компоненты, чтобы описать единицу товара
      </p>
    </div>
  </div>

  <div
    v-else
    class="rounded-lg border border-border overflow-hidden"
  >
    <Table>
      <TableHeader>
        <TableRow class="border-b border-border">
          <TableHead class="w-12">
            #
          </TableHead>
          <TableHead>Компонент</TableHead>
          <TableHead class="w-32">
            Категория
          </TableHead>
          <TableHead class="w-36 text-right">
            Количество
          </TableHead>
          <TableHead class="w-20 text-right">
            Ед. изм.
          </TableHead>
          <TableHead
            v-if="props.canWrite"
            class="w-12"
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow
          v-for="(row, idx) in props.rows"
          :key="row.key"
          class="hover:bg-muted/40 transition-colors"
        >
          <TableCell class="text-muted-foreground tabular-nums">
            {{ idx + 1 }}
          </TableCell>
          <TableCell>
            <ComponentCombobox
              v-if="props.canWrite"
              :model-value="row.componentId"
              :selected-name="props.componentDisplay(row.componentId)?.name ?? ''"
              :clearable="row.isNew"
              :exclude-ids="props.usedComponentIds(row)"
              @update:model-value="props.setRowComponent(row, $event)"
              @select="props.rememberComponent"
            />
            <span
              v-else
              class="text-sm"
            >{{ props.componentDisplay(row.componentId)?.name ?? 'Компонент недоступен' }}</span>
          </TableCell>
          <TableCell>
            <Badge
              v-if="props.componentDisplay(row.componentId)?.category"
              :variant="categoryBadgeVariant[props.componentDisplay(row.componentId)!.category!]"
            >
              {{ COMPONENT_CATEGORY_LABELS[props.componentDisplay(row.componentId)!.category!] }}
            </Badge>
            <span
              v-else
              class="text-xs text-muted-foreground"
            >—</span>
          </TableCell>
          <TableCell class="text-right">
            <Input
              v-if="props.canWrite"
              v-model="row.quantity"
              type="number"
              step="0.01"
              min="0"
              class="text-right tabular-nums"
            />
            <span
              v-else
              class="text-sm tabular-nums"
            >{{ row.quantity }}</span>
          </TableCell>
          <TableCell class="text-right text-sm text-muted-foreground">
            {{ props.componentDisplay(row.componentId)?.unit ? UNIT_LABELS[props.componentDisplay(row.componentId)!.unit] : '—' }}
          </TableCell>
          <TableCell
            v-if="props.canWrite"
            class="text-right"
          >
            <Button
              variant="ghost"
              size="icon"
              class="size-8"
              aria-label="Удалить строку"
              @click="props.removeRow(row.key)"
            >
              <Trash2 class="size-4 text-destructive" />
            </Button>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>

  <div
    v-if="props.canWrite"
    class="flex flex-wrap items-center gap-3"
  >
    <Button
      variant="outline"
      size="sm"
      class="gap-2"
      @click="props.addRow"
    >
      <Plus class="size-4" />
      Добавить компонент
    </Button>
  </div>
</template>