<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { Plus, Pencil, Trash2, Wallet } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import ErrorState from '@/components/feedback/ErrorState.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import FinancePeriodToolbar from '@/components/finance/FinancePeriodToolbar.vue'
import ExpenseFormDialog from '@/components/finance/expenses/ExpenseFormDialog.vue'
import CategoryFormDialog from '@/components/finance/expenses/CategoryFormDialog.vue'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { useTenantToday } from '@/composables/useTenantToday'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { failureMessage } from '@/composables/useApiFailureCopy'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { financeExpensesApi } from '@/services/api'
import type { GetChannelsResponse } from '@/services/api'
import { useChannelsStore } from '@/stores/channels'
import { useApiCall } from '@/composables/useApiCall'
import { toast } from 'vue-sonner'
import type {
  PnlExpenseCategory,
  PnlExpenseCategoryListResponse,
  PnlExpenseEntry,
  PnlExpenseListResponse,
} from '@/types/financeExpenses'
import { formatMoney, formatRangeLabel } from '@/utils/financeFormat'

const { timeZone } = useTenantToday()
const { canWrite } = useCurrentUser()
const filters = useFinanceFilters()
const {
  preset,
  currentRange,
  channelId,
  rangeLabel,
  setPreset,
  setCustomRange,
  setChannel,
} = filters

const channels = useAsyncResource<GetChannelsResponse>({
  fetcher: () => useChannelsStore().fetchChannels(),
  fallbackMessage: 'Не удалось загрузить каналы продаж',
})

const categories = useAsyncResource<PnlExpenseCategoryListResponse>({
  fetcher: (signal) => financeExpensesApi.getCategories(signal),
  fallbackMessage: 'Не удалось загрузить категории расходов',
})

const expenses = useAsyncResource<PnlExpenseListResponse>({
  fetcher: (signal) => financeExpensesApi.getExpenses(
    {
      from: currentRange.value.from,
      to: currentRange.value.to,
      channelId: channelId.value ?? undefined,
    },
    signal,
  ),
  fallbackMessage: 'Не удалось загрузить расходы',
})

void channels.load()
void categories.load()

watch(
  [currentRange, channelId],
  () => {
    void expenses.load()
  },
  { immediate: true },
)

const channelItems = computed(() => channels.data.value?.items ?? [])
const categoryItems: ComputedRef<PnlExpenseCategory[]> = computed(() =>
  categories.data.value?.items ?? [],
)
const expenseItems: ComputedRef<PnlExpenseEntry[]> = computed(() =>
  expenses.data.value?.items ?? [],
)
const currency: ComputedRef<string> = computed<string>(() =>
  expenses.data.value?.currency ?? 'RUB',
)
const totalAmount: ComputedRef<number> = computed<number>(() =>
  expenses.data.value?.totalAmount ?? 0,
)
const expensesError: ComputedRef<string | null> = computed<string | null>(() =>
  expenses.isLoadingError.value && expenses.error.value
    ? failureMessage(expenses.error.value)
    : null,
)

const channelNames: ComputedRef<Map<string, string>> = computed(
  () => new Map(channelItems.value.map((channel) => [channel.id, channel.name])),
)

function channelLabel(id: string | null): string {
  if (id === null) {
    return 'Все каналы'
  }
  return channelNames.value.get(id) ?? 'Канал'
}

const deletionTarget = ref<PnlExpenseEntry | null>(null)
const deleteDialogOpen = ref<boolean>(false)
const isDeleting = ref<boolean>(false)
const expenseDialogOpen = ref<boolean>(false)
const editingExpense = ref<PnlExpenseEntry | null>(null)
const categoryDialogOpen = ref<boolean>(false)

const { execute: deleteExpense } = useApiCall({
  fallbackMessage: 'Не удалось удалить расход',
})

function openCreate(): void {
  editingExpense.value = null
  expenseDialogOpen.value = true
}

function openEdit(entry: PnlExpenseEntry): void {
  editingExpense.value = entry
  expenseDialogOpen.value = true
}

function openDelete(entry: PnlExpenseEntry): void {
  deletionTarget.value = entry
  deleteDialogOpen.value = true
}

async function handleDeleteConfirm(): Promise<void> {
  if (!deletionTarget.value) {
    return
  }

  isDeleting.value = true

  try {
    await deleteExpense(() => financeExpensesApi.deleteExpense(deletionTarget.value!.id))
    toast.success('Расход удалён')
    deleteDialogOpen.value = false
    deletionTarget.value = null
    await expenses.load()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isDeleting.value = false
  }
}

async function handleSaved(): Promise<void> {
  await expenses.load()
}

async function handleCategorySaved(): Promise<void> {
  await categories.load()
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-bold">
          Расходы
        </h1>
        <p class="text-sm text-muted-foreground">
          Периодические расходы, не привязанные к заказам и SKU
        </p>
      </div>

      <div
        v-if="canWrite"
        class="flex flex-wrap items-center gap-2"
      >
        <Button
          variant="outline"
          size="sm"
          @click="categoryDialogOpen = true"
        >
          <Plus class="size-3.5" />
          Новая категория
        </Button>
        <Button
          size="sm"
          @click="openCreate"
        >
          <Plus class="size-3.5" />
          Добавить расход
        </Button>
      </div>
    </header>

    <FinancePeriodToolbar
      :preset="preset"
      :range="currentRange"
      :range-label="rangeLabel"
      :channel-id="channelId"
      :channels="channelItems"
      :time-zone="timeZone"
      @update:preset="setPreset"
      @update:range="setCustomRange"
      @update:channel="setChannel"
    />

    <Card>
      <CardHeader class="flex flex-row items-baseline justify-between gap-4">
        <CardTitle class="text-base">
          Периодические расходы за {{ rangeLabel }}
        </CardTitle>
        <span class="text-xl font-semibold tabular-nums">
          {{ formatMoney(totalAmount, currency) }}
        </span>
      </CardHeader>
      <CardContent>
        <p class="text-xs text-muted-foreground">
          Сумма учитывает долю расхода, приходящуюся на выбранный период. Расходы не распределяются
          по SKU и не входят в маржинальную прибыль по товарам.
        </p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">
          Записи
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ErrorState
          v-if="expensesError"
          variant="compact"
          title="Не удалось загрузить расходы"
          :description="expensesError"
          retry-label="Повторить"
          @retry="expenses.load()"
        />

        <div
          v-else-if="expenses.isInitialLoading.value"
          class="flex flex-col gap-2"
        >
          <Skeleton class="h-10 w-full" />
          <Skeleton class="h-10 w-full" />
          <Skeleton class="h-10 w-full" />
        </div>

        <div
          v-else-if="expenseItems.length === 0"
          class="flex flex-col items-center gap-2 py-10 text-center"
        >
          <Wallet class="size-6 text-muted-foreground" />
          <p class="text-sm text-muted-foreground">
            За выбранный период расходов нет
          </p>
          <Button
            v-if="canWrite"
            size="sm"
            variant="outline"
            @click="openCreate"
          >
            <Plus class="size-3.5" />
            Добавить расход
          </Button>
        </div>

        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-sm">
            <thead>
              <tr class="border-b text-left text-xs text-muted-foreground">
                <th class="py-2 pr-3 font-medium">
                  Категория
                </th>
                <th class="py-2 pr-3 font-medium">
                  Период
                </th>
                <th class="py-2 pr-3 text-right font-medium">
                  Сумма
                </th>
                <th class="py-2 pr-3 font-medium">
                  Канал
                </th>
                <th class="py-2 pr-3 font-medium">
                  Комментарий
                </th>
                <th
                  v-if="canWrite"
                  class="py-2 text-right font-medium"
                >
                  <span class="sr-only">Действия</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="entry in expenseItems"
                :key="entry.id"
                class="border-b border-border/50 last:border-0"
              >
                <td class="py-3 pr-3 align-top">
                  <div class="flex flex-col gap-1">
                    <span class="font-medium">{{ entry.categoryName }}</span>
                    <Badge
                      v-if="entry.source !== 'Manual'"
                      variant="secondary"
                    >
                      {{ entry.source }}
                    </Badge>
                  </div>
                </td>
                <td class="py-3 pr-3 align-top tabular-nums text-muted-foreground">
                  {{ formatRangeLabel(entry.periodFrom, entry.periodTo) }}
                </td>
                <td class="py-3 pr-3 text-right align-top">
                  <div class="flex flex-col items-end gap-0.5">
                    <span class="font-medium tabular-nums">
                      {{ formatMoney(entry.amount, entry.currency) }}
                    </span>
                    <span
                      v-if="entry.amountInRange !== entry.amount"
                      class="text-xs tabular-nums text-muted-foreground"
                    >
                      в периоде: {{ formatMoney(entry.amountInRange, entry.currency) }}
                    </span>
                  </div>
                </td>
                <td class="py-3 pr-3 align-top text-muted-foreground">
                  {{ channelLabel(entry.channelId) }}
                </td>
                <td class="max-w-[280px] py-3 pr-3 align-top text-muted-foreground">
                  <span class="break-words">{{ entry.description || '—' }}</span>
                </td>
                <td
                  v-if="canWrite"
                  class="py-3 text-right align-top"
                >
                  <div class="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Редактировать"
                      @click="openEdit(entry)"
                    >
                      <Pencil class="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Удалить"
                      @click="openDelete(entry)"
                    >
                      <Trash2 class="size-4 text-destructive" />
                    </Button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>

    <ExpenseFormDialog
      v-model:open="expenseDialogOpen"
      :expense="editingExpense"
      :categories="categoryItems"
      :channels="channelItems"
      :default-from="currentRange.from"
      :default-to="currentRange.to"
      @saved="handleSaved"
    />

    <CategoryFormDialog
      v-model:open="categoryDialogOpen"
      @saved="handleCategorySaved"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Удалить расход?"
      confirm-label="Удалить"
      loading-label="Удаление..."
      variant="destructive"
      :loading="isDeleting"
      @confirm="handleDeleteConfirm"
    >
      Расход «{{ deletionTarget?.categoryName }}» на {{ formatMoney(deletionTarget?.amount, currency) }}
      будет удалён без возможности восстановления.
    </ConfirmActionDialog>
  </div>
</template>
