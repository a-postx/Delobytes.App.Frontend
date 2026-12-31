<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { DATA_GRID_PAGE_SIZES } from '@/components/ui/data-grid'
import type { DataGridPaginationState } from '@/components/ui/data-grid'
import { Skeleton } from '@/components/ui/skeleton'
import { StatsStrip } from '@/components/ui/stats-strip'
import type { StatsStripItem } from '@/components/ui/stats-strip'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import FinancePeriodToolbar from '@/components/finance/FinancePeriodToolbar.vue'
import ExpenseCategoriesPanel from '@/components/finance/expenses/ExpenseCategoriesPanel.vue'
import ExpenseEntriesCard from '@/components/finance/expenses/ExpenseEntriesCard.vue'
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
import { formatMoney } from '@/utils/financeFormat'
import { queryValue } from '@/utils/routeQuery'

const DEFAULT_PAGE_SIZE = 25

const route = useRoute()
const router = useRouter()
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

const page: ComputedRef<number> = computed<number>(() => {
  const raw: number = Number(queryValue(route.query.page))
  return Number.isInteger(raw) && raw >= 1 ? raw : 1
})

const pageSize: ComputedRef<number> = computed<number>(() => {
  const raw: number = Number(queryValue(route.query.size))
  return DATA_GRID_PAGE_SIZES.includes(raw) ? raw : DEFAULT_PAGE_SIZE
})

const paginationModel: ComputedRef<DataGridPaginationState> = computed<DataGridPaginationState>(() => ({
  pageIndex: page.value - 1,
  pageSize: pageSize.value,
}))

const expenses = useAsyncResource<PnlExpenseListResponse>({
  fetcher: (signal) => financeExpensesApi.getExpenses(
    {
      from: currentRange.value.from,
      to: currentRange.value.to,
      channelId: channelId.value ?? undefined,
      page: page.value,
      pageSize: pageSize.value,
    },
    signal,
  ),
  fallbackMessage: 'Не удалось загрузить расходы',
})

void channels.load()
void categories.load()

watch(
  [currentRange, channelId, page, pageSize],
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
const totalCount: ComputedRef<number> = computed<number>(() =>
  expenses.data.value?.totalCount ?? 0,
)
const expensesError: ComputedRef<string | null> = computed<string | null>(() =>
  expenses.isLoadingError.value && expenses.error.value
    ? failureMessage(expenses.error.value)
    : null,
)
const categoriesError: ComputedRef<string | null> = computed<string | null>(() =>
  categories.isLoadingError.value && categories.error.value
    ? failureMessage(categories.error.value)
    : null,
)

const channelNames: ComputedRef<Map<string, string>> = computed<Map<string, string>>(
  () => new Map(channelItems.value.map((channel) => [channel.id, channel.name])),
)

const summaryItems: ComputedRef<StatsStripItem[]> = computed<StatsStripItem[]>(() => [
  {
    key: 'total',
    label: 'Расходы за период',
    value: formatMoney(totalAmount.value, currency.value),
    caption: 'с учётом доли по дням',
  },
  {
    key: 'count',
    label: 'Записей за период',
    value: String(totalCount.value),
    caption: rangeLabel.value,
  },
])

const deletionTarget = ref<PnlExpenseEntry | null>(null)
const deleteDialogOpen = ref<boolean>(false)
const isDeleting = ref<boolean>(false)
const expenseDialogOpen = ref<boolean>(false)
const editingExpense = ref<PnlExpenseEntry | null>(null)
const categoryDialogOpen = ref<boolean>(false)

const { execute: deleteExpense } = useApiCall({
  fallbackMessage: 'Не удалось удалить расход',
})

function setPagination(nextPage: number, nextPageSize: number): void {
  const safePage: number = Number.isInteger(nextPage) && nextPage >= 1 ? nextPage : 1
  const safeSize: number = DATA_GRID_PAGE_SIZES.includes(nextPageSize)
    ? nextPageSize
    : DEFAULT_PAGE_SIZE
  const query: Record<string, string> = {}

  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value.length > 0 && key !== 'page' && key !== 'size') {
      query[key] = value
    }
  }

  if (safePage > 1) {
    query.page = String(safePage)
  }

  if (safeSize !== DEFAULT_PAGE_SIZE) {
    query.size = String(safeSize)
  }

  void router.replace({ query })
}

function handlePaginationChange(next: DataGridPaginationState): void {
  setPagination(next.pageIndex + 1, next.pageSize)
}

watch(expenses.data, (response: PnlExpenseListResponse | null): void => {
  if (response && response.totalCount > 0 && response.items.length === 0 && page.value > 1) {
    const lastPage: number = Math.max(1, Math.ceil(response.totalCount / pageSize.value))
    if (lastPage < page.value) {
      setPagination(lastPage, pageSize.value)
    }
  }
})

function isManualExpense(entry: PnlExpenseEntry): boolean {
  return entry.source === 'Manual'
}

function openCreate(): void {
  editingExpense.value = null
  expenseDialogOpen.value = true
}

function openEdit(entry: PnlExpenseEntry): void {
  if (!isManualExpense(entry)) {
    return
  }
  editingExpense.value = entry
  expenseDialogOpen.value = true
}

function openDelete(entry: PnlExpenseEntry): void {
  if (!isManualExpense(entry)) {
    return
  }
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
      <div class="flex max-w-2xl flex-col gap-1">
        <h1 class="text-xl font-bold">
          Расходы
        </h1>
        <p class="text-sm text-muted-foreground">
          Периодические расходы, не привязанные к заказам и SKU
        </p>
      </div>

      <Button
        v-if="canWrite"
        size="sm"
        @click="openCreate"
      >
        <Plus class="size-3.5" />
        Добавить расход
      </Button>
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

    <div
      v-if="expenses.isInitialLoading.value"
      class="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2"
      aria-hidden="true"
    >
      <div
        v-for="cell in 2"
        :key="cell"
        class="flex flex-col gap-2 bg-card px-4 py-3"
      >
        <Skeleton class="h-3 w-24" />
        <Skeleton class="h-6 w-36" />
        <Skeleton class="h-3 w-28" />
      </div>
    </div>

    <StatsStrip
      v-else-if="!expensesError"
      :items="summaryItems"
      :columns="2"
      class="max-sm:!grid-cols-1"
    />

    <ExpenseEntriesCard
      :entries="expenseItems"
      :total-count="totalCount"
      :pagination="paginationModel"
      :channel-names="channelNames"
      :loading="expenses.isInitialLoading.value"
      :is-refetching="expenses.isRefetching.value"
      :error="expensesError"
      :can-write="canWrite"
      @edit="openEdit"
      @delete="openDelete"
      @create="openCreate"
      @retry="expenses.load()"
      @update:pagination="handlePaginationChange"
    />

    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <ExpenseCategoriesPanel
        :categories="categoryItems"
        :loading="categories.isInitialLoading.value"
        :error="categoriesError"
        :can-write="canWrite"
        @add="categoryDialogOpen = true"
        @retry="categories.load()"
      />

      <DashboardWidget
        title="Правила учёта"
        title-class="text-base"
      >
        <ul class="flex list-disc flex-col gap-2.5 pl-4 text-sm text-muted-foreground marker:text-muted-foreground/60">
          <li>
            В выбранный период попадает доля расхода, пропорциональная дням пересечения периодов.
          </li>
          <li>
            Расходы не распределяются по SKU и не входят в маржинальную прибыль по товарам.
          </li>
          <li>
            Системные расходы обновляются из финансовых отчётов по API и не редактируются вручную.
          </li>
        </ul>
      </DashboardWidget>
    </div>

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
