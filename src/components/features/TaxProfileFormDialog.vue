<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'vue-sonner'
import {
  TAX_REGIME_OPTIONS,
  TaxRegime,
  tenantTaxProfilesApi,
} from '@/services/api'
import type {
  CreateTenantTaxProfileRequest,
  CreateTenantTaxProfileResponse,
} from '@/services/api'
import { VatType } from '@/types'
import { usePermissions } from '@/composables/usePermissions'
import { useApiCall } from '@/composables/useApiCall'
import { useTenantToday } from '@/composables/useTenantToday'
import { formatValidFrom, VAT_TYPE_OPTIONS } from './taxProfileFormat'

const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    nextValidFrom?: string | null
  }>(),
  {
    nextValidFrom: null,
  },
)

const emit = defineEmits<{
  saved: []
}>()

const { canEditTenantSettings } = usePermissions()
const { todayIso } = useTenantToday()

const form = ref<{
  regime: TaxRegime
  ratePercent: string | number
  vat: VatType
  validFrom: string
}>({
  regime: TaxRegime.UsnIncome,
  ratePercent: '',
  vat: VatType.None,
  validFrom: todayIso(),
})

const isSaving = ref<boolean>(false)

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'
const selectContentClass = 'z-[110] pointer-events-auto'

const { execute: createProfile } = useApiCall<CreateTenantTaxProfileResponse>({
  fallbackMessage: 'Не удалось добавить ставку',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      return
    }

    form.value = {
      regime: TaxRegime.UsnIncome,
      ratePercent: '',
      vat: VatType.None,
      validFrom: props.nextValidFrom || todayIso(),
    }
  },
)

/**
 * Ставка вводится в процентах: 6 — это 6 %, а не доля 0,06.
 * Поле объявлено как type="number", поэтому v-model отдаёт уже число, а не строку.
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

const handleSubmit = async (): Promise<void> => {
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
    open.value = false
    emit('saved')
  } catch {
    // Ошибка уже обработана в useApiCall
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay />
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
            <Label>Невозвратный НДС</Label>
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
              Доступны даты начиная с {{ formatValidFrom(nextValidFrom ?? '') }}:
              более ранняя дата изменила бы уже закрытые периоды.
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
            @click="handleSubmit"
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
</template>
