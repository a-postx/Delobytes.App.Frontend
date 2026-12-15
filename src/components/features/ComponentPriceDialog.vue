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
import SupplierCombobox from '@/components/products/SupplierCombobox.vue'
import { toast } from 'vue-sonner'
import { componentsApi } from '@/services/api'
import type { ComponentItem, CreateComponentPriceRequest } from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'
import { useTenantToday } from '@/composables/useTenantToday'

const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    component?: ComponentItem | null
  }>(),
  {
    component: null,
  },
)

const emit = defineEmits<{
  saved: []
}>()

const { todayIso } = useTenantToday()
const today = (): string => todayIso()

const priceForm = ref({
  pricePerUnit: '' as number | string,
  quantity: 1,
  supplierId: '' as string,
  validFrom: today(),
})
const priceSupplierName = ref<string>('')
const isSaving = ref<boolean>(false)

const isDateInPast = computed<boolean>(() => {
  if (!priceForm.value.validFrom) {
    return false
  }

  return priceForm.value.validFrom < today()
})

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const { execute: addComponentPrice } = useApiCall({
  fallbackMessage: 'Не удалось добавить цену компонента',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen || !props.component) {
      return
    }

    priceForm.value = {
      pricePerUnit: props.component.activePrice?.pricePerUnit ?? '',
      quantity: props.component.activePrice?.quantity ?? 1,
      supplierId: props.component.activePrice?.supplierId ?? '',
      validFrom: today(),
    }
    priceSupplierName.value = props.component.activePrice?.supplierName ?? ''
  },
)

const handleSubmit = async (): Promise<void> => {
  if (!props.component) {
    return
  }

  if (priceForm.value.pricePerUnit === '') {
    toast.error('Укажите цену')
    return
  }

  if (Number(priceForm.value.pricePerUnit) < 0) {
    toast.error('Цена не может быть отрицательной')
    return
  }

  if (!Number(priceForm.value.quantity) || Number(priceForm.value.quantity) <= 0) {
    toast.error('Укажите количество больше нуля')
    return
  }

  if (!priceForm.value.validFrom) {
    toast.error('Укажите дату начала действия')
    return
  }

  isSaving.value = true

  try {
    const payload: CreateComponentPriceRequest = {
      pricePerUnit: Number(priceForm.value.pricePerUnit),
      quantity: Number(priceForm.value.quantity),
      supplierId: priceForm.value.supplierId || undefined,
      validFrom: priceForm.value.validFrom,
    }
    await addComponentPrice(() => componentsApi.createPrice(props.component!.id, payload))
    toast.success('Новая цена добавлена')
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
        <div class="flex items-start justify-between mb-4">
          <div>
            <DialogTitle class="text-lg font-semibold">
              Новая цена
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              Компонент «{{ component?.name }}»: текущая активная цена будет закрыта, вместо неё будет создана новая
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
          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label for="price-value">Цена за количество *</Label>
              <Input
                id="price-value"
                v-model.number="priceForm.pricePerUnit"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="price-quantity">Количество *</Label>
              <Input
                id="price-quantity"
                v-model.number="priceForm.quantity"
                type="number"
                step="0.000001"
                min="0"
                placeholder="1"
                :class="inputClass"
              />
            </div>
          </div>

          <div :class="fieldClass">
            <Label for="price-supplier">Поставщик</Label>
            <SupplierCombobox
              v-model="priceForm.supplierId"
              :selected-name="priceSupplierName"
              class="mt-1"
              @select="priceSupplierName = $event.name"
            />
          </div>

          <div :class="fieldClass">
            <Label for="price-valid-from">Действует с *</Label>
            <Input
              id="price-valid-from"
              v-model="priceForm.validFrom"
              type="date"
              :class="inputClass"
            />
            <p
              v-if="isDateInPast"
              class="text-xs text-warning mt-1"
            >
              Дата в прошлом изменит стоимость компонента в прошлых расчётах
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
            :disabled="isSaving"
            class="gap-2"
            @click="handleSubmit"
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
