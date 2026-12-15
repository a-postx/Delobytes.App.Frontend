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
import { toast } from 'vue-sonner'
import { productWorkRatesApi, workRatesApi } from '@/services/api'
import type {
  GetWorkRatesResponse,
  ProductWorkRateItem,
  UpdateProductWorkRateRequest,
  WorkRateItem,
} from '@/services/api'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { useApiCall } from '@/composables/useApiCall'
import { useAsyncResource } from '@/composables/useAsyncResource'
import { ErrorCodes } from '@/types/errors'
import type { ApiError } from '@/types/errors'
import { validateEditForm } from '@/utils/productWorkRates'

const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  items: ProductWorkRateItem[]
  target: ProductWorkRateItem | null
}>()

const emit = defineEmits<{
  saved: []
  reload: []
}>()

const { formatMoney } = useTenantMoney()

const editForm = ref({ workRateId: '', assemblyRatePerDay: 0, validFrom: '' })
const isSaving = ref<boolean>(false)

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

const ensureActiveRates = (): void => {
  if (workRatesResource.data.value !== null || workRatesResource.fetching.value) {
    return
  }
  void workRatesResource.load()
}

const rateLabel = (rate: WorkRateItem): string =>
  `${rate.name} · ${formatMoney(rate.activeVersion?.dailyWage ?? 0)}/день`

const rateById = (id: string): WorkRateItem | undefined =>
  activeRates.value.find(rate => rate.id === id)

const editRateLabel = computed<string>(() => {
  const id = editForm.value.workRateId
  if (id === '') {
    return ''
  }
  const rate = rateById(id)
  if (rate) {
    return rateLabel(rate)
  }
  const target = props.target
  if (target && target.workRateId === id) {
    const name = target.workRateName ?? `${id.slice(0, 8)}...`
    return `${name} · ${formatMoney(target.workRateDailyWage ?? 0)}/день`
  }
  return ''
})

const ratePlaceholder = computed<string>(() => {
  if (isRatesLoading.value) {
    return 'Загрузка…'
  }
  if (workRatesResource.error.value) {
    return 'Не удалось загрузить'
  }
  return 'Нет активных ставок'
})

const conflictMessage = 'Запись была изменена другим пользователем. Закройте диалог и попробуйте снова.'

const { execute: updateRate } = useApiCall({
  fallbackMessage: 'Не удалось сохранить изменения',
  errorHandlers: {
    [ErrorCodes.Catalog.ProductWorkRateValidFromConflict]: (error: ApiError) => {
      toast.error(error.message || 'Версия с такой датой начала уже существует')
    },
    [ErrorCodes.Catalog.ProductWorkRateValidFromNotLatest]: (error: ApiError) => {
      toast.error(error.message || 'Дата начала действия должна быть позже даты предыдущей версии')
    },
    [ErrorCodes.Catalog.ProductWorkRateNotFound]: () => {
      toast.error('Запись больше не активна и не может быть отредактирована')
      open.value = false
      emit('reload')
    },
    [ErrorCodes.Common.Conflict]: () => {
      toast.error(conflictMessage)
      open.value = false
      emit('reload')
    },
  },
})

watch(
  [open, () => props.target],
  ([isOpen]: [boolean, ProductWorkRateItem | null]): void => {
    if (!isOpen || !props.target) {
      return
    }

    ensureActiveRates()
    editForm.value = {
      workRateId: props.target.workRateId,
      assemblyRatePerDay: props.target.assemblyRatePerDay,
      validFrom: props.target.validFrom,
    }
  },
  { immediate: true },
)

const handleUpdate = async (): Promise<void> => {
  if (!props.target) {
    return
  }
  const validationError = validateEditForm(
    props.items,
    props.target.id,
    props.target.productId,
    editForm.value,
  )
  if (validationError) {
    toast.error(validationError)
    return
  }
  isSaving.value = true
  try {
    const payload: UpdateProductWorkRateRequest = {
      workRateId: editForm.value.workRateId,
      assemblyRatePerDay: Number(editForm.value.assemblyRatePerDay),
      validFrom: editForm.value.validFrom,
    }
    await updateRate(() => productWorkRatesApi.update(props.target!.id, payload))
    toast.success('Норма выработки обновлена')
    open.value = false
    emit('saved')
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto overflow-x-hidden'
const selectContentClass = 'z-[110] pointer-events-auto'
const fieldClass = 'flex min-w-0 flex-col gap-1'
const inputClass = 'mt-1'
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay />
      <DialogContent :class="dialogContentClass">
        <div class="flex items-start justify-between mb-4">
          <div>
            <DialogTitle class="text-lg font-semibold">
              Изменить норму
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              Исправление ставки, нормы или даты в текущей версии без создания новой записи истории
            </DialogDescription>
          </div>
          <DialogClose as-child>
            <Button
              variant="ghost"
              size="icon-sm"
            >
              <X class="size-4" />
            </Button>
          </DialogClose>
        </div>

        <div class="flex flex-col gap-4">
          <div :class="fieldClass">
            <Label>Товар</Label>
            <p class="text-sm font-medium mt-1">
              {{ target ? target.productName : '' }}
            </p>
          </div>

          <div :class="fieldClass">
            <Label for="edit-work-rate">Ставка работы *</Label>
            <Select
              v-model="editForm.workRateId"
              :disabled="isRatesLoading"
            >
              <SelectTrigger
                id="edit-work-rate"
                class="mt-1"
                aria-label="Ставка работы"
              >
                <span
                  data-slot="select-value"
                  class="min-w-0 truncate text-sm"
                  :class="editRateLabel ? '' : 'text-muted-foreground'"
                >
                  {{ editRateLabel || ratePlaceholder }}
                </span>
              </SelectTrigger>
              <SelectContent :class="selectContentClass">
                <SelectItem
                  v-if="target && !rateById(target.workRateId)"
                  :value="target.workRateId"
                >
                  {{ target.workRateName ?? `${target.workRateId.slice(0, 8)}...` }}
                  · {{ formatMoney(target.workRateDailyWage ?? 0) }}/день (неактивна)
                </SelectItem>
                <SelectItem
                  v-for="r in activeRates"
                  :key="r.id"
                  :value="r.id"
                >
                  {{ r.name }} · {{ formatMoney(r.activeVersion?.dailyWage ?? 0) }}/день
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div :class="fieldClass">
            <Label for="edit-rate-per-day">Норма в день (шт.)</Label>
            <Input
              id="edit-rate-per-day"
              v-model.number="editForm.assemblyRatePerDay"
              :class="inputClass"
              type="number"
              min="1"
              step="1"
            />
          </div>

          <div :class="fieldClass">
            <Label for="edit-valid-from">Действует с</Label>
            <Input
              id="edit-valid-from"
              v-model="editForm.validFrom"
              :class="inputClass"
              type="date"
            />
          </div>
        </div>

        <div class="flex justify-end gap-2 mt-6">
          <DialogClose as-child>
            <Button variant="outline">
              Отмена
            </Button>
          </DialogClose>
          <Button
            :disabled="isSaving"
            class="gap-2"
            @click="handleUpdate"
          >
            <Spinner
              v-if="isSaving"
              class="size-4"
            />
            Сохранить
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
