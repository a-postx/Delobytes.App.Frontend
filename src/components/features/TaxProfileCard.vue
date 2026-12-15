<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { History, Pencil, Percent, Plus, Trash2 } from 'lucide-vue-next'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import TaxProfileFormDialog from '@/components/features/TaxProfileFormDialog.vue'
import ConfirmActionDialog from '@/components/draft/ConfirmActionDialog.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useTenantToday } from '@/composables/useTenantToday'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { tenantTaxProfilesApi } from '@/services/api'
import type {
  GetTenantTaxProfilesResponse,
  TenantTaxProfileItem,
} from '@/services/api'
import { VatType } from '@/types'
import { toast } from 'vue-sonner'
import {
  dayBefore,
  formatValidFrom,
  regimeLabel,
  vatMeta,
} from '@/components/features/taxProfileFormat'

const { canEditTenantSettings } = usePermissions()

const items: Ref<TenantTaxProfileItem[]> = ref([])
const activeId: Ref<string | null> = ref(null)
const nextValidFrom: Ref<string | null> = ref(null)
const deletableId: Ref<string | null> = ref(null)
const isLoading: Ref<boolean> = ref(true)
const isDeleting: Ref<boolean> = ref(false)

const historyOpen: Ref<boolean> = ref(false)
const createDialogOpen: Ref<boolean> = ref(false)
const deleteDialogOpen: Ref<boolean> = ref(false)

const deleteTarget: Ref<TenantTaxProfileItem | null> = ref(null)

const { todayIso: getTenantTodayIso } = useTenantToday()

function today(): string {
  return getTenantTodayIso()
}

const {
  executeSafe: fetchProfiles,
  error: fetchError,
} = useApiCall<GetTenantTaxProfilesResponse>({
  fallbackMessage: 'Не удалось загрузить налоговые настройки',
})

const { execute: removeProfile } = useApiCall({
  fallbackMessage: 'Не удалось удалить ставку',
})

const loadItems = async (): Promise<void> => {
  const result = await fetchProfiles(() => tenantTaxProfilesApi.getAll())

  if (result) {
    items.value = result.items
    activeId.value = result.activeId
    nextValidFrom.value = result.nextValidFrom
    deletableId.value = result.deletableId
  }
}

/**
 * Текст ошибки загрузки для встроенного блока.
 *
 * `execute` пробрасывает исключение, и reject из `onMounted` уходит в `errorCaptured`:
 * AppErrorBoundary подменял всю страницу настроек полноэкранной заглушкой из-за одной
 * недоступной карточки. `executeSafe` резолвится в null, а состояние берём из `error`.
 */
const loadFailure: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() =>
  fetchError.value
    ? describeFailure(fetchError.value, 'Не удалось загрузить налоговые настройки')
    : null,
)

onMounted(async () => {
  try {
    await loadItems()
  } finally {
    isLoading.value = false
  }
})

/** Позиция действующей версии: список приходит от новой к старой. */
const activeIndex: ComputedRef<number> = computed<number>(() =>
  activeId.value ? items.value.findIndex((item) => item.id === activeId.value) : -1,
)

const activeProfile: ComputedRef<TenantTaxProfileItem | null> = computed<TenantTaxProfileItem | null>(() =>
  activeIndex.value >= 0 ? items.value[activeIndex.value] ?? null : null,
)

/**
 * Ближайшая будущая версия: следующая по списку перед действующей.
 * Если сегодня не действует ни одна версия, первой начнёт действовать самая ранняя.
 */
const nextProfile: ComputedRef<TenantTaxProfileItem | null> = computed<TenantTaxProfileItem | null>(() => {
  if (items.value.length === 0) {
    return null
  }

  if (activeIndex.value < 0) {
    return items.value[items.value.length - 1] ?? null
  }

  return activeIndex.value > 0 ? items.value[activeIndex.value - 1] ?? null : null
})

const hasProfiles: ComputedRef<boolean> = computed<boolean>(
  () => !isLoading.value && !loadFailure.value && items.value.length > 0,
)

const headlineRate: ComputedRef<string> = computed<string>(() => {
  const profile: TenantTaxProfileItem | null = activeProfile.value ?? nextProfile.value

  return profile ? String(profile.ratePercent) : '—'
})

const headlineMeta: ComputedRef<string> = computed<string>(() => {
  const profile: TenantTaxProfileItem | null = activeProfile.value ?? nextProfile.value

  return profile ? `${regimeLabel(profile.regime)} · ${vatMeta(profile.vat)}` : ''
})

const startValue: ComputedRef<string> = computed<string>(() => {
  const profile: TenantTaxProfileItem | null = activeProfile.value ?? nextProfile.value

  return profile ? formatValidFrom(profile.validFrom) : ''
})

const nextRate: ComputedRef<string> = computed<string>(() =>
  nextProfile.value ? `${nextProfile.value.ratePercent} %` : '',
)

const nextStart: ComputedRef<string> = computed<string>(() =>
  nextProfile.value ? formatValidFrom(nextProfile.value.validFrom) : '',
)

const isFuture = (item: TenantTaxProfileItem): boolean => item.validFrom > today()

const periodLabel = (item: TenantTaxProfileItem, index: number): string => {
  const start: string = formatValidFrom(item.validFrom)

  if (item.id === activeId.value) {
    return `с ${start} — по н.в.`
  }

  if (isFuture(item)) {
    return `с ${start}`
  }

  const newer: TenantTaxProfileItem | undefined = items.value[index - 1]

  return newer ? `${start} — ${formatValidFrom(dayBefore(newer.validFrom))}` : `с ${start}`
}

const openCreate = (): void => {
  createDialogOpen.value = true
}

const handleDialogSaved = async (): Promise<void> => {
  await loadItems()
}

const openDelete = (item: TenantTaxProfileItem): void => {
  if (item.id !== deletableId.value) {
    return
  }

  historyOpen.value = false
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

const handleDelete = async (): Promise<void> => {
  if (!deleteTarget.value || !canEditTenantSettings.value) {
    return
  }

  isDeleting.value = true

  try {
    await removeProfile(() => tenantTaxProfilesApi.remove(deleteTarget.value!.id))
    toast.success('Ставка удалена')
    deleteDialogOpen.value = false
    await loadItems()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isDeleting.value = false
  }
}

</script>

<template>
  <Card>
    <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
      <div class="min-w-0 space-y-1.5">
        <CardTitle class="text-lg">
          Налоговые настройки
        </CardTitle>
        <CardDescription>
          Ставка УСН, по которой считаются налог и маржа на дату продажи.
        </CardDescription>
      </div>

      <div
        v-if="hasProfiles"
        class="flex w-full flex-wrap items-center gap-2 sm:w-auto"
      >
        <Popover v-model:open="historyOpen">
          <PopoverTrigger as-child>
            <Button
              variant="ghost"
              class="gap-2 px-2.5 text-muted-foreground"
            >
              <History class="size-4" />
              История
              <span class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">
                {{ items.length }}
              </span>
            </Button>
          </PopoverTrigger>

          <PopoverContent
            class="w-[344px] p-0"
            align="end"
            :side-offset="8"
          >
            <div class="p-3.5">
              <p class="text-[13px] font-semibold">
                История ставок
              </p>
              <p class="mt-0.5 text-xs text-muted-foreground">
                Каждая версия действует с указанной даты до начала следующей.
              </p>

              <ul class="mt-2.5 max-h-[264px] overflow-y-auto scrollbar-thin">
                <li
                  v-for="(item, index) in items"
                  :key="item.id"
                  class="flex flex-col gap-0.5 rounded-md px-2.5 py-2 transition-colors"
                  :class="item.id === activeId ? 'bg-accent' : 'hover:bg-muted/60'"
                >
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-semibold tabular-nums">{{ item.ratePercent }} %</span>
                    <Badge
                      v-if="item.id === activeId"
                      variant="success"
                    >
                      Действует
                    </Badge>
                    <Badge
                      v-else-if="isFuture(item)"
                      variant="warning"
                    >
                      Запланирована
                    </Badge>
                    <Button
                      v-if="canEditTenantSettings && item.id === deletableId"
                      variant="ghost"
                      size="icon-sm"
                      class="ml-auto text-muted-foreground hover:text-destructive"
                      :aria-label="`Удалить запланированную ставку с ${formatValidFrom(item.validFrom)}`"
                      :title="`Удалить запланированную ставку с ${formatValidFrom(item.validFrom)}`"
                      @click="openDelete(item)"
                    >
                      <Trash2 class="size-4" />
                    </Button>
                  </div>
                  <p class="text-xs text-muted-foreground tabular-nums">
                    {{ periodLabel(item, index) }} · {{ vatMeta(item.vat) }}
                  </p>
                </li>
              </ul>
            </div>
          </PopoverContent>
        </Popover>

        <Button
          v-if="canEditTenantSettings"
          class="flex-1 gap-2 sm:flex-none"
          @click="openCreate"
        >
          <Pencil class="size-4" />
          Изменить ставку
        </Button>
      </div>
    </CardHeader>

    <CardContent class="pt-0">
      <div
        v-if="isLoading"
        class="flex justify-center py-6"
      >
        <Spinner size="md" />
      </div>

      <!-- Ошибка загрузки: важнее пустого списка, иначе недоступный бэкенд читается как «ставок нет» -->
      <ErrorState
        v-else-if="loadFailure"
        variant="compact"
        :title="loadFailure.title"
        :description="loadFailure.description"
        retry-label="Повторить"
        @retry="loadItems"
      />

      <div
        v-else-if="items.length === 0"
        class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center"
      >
        <span class="mb-1 inline-flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Percent class="size-[18px]" />
        </span>
        <p class="text-sm font-semibold">
          Ставки не заданы
        </p>
        <p class="max-w-[34ch] text-xs text-muted-foreground">
          Без налогового профиля налог в расчётах маржи и отчётах не учитывается.
        </p>
        <Button
          v-if="canEditTenantSettings"
          class="mt-2 gap-2"
          @click="openCreate"
        >
          <Plus class="size-4" />
          Задать ставку
        </Button>
      </div>

      <template v-else>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1px_minmax(0,1fr)] sm:items-center sm:gap-6">
          <div>
            <p
              class="text-[34px] leading-none font-semibold tracking-tight tabular-nums"
              :class="{ 'text-muted-foreground': !activeProfile }"
            >
              {{ headlineRate }}<span class="ml-0.5 text-lg font-medium text-muted-foreground">%</span>
            </p>
            <p class="mt-1.5 text-xs text-muted-foreground">
              {{ headlineMeta }}
            </p>
          </div>

          <div
            class="hidden w-px self-stretch bg-border sm:block"
            aria-hidden="true"
          />

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
            <div class="flex min-w-0 flex-col gap-0.5">
              <div class="flex min-h-5 flex-wrap items-center gap-2">
                <span class="text-xs text-muted-foreground">{{ activeProfile ? 'Действует с' : 'Начнёт действовать с' }}</span>
                <Badge
                  v-if="!activeProfile"
                  variant="warning"
                >
                  Запланирована
                </Badge>
              </div>
              <span class="text-sm font-medium tabular-nums">{{ startValue }}</span>
            </div>

            <div
              v-if="activeProfile && nextProfile"
              class="flex min-w-0 flex-col gap-0.5"
            >
              <div class="flex min-h-5 flex-wrap items-center gap-2">
                <span class="text-xs text-muted-foreground">Следующая версия</span>
                <Badge variant="warning">
                  Запланирована
                </Badge>
              </div>
              <span class="text-sm font-medium tabular-nums">
                <span class="font-semibold">{{ nextRate }}</span> с {{ nextStart }}
              </span>
            </div>
          </div>
        </div>

        <p
          v-if="!activeProfile"
          class="mt-3 text-xs text-muted-foreground"
        >
          До этой даты налог не рассчитывается: действующей ставки нет.
        </p>
      </template>

      <p
        v-if="!isLoading && !loadFailure && !canEditTenantSettings"
        class="mt-3 text-xs text-muted-foreground"
      >
        Только администраторы могут изменять налоговые настройки.
      </p>
    </CardContent>

    <TaxProfileFormDialog
      v-model:open="createDialogOpen"
      :next-valid-from="nextValidFrom"
      @saved="handleDialogSaved"
    />

    <ConfirmActionDialog
      v-model:open="deleteDialogOpen"
      title="Удалить ставку?"
      confirm-label="Удалить"
      :loading="isDeleting"
      variant="destructive"
      @confirm="handleDelete"
    >
      Ставка {{ deleteTarget?.ratePercent }} % — {{ vatMeta(deleteTarget?.vat ?? VatType.None) }}
      будет удалена без возможности восстановления.
    </ConfirmActionDialog>
  </Card>
</template>


