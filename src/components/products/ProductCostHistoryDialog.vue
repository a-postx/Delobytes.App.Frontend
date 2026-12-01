<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { History, TrendingUp, X } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'vue-sonner'
import { productCostApi } from '@/services/api'
import type { CostBasis, ProductCostPeriodDto, ProductDirectCostVersionDto } from '@/types/bom'
import { COST_BASIS_LABELS } from '@/types/bom'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useTenantToday } from '@/composables/useTenantToday'
import { formatIsoDateOnly } from '@/utils/format'
import ProductCostVersionsChart from './ProductCostVersionsChart.vue'

const props = defineProps<{ productId: string }>()
const open = defineModel<boolean>('open', { required: true })

const { formatMoney } = useTenantMoney()
const { todayIso } = useTenantToday()

/** Закрытый период: дата окончания уже известна, поэтому тип её не допускает null. */
interface ClosedCostPeriod {
  validFrom: string
  validTo: string
  totalCost: number
  basis: CostBasis
  isComplete: boolean
}

const periods = ref<ProductCostPeriodDto[]>([])
const isLoading = ref<boolean>(false)

/**
 * Действующий период идёт первым и отдельной карточкой: пользователь открывает историю, чтобы
 * сопоставить текущую цифру с тем, как к ней пришли, а не чтобы прочитать самый старый факт.
 */
const currentPeriod: ComputedRef<ProductCostPeriodDto | null> = computed<ProductCostPeriodDto | null>(
  () => periods.value.find(period => period.validTo === null) ?? null,
)

const previousPeriods: ComputedRef<ClosedCostPeriod[]> = computed<ClosedCostPeriod[]>(() =>
  periods.value
    .filter(period => period.validTo !== null)
    .map(period => ({
      validFrom: period.validFrom,
      validTo: period.validTo as string,
      totalCost: period.totalCost,
      basis: period.basis,
      isComplete: period.isComplete,
    }))
    .reverse(),
)

/** График работает с версиями, а период — та же версия, только посчитанная по всем входам. */
const chartVersions: ComputedRef<ProductDirectCostVersionDto[]> = computed<ProductDirectCostVersionDto[]>(() =>
  periods.value.map(period => ({
    id: period.validFrom,
    amountPerUnit: period.totalCost,
    validFrom: period.validFrom,
    validTo: period.validTo,
    createdAt: period.validFrom,
  })),
)

const loadPeriods = async (): Promise<void> => {
  isLoading.value = true
  try {
    const response = await productCostApi.getCostPeriods(props.productId)
    periods.value = response.items
  } catch {
    toast.error('Не удалось загрузить историю себестоимости')
  } finally {
    isLoading.value = false
  }
}

// Данные загружаются лениво — только при первом открытии диалога, не на монтировании родителя.
watch(open, (isOpen) => {
  if (isOpen) {
    void loadPeriods()
  }
})
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="bg-background/80 backdrop-blur-sm fixed inset-0 z-50" />
      <DialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[85vh] w-[90vw] max-w-[720px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto">
        <div class="flex items-start justify-between mb-4">
          <div class="flex flex-col gap-1">
            <DialogTitle class="text-lg font-semibold flex items-center gap-2">
              <History class="size-5 text-primary" />
              История себестоимости
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground">
              Периоды, в которые действовала такая себестоимость единицы
            </DialogDescription>
          </div>
          <DialogClose as-child>
            <Button
              variant="ghost"
              size="icon"
              class="size-8"
            >
              <X class="size-4" />
            </Button>
          </DialogClose>
        </div>

        <div
          v-if="isLoading"
          class="flex flex-col gap-3"
        >
          <Skeleton
            v-for="n in 3"
            :key="n"
            class="h-16 w-full rounded-lg"
          />
        </div>

        <template v-else>
          <!-- Действующая себестоимость: то, с чем пользователь сверяет историю -->
          <div
            v-if="currentPeriod"
            class="mb-5 flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-4"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="text-xs font-medium text-muted-foreground">Сейчас</span>
              <span class="text-xs text-muted-foreground tabular-nums">с {{ formatIsoDateOnly(currentPeriod.validFrom) }}</span>
            </div>
            <span class="text-2xl font-bold tabular-nums text-primary">{{ formatMoney(currentPeriod.totalCost) }}</span>
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">
                {{ COST_BASIS_LABELS[currentPeriod.basis] }}
              </Badge>
              <Badge :variant="currentPeriod.isComplete ? 'success' : 'warning'">
                {{ currentPeriod.isComplete ? 'Полный расчёт' : 'Неполный расчёт' }}
              </Badge>
              <span>за единицу товара</span>
            </div>
          </div>

          <div
            v-if="chartVersions.length > 1"
            class="mb-5 flex flex-col gap-2"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-sm font-semibold flex items-center gap-2">
                <TrendingUp class="size-4 text-primary" />
                Изменения
              </h3>
              <span class="text-xs text-muted-foreground">периодов: {{ periods.length }}</span>
            </div>
            <ProductCostVersionsChart
              :versions="chartVersions"
              :today="todayIso()"
            />
          </div>

          <div
            v-if="previousPeriods.length > 0"
            class="flex flex-col gap-2"
          >
            <h3 class="text-sm font-semibold">
              Прошлые периоды
            </h3>
            <div class="version-list">
              <div
                v-for="period in previousPeriods"
                :key="period.validFrom"
                class="version-row"
              >
                <span class="tabular">
                  с {{ formatIsoDateOnly(period.validFrom) }} по {{ formatIsoDateOnly(period.validTo) }}
                </span>
                <span class="version-row__amount">{{ formatMoney(period.totalCost) }}</span>
                <Badge variant="secondary">
                  {{ COST_BASIS_LABELS[period.basis] }}
                </Badge>
                <span class="text-xs text-muted-foreground">{{ period.isComplete ? '' : 'неполный' }}</span>
              </div>
            </div>
          </div>

          <div
            v-if="periods.length === 0"
            class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-12 text-center"
          >
            <History class="size-8 text-muted-foreground/40" />
            <p class="text-sm text-muted-foreground">
              Себестоимость ещё не рассчитана
            </p>
          </div>
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
