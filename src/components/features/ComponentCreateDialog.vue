<script setup lang="ts">
import { ref, watch } from 'vue'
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
import { componentsApi, Unit } from '@/services/api'
import type { CreateComponentRequest } from '@/services/api'
import type { ComponentCategory } from '@/types/bom'
import { useApiCall } from '@/composables/useApiCall'
import { useTenantToday } from '@/composables/useTenantToday'
import {
  CATEGORY_OPTIONS,
  COMPONENT_SELECT_CLASS,
  UNIT_OPTIONS,
} from './componentFormOptions'

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: []
}>()

const { todayIso } = useTenantToday()
const today = (): string => todayIso()

const form = ref({
  name: '',
  description: '',
  unit: Unit.Piece,
  quantity: 1,
  category: 'Material' as ComponentCategory,
  pricePerUnit: '' as number | string,
  supplierId: '' as string,
  validFrom: today(),
})

const formSupplierName = ref<string>('')
const isSaving = ref<boolean>(false)

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const { execute: createComponent } = useApiCall({
  fallbackMessage: 'Не удалось создать компонент',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      return
    }

    form.value = {
      name: '',
      description: '',
      unit: Unit.Piece,
      quantity: 1,
      category: 'Material',
      pricePerUnit: '',
      supplierId: '',
      validFrom: today(),
    }
    formSupplierName.value = ''
  },
)

const handleSubmit = async (): Promise<void> => {
  if (!form.value.name.trim()) {
    toast.error('Введите название')
    return
  }

  if (form.value.pricePerUnit === '') {
    toast.error('Укажите цену')
    return
  }

  if (Number(form.value.pricePerUnit) < 0) {
    toast.error('Цена не может быть отрицательной')
    return
  }

  if (!Number(form.value.quantity) || Number(form.value.quantity) <= 0) {
    toast.error('Укажите количество больше нуля')
    return
  }

  if (!form.value.validFrom) {
    toast.error('Укажите дату начала действия цены')
    return
  }

  isSaving.value = true

  try {
    const payload: CreateComponentRequest = {
      name: form.value.name.trim(),
      description: form.value.description.trim() || undefined,
      unit: form.value.unit,
      category: form.value.category,
      pricePerUnit: Number(form.value.pricePerUnit),
      quantity: Number(form.value.quantity),
      supplierId: form.value.supplierId || undefined,
      validFrom: form.value.validFrom,
    }
    await createComponent(() => componentsApi.create(payload))
    toast.success('Компонент добавлен')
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
              Добавить компонент
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              Укажите название и параметры компонента и его первую цену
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
            <Label for="create-name">Название *</Label>
            <Input
              id="create-name"
              v-model="form.name"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label for="create-description">Описание</Label>
            <Input
              id="create-description"
              v-model="form.description"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label for="create-unit">Единица измерения *</Label>
              <select
                id="create-unit"
                v-model.number="form.unit"
                :class="COMPONENT_SELECT_CLASS"
              >
                <option
                  v-for="opt in UNIT_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </div>

            <div :class="fieldClass">
              <Label for="create-quantity">Количество *</Label>
              <Input
                id="create-quantity"
                v-model.number="form.quantity"
                type="number"
                step="0.000001"
                min="0"
                placeholder="1"
                :class="inputClass"
              />
            </div>
          </div>

          <!-- Количество и цена вводятся вместе: цена относится ко всему количеству, а не к единице -->
          <p class="-mt-2 text-xs text-muted-foreground">
            Например, 150 шт за 100 ₽ — укажите количество 150 и цену за количество 100.
            В составе товара количество указывается в той же единице.
          </p>

          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label for="create-price">Цена за количество *</Label>
              <Input
                id="create-price"
                v-model.number="form.pricePerUnit"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-category">Категория *</Label>
              <select
                id="create-category"
                v-model="form.category"
                :class="COMPONENT_SELECT_CLASS"
              >
                <option
                  v-for="opt in CATEGORY_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label for="create-supplier">Поставщик</Label>
              <SupplierCombobox
                v-model="form.supplierId"
                :selected-name="formSupplierName"
                class="mt-1"
                @select="formSupplierName = $event.name"
              />
            </div>

            <div :class="fieldClass">
              <Label for="create-valid-from">Цена действует с *</Label>
              <Input
                id="create-valid-from"
                v-model="form.validFrom"
                type="date"
                :class="inputClass"
              />
            </div>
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
            Создать
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
