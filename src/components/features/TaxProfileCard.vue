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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialogRoot,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { usePermissions } from '@/composables/usePermissions'
import { useTenantToday } from '@/composables/useTenantToday'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import ErrorState from '@/components/feedback/ErrorState.vue'
import {
  TAX_REGIME_OPTIONS,
  TaxRegime,
  tenantTaxProfilesApi,
} from '@/services/api/endpoints/tenantTaxProfiles'
import type {
  CreateTenantTaxProfileRequest,
  CreateTenantTaxProfileResponse,
  GetTenantTaxProfilesResponse,
  TenantTaxProfileItem,
} from '@/services/api/endpoints/tenantTaxProfiles'
import { VatType } from '@/types'
import { toast } from 'vue-sonner'

const { canEditTenantSettings } = usePermissions()

const VAT_TYPE_OPTIONS: { value: VatType; label: string }[] = [
  { value: VatType.None, label: 'Без НДС' },
  { value: VatType.Five, label: '5%' },
  { value: VatType.Seven, label: '7%' },
  { value: VatType.TwentyTwo, label: '22%' },
]

const items: Ref<TenantTaxProfileItem[]> = ref([])
const activeId: Ref<string | null> = ref(null)
const nextValidFrom: Ref<string | null> = ref(null)
const deletableId: Ref<string | null> = ref(null)
const isLoading: Ref<boolean> = ref(true)
const isSaving: Ref<boolean> = ref(false)
const isDeleting: Ref<boolean> = ref(false)

const historyOpen: Ref<boolean> = ref(false)
const createDialogOpen: Ref<boolean> = ref(false)
const deleteDialogOpen: Ref<boolean> = ref(false)

const deleteTarget: Ref<TenantTaxProfileItem | null> = ref(null)

const { todayIso: getTenantTodayIso } = useTenantToday()

function today(): string {
  return getTenantTodayIso()
}

const form = ref<{
  regime: TaxRegime
  ratePercent: string | number
  vat: VatType
  validFrom: string
}>({
  regime: TaxRegime.UsnIncome,
  ratePercent: '',
  vat: VatType.None,
  validFrom: today(),
})

const vatLabel = (vat: VatType): string =>
  VAT_TYPE_OPTIONS.find((option) => option.value === vat)?.label ?? '—'

const vatMeta = (vat: VatType): string =>
  vat === VatType.None ? 'Без НДС' : `НДС ${vatLabel(vat)}`

const regimeLabel = (regime: TaxRegime): string =>
  TAX_REGIME_OPTIONS.find((option) => option.value === regime)?.label ?? '—'

const parseIsoDate = (value: string): Date | null => {
  const [year, month, day] = value.split('-')

  if (!year || !month || !day) {
    return null
  }

  const date = new Date(Number(year), Number(month) - 1, Number(day))

  return Number.isNaN(date.getTime()) ? null : date
}

const formatValidFrom = (value: string): string => {
  const date: Date | null = parseIsoDate(value)

  return date ? date.toLocaleDateString('ru-RU') : value
}

/**
 * День перед датой из ISO-строки: версия действует до начала следующей,
 * поэтому конец периода в истории — это день перед её `validFrom`.
 */
const dayBefore = (value: string): string => {
  const date: Date | null = parseIsoDate(value)

  if (!date) {
    return value
  }

  date.setDate(date.getDate() - 1)

  const year: number = date.getFullYear()
  const month: string = String(date.getMonth() + 1).padStart(2, '0')
  const day: string = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const {
  executeSafe: fetchProfiles,
  error: fetchError,
} = useApiCall<GetTenantTaxProfilesResponse>({
  fallbackMessage: 'Не удалось загрузить налоговые настройки',
})

const { execute: createProfile } = useApiCall<CreateTenantTaxProfileResponse>({
  fallbackMessage: 'Не удалось добавить ставку',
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
  form.value = {
    regime: TaxRegime.UsnIncome,
    ratePercent: '',
    vat: VatType.None,
    validFrom: nextValidFrom.value || today(),
  }
  createDialogOpen.value = true
}

const openDelete = (item: TenantTaxProfileItem): void => {
  if (item.id !== deletableId.value) {
    return
  }

  historyOpen.value = false
  deleteTarget.value = item
  deleteDialogOpen.value = true
}

/**
 * Ставка вводится в процентах: 6 — это 6 %, а не доля 0,06.
 *
 * Поле объявлено как type="number", поэтому v-model отдаёт уже число, а не строку:
 * строковые методы к нему неприменимы. Обрабатываем оба варианта.
 */
const parseRate = (value: string | number): number | null => {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      return null
    }

    return value
  }

  const normalized: string = value.trim()

  if (normalized === '') {
    return null
  }

  const parsed: number = Number.parseFloat(normalized.replace(',', '.'))

  if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
    return null
  }

  return parsed
}

const handleCreate = async (): Promise<void> => {
  if (!canEditTenantSettings.value) {
    return
  }

  if (!form.value.validFrom) {
    toast.error('Укажите дату начала действия')
    return
  }

  const rate: number | null = parseRate(form.value.ratePercent)

  if (rate === null) {
    toast.error('Ставка вводится в процентах и должна быть от 0 до 100')
    return
  }

  const payload: CreateTenantTaxProfileRequest = {
    regime: form.value.regime,
    ratePercent: rate,
    vat: form.value.vat,
    validFrom: form.value.validFrom,
  }

  isSaving.value = true

  try {
    const result: CreateTenantTaxProfileResponse | null = await createProfile(
      () => tenantTaxProfilesApi.create(payload),
    )

    // Дата не позже последней версии: решение принимает бэкенд, здесь только текст для человека.
    if (result?.conflict) {
      toast.error('Дата начала должна быть позже последней существующей версии')
      return
    }

    toast.success('Ставка добавлена')
    createDialogOpen.value = false
    await loadItems()
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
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

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

/**
 * Список Select рендерится в портал, то есть вне узла диалога. У него z-50, а оверлей
 * и контент диалога — z-[99] и z-[100], поэтому список уходит под них. Вдобавок
 * модальный диалог задаёт body { pointer-events: none } и возвращает их только
 * контенту диалога — на портал это не распространяется, и пункты не кликаются.
 * Поднимаем список выше диалога и явно включаем ему pointer-events.
 */
const selectContentClass = 'z-[110] pointer-events-auto'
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

    <!-- Создание версии -->
    <DialogRoot v-model:open="createDialogOpen">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-[99] bg-black/50" />
        <DialogContent :class="dialogContentClass">
          <DialogTitle class="text-lg font-semibold">
            Новые ставки налогов
          </DialogTitle>
          <DialogDescription class="mt-1 text-sm text-muted-foreground">
            Введите налоговый режим и применяемые ставки.
          </DialogDescription>

          <div class="mt-4 flex flex-col gap-3">
            <div :class="fieldClass">
              <Label>Режим</Label>
              <Select v-model="form.regime">
                <SelectTrigger class="mt-1 w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent :class="selectContentClass">
                  <SelectItem
                    v-for="option in TAX_REGIME_OPTIONS"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div :class="fieldClass">
              <Label>Ставка, %</Label>
              <Input
                v-model="form.ratePercent"
                :class="inputClass"
                type="number"
                inputmode="decimal"
                min="0"
                max="100"
                step="1"
                placeholder=""
              />
            </div>

            <div :class="fieldClass">
              <Label>НДС</Label>
              <Select v-model="form.vat">
                <SelectTrigger class="mt-1 w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent :class="selectContentClass">
                  <SelectItem
                    v-for="option in VAT_TYPE_OPTIONS"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div :class="fieldClass">
              <Label>Дата начала действия</Label>
              <Input
                v-model="form.validFrom"
                :class="inputClass"
                type="date"
                :min="nextValidFrom ?? ''"
              />
              <p
                v-if="nextValidFrom"
                class="text-xs text-muted-foreground"
              >
                Доступны даты начиная с {{ formatValidFrom(nextValidFrom ?? '') }}: более ранняя дата изменила бы уже закрытые периоды.
              </p>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <DialogClose as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </DialogClose>
            <Button
              :disabled="isSaving"
              @click="handleCreate"
            >
              <Spinner
                v-if="isSaving"
                size="sm"
                class="mr-2"
              />
              Сохранить
            </Button>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Удаление последней версии -->
    <AlertDialogRoot v-model:open="deleteDialogOpen">
      <AlertDialogPortal>
        <AlertDialogOverlay class="fixed inset-0 z-[99] bg-black/50" />
        <AlertDialogContent class="bg-popover text-popover-foreground fixed top-[50%] left-[50%] w-[90vw] max-w-[420px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 z-[100]">
          <AlertDialogTitle class="text-lg font-semibold">
            Удалить ставку?
          </AlertDialogTitle>
          <AlertDialogDescription class="mt-2 text-sm text-muted-foreground">
            Ставка {{ deleteTarget?.ratePercent }} % — {{ vatLabel(deleteTarget?.vat ?? VatType.None) }} будет удалена без возможности восстановления.
          </AlertDialogDescription>
          <div class="flex justify-end gap-2 mt-6">
            <AlertDialogCancel as-child>
              <Button variant="outline">
                Отмена
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction as-child>
              <Button
                variant="destructive"
                :disabled="isDeleting"
                @click="handleDelete"
              >
                Удалить
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </Card>
</template>
