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
import type { CostLineDto } from '@/types/bom'
import { COMPONENT_CATEGORY_LABELS } from '@/types/bom'
import { UNIT_LABELS } from '@/utils/units'
import { categoryBadgeVariant } from '@/utils/bomPresentation'
import type { ComponentDisplayInfo } from '@/utils/bomPresentation'
import { useTenantMoney } from '@/composables/useTenantMoney'

const props = defineProps<{
  rows: EditableBomRow[]
  canWrite: boolean
  isLoadingBom: boolean
  bomLoadError: string | null
  componentDisplay: (componentId: string) => ComponentDisplayInfo | null
  costLineByComponent: Record<string, CostLineDto>
  usedComponentIds: (row: EditableBomRow) => string[]
  setRowComponent: (row: EditableBomRow, componentId: string) => void
  rememberComponent: (component: ComponentItem) => void
  removeRow: (key: string) => void
  addRow: () => void
}>()

const emit = defineEmits<{
  retry: []
}>()

const { formatMoney } = useTenantMoney()

const priceText = (componentId: string): string => {
  const line: CostLineDto | undefined = props.costLineByComponent[componentId]
  return line ? formatMoney(line.pricePerUnit) : '—'
}

const sumText = (componentId: string): string => {
  const line: CostLineDto | undefined = props.costLineByComponent[componentId]
  return line ? formatMoney(line.lineTotal) : '—'
}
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
    v-else
    class="max-h-[65vh] overflow-auto rounded-lg border border-border"
  >
    <Table>
      <TableHeader class="sticky top-0 z-10 bg-card">
        <TableRow class="border-b border-border hover:bg-transparent">
          <TableHead class="w-10">
            #
          </TableHead>
          <TableHead>Компонент</TableHead>
          <TableHead class="w-28">
            Категория
          </TableHead>
          <TableHead class="w-28 text-right">
            Кол-во
          </TableHead>
          <TableHead class="w-20 text-right">
            Ед. изм.
          </TableHead>
          <TableHead class="w-24 text-right">
            Цена
          </TableHead>
          <TableHead class="w-28 text-right">
            Сумма
          </TableHead>
          <TableHead
            v-if="props.canWrite"
            class="w-10"
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-if="props.rows.length === 0">
          <TableRow class="hover:bg-transparent">
            <TableCell
              :colspan="props.canWrite ? 8 : 7"
              class="py-10 text-center"
            >
              <div class="flex flex-col items-center justify-center gap-2">
                <Boxes class="size-9 text-muted-foreground/40" />
                <p class="text-sm font-medium text-foreground">
                  Состав товара не задан
                </p>
                <p class="text-xs text-muted-foreground">
                  Добавьте компоненты, чтобы описать единицу товара
                </p>
              </div>
            </TableCell>
          </TableRow>
        </template>
        <template v-else>
          <TableRow
            v-for="(row, idx) in props.rows"
            :key="row.key"
            class="transition-colors hover:bg-muted/40"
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
                class="qty-input h-8 w-20 border-transparent bg-transparent px-2 text-right tabular-nums shadow-none hover:border-input focus-visible:border-ring"
              />
              <span
                v-else
                class="text-sm tabular-nums"
              >{{ row.quantity }}</span>
            </TableCell>
            <TableCell class="text-right text-sm text-muted-foreground">
              {{ props.componentDisplay(row.componentId)?.unit ? UNIT_LABELS[props.componentDisplay(row.componentId)!.unit] : '—' }}
            </TableCell>
            <TableCell class="whitespace-nowrap text-right text-sm text-muted-foreground tabular-nums">
              {{ priceText(row.componentId) }}
            </TableCell>
            <TableCell class="whitespace-nowrap text-right text-sm font-medium tabular-nums">
              {{ sumText(row.componentId) }}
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
        </template>
      </TableBody>
      <tfoot>
        <slot name="footer" />
      </tfoot>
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

<style scoped>
.qty-input {
  -moz-appearance: textfield;
  appearance: textfield;
}

.qty-input::-webkit-outer-spin-button,
.qty-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
</style>
