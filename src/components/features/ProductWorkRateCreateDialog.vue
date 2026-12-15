<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import ProductCombobox from '@/components/products/ProductCombobox.vue'
import { toast } from 'vue-sonner'
import { productWorkRatesApi, workRatesApi } from '@/services/api'
import type {
  CreateProductWorkRateRequest,
  GetWorkRatesResponse,
  ProductWorkRateItem,
  WorkRateItem,
} from '@/services/api'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useTenantToday } from '@/composables/useTenantToday'
import { useApiCall } from '@/composables/useApiCall'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { ErrorCodes } from '@/types/errors'
import type { ApiError } from '@/types/errors'
import { isDateTaken, nextFreeDate, validateCreateForm } from '@/utils/productWorkRates'
import type {
  ProductWorkRateCreatePreset,
  ProductWorkRateRateFallback,
} from '@/utils/productWorkRates'

const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  items: ProductWorkRateItem[]
  preset: ProductWorkRateCreatePreset | null
}>()

const emit = defineEmits<{
  saved: []
  conflict: []
}>()

const { formatMoney } = useTenantMoney()
const { todayIso } = useTenantToday()
const today = (): string => todayIso()

const form = ref({ productId: '', workRateId: '', assemblyRatePerDay: 0, validFrom: today() })
const isSaving = ref<boolean>(false)
const formRateFallback = ref<ProductWorkRateRateFallback | null>(null)

/**
 * Подписи строк приходят с сервера (`workRateName`/`workRateDailyWage`), поэтому справочник
 * ставок не грузится заранее: список нужен только диалогам, и запрашивается по факту их
 * открытия — один раз за жизнь страницы. 50 — стандартная страница справочника.
 */
const ACTIVE_WORK_RATES_PAGE_SIZE = 50

const workRatesResource = useAsyncResource<GetWorkRatesResponse>({
  fetcher: (signal) => workRatesApi.getAll({
    isActive: true,
    page: 1,
    pageSize: ACTIVE_WORK_RATES_PAGE_SIZE,
    sortBy: 'name',
    sortDir: 'asc',
  }, signal),
  fallbackMessage: 'Не удалось загрузить ставки работ',
  immediate: false,
})

const activeRates = computed<WorkRateItem[]>(() => workRatesResource.data.value?.items ?? [])
const isRatesLoading = computed<boolean>(
  () => workRatesResource.fetching.value && workRatesResource.data.value === null,
)
const ratesError = computed<ApiError | null>(() => workRatesResource.error.value)

const ensureActiveRates = (): void => {
  if (workRatesResource.data.value !== null || workRatesResource.fetching.value) {
    return
  }
  void workRatesResource.load()
}

const reloadActiveRates = (): void => {
  void workRatesResource.load()
}

const rateLabel = (rate: WorkRateItem): string =>
  `${rate.name} · ${formatMoney(rate.activeVersion?.dailyWage ?? 0)}/день`

const rateById = (id: string): WorkRateItem | undefined =>
  activeRates.value.find(rate => rate.id === id)

/**
 * Текст триггера Select. Пока список не пришёл, значение может быть известно из строки —
 * тогда показываем его, а не «Загрузка…»: это и есть частый сценарий «из строки».
 */
const selectedRateLabel = computed<string>(() => {
  const id = form.value.workRateId
  if (id === '') {
    return ''
  }
  const rate = rateById(id)
  if (rate) {
    return rateLabel(rate)
  }
  if (formRateFallback.value && formRateFallback.value.id === id) {
    return `${formRateFallback.value.name} · ${formatMoney(formRateFallback.value.dailyWage)}/день`
  }
  return ''
})

/** Пока список грузится, триггер не открывается: пустой поповер выглядел бы как «ставок нет». */
const ratesUnavailable = computed<boolean>(
  () => isRatesLoading.value || activeRates.value.length === 0,
)

const ratePlaceholder = computed<string>(() => {
  if (isRatesLoading.value) {
    return 'Загрузка…'
  }
  if (ratesError.value) {
    return 'Не удалось загрузить'
  }
  return 'Нет активных ставок'
})

const isProductLocked = computed<boolean>(
  () => (props.preset?.lockedProductName ?? '') !== '',
)

const lockedProductName = computed<string>(() => props.preset?.lockedProductName ?? '')

const isNewRateDateInPast = computed<boolean>(() => {
  if (!form.value.validFrom) {
    return false
  }
  return form.value.validFrom < today()
})

const conflictMessage = 'Запись была изменена другим пользователем. Закройте диалог и попробуйте снова.'

const { execute: createRate } = useApiCall({
  fallbackMessage: 'Не удалось создать запись нормы выработки',
  errorHandlers: {
    [ErrorCodes.Catalog.ProductWorkRateValidFromConflict]: (error: ApiError) => {
      toast.error(error.message || 'Версия с такой датой начала уже существует')
    },
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      open.value = false
      emit('conflict')
    },
  },
})

watch(
  [open, () => props.preset],
  ([isOpen]: [boolean, ProductWorkRateCreatePreset | null]): void => {
    if (!isOpen) {
      return
    }

    ensureActiveRates()
    const preset: ProductWorkRateCreatePreset | null = props.preset
    const productId: string = preset?.productId ?? ''
    formRateFallback.value = preset?.rateFallback ?? null
    form.value = {
      productId,
      workRateId: preset?.workRateId || (activeRates.value[0]?.id ?? ''),
      assemblyRatePerDay: preset?.assemblyRatePerDay ?? 0,
      validFrom: nextFreeDate(props.items, productId || undefined, today()),
    }
  },
  { immediate: true },
)

/**
 * Первая активная ставка подставляется, когда справочник пришёл уже после открытия диалога —
 * но только если пользователь ещё ничего не выбрал.
 */
watch(activeRates, (rates: WorkRateItem[]) => {
  if (open.value && form.value.workRateId === '' && rates.length > 0) {
    form.value.workRateId = rates[0].id
  }
})

const handleCreate = async (): Promise<void> => {
  const validationError = validateCreateForm(form.value)
  if (validationError) {
    toast.error(validationError)
    return
  }
  // Занятая дата отклоняется сервером; здесь она отсекается до запроса, чтобы отказ не приходил
  // тостом после круга до сервера.
  if (isDateTaken(props.items, form.value.productId, form.value.validFrom)) {
    toast.error('Версия с такой датой начала уже существует')
    return
  }
  isSaving.value = true
  try {
    const payload: CreateProductWorkRateRequest = {
      productId: form.value.productId,
      workRateId: form.value.workRateId,
      assemblyRatePerDay: Number(form.value.assemblyRatePerDay),
      validFrom: form.value.validFrom,
    }
    await createRate(() => productWorkRatesApi.create(payload))
    toast.success('Норма выработки добавлена')
    open.value = false
    emit('saved')
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

/**
 * `overflow-y-auto` в одиночку переводит ось X в `auto`, поэтому любое переполнение по ширине давало
 * горизонтальную полосу. По ширине контент диалога обязан ужиматься, а не прокручиваться.
 */
const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto overflow-x-hidden'
/**
 * Поповер Select портируется в body и по умолчанию идёт с z-50, то есть оказывается под
 * панелью диалога (z-[100]) и под модальным затемнением: список открывается, но его не видно.
 * Модальный диалог к тому же глушит pointer-events у всего, что вне его панели, поэтому
 * всплывающему слою нужно вернуть их явно. Тот же приём уже используется в TaxProfileCard
 * и ProductImportsView.
 */
const selectContentClass = 'z-[110] pointer-events-auto'
const fieldClass = 'flex min-w-0 flex-col gap-1'
const inputClass = 'mt-1'
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay />
      <DialogContent :class="dialogContentClass">
        <div class="flex items-center justify-between mb-4">
          <DialogTitle class="text-lg font-semibold">
            Новая норма
          </DialogTitle>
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
        <DialogDescription class="text-sm text-muted-foreground mb-4">
          Запись добавляется как новая версия, предыдущая активная норма по этому товару становится вытесненной.
        </DialogDescription>

        <div class="flex flex-col gap-4">
          <div :class="fieldClass">
            <Label>Товар *</Label>
            <p
              v-if="isProductLocked"
              class="text-sm font-medium mt-1"
            >
              {{ lockedProductName }}
            </p>
            <ProductCombobox
              v-else
              v-model="form.productId"
            />
          </div>

          <div :class="fieldClass">
            <Label>Ставка работы *</Label>
            <Select
              v-model="form.workRateId"
              :disabled="ratesUnavailable"
            >
              <SelectTrigger
                class="mt-1"
                aria-label="Ставка работы"
              >
                <span
                  data-slot="select-value"
                  class="min-w-0 truncate text-sm"
                  :class="selectedRateLabel ? '' : 'text-muted-foreground'"
                >
                  {{ selectedRateLabel || ratePlaceholder }}
                </span>
              </SelectTrigger>
              <SelectContent :class="selectContentClass">
                <SelectItem
                  v-for="r in activeRates"
                  :key="r.id"
                  :value="r.id"
                >
                  {{ r.name }} · {{ formatMoney(r.activeVersion?.dailyWage ?? 0) }}/день
                </SelectItem>
              </SelectContent>
            </Select>
            <p
              v-if="ratesError"
              class="text-xs text-destructive"
            >
              Не удалось загрузить ставки.
              <button
                type="button"
                class="underline underline-offset-2 hover:text-foreground"
                @click="reloadActiveRates"
              >
                Повторить
              </button>
            </p>
            <p
              v-else-if="!isRatesLoading && activeRates.length === 0"
              class="text-xs text-destructive"
            >
              Сначала добавьте ставку работы в справочнике «Нормы выработки».
            </p>
          </div>

          <div :class="fieldClass">
            <Label>Норма в день (шт.)</Label>
            <Input
              v-model.number="form.assemblyRatePerDay"
              :class="inputClass"
              type="number"
              min="1"
              step="1"
              placeholder="100"
            />
          </div>

          <div :class="fieldClass">
            <Label>Действует с</Label>
            <Input
              v-model="form.validFrom"
              :class="inputClass"
              type="date"
            />
            <p
              v-if="isNewRateDateInPast"
              class="text-xs text-warning mt-1"
            >
              Дата в прошлом изменит расчёты себестоимости задним числом
            </p>
          </div>
        </div>

        <div class="flex justify-end gap-2 mt-6">
          <DialogClose as-child>
            <Button variant="outline">
              Отмена
            </Button>
          </DialogClose>
          <Button
            :disabled="isSaving || !form.workRateId || !form.productId"
            class="gap-2"
            @click="handleCreate"
          >
            <Spinner
              v-if="isSaving"
              class="size-4"
            />
            Добавить
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
