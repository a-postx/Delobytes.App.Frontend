<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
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
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { toast } from 'vue-sonner'
import { suppliersApi } from '@/services/api'
import type {
  CreateSupplierRequest,
  SupplierItem,
  UpdateSupplierRequest,
} from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'

interface SupplierFormData {
  inn: string
  name: string
  description: string
  phone: string
  email: string
}

const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    supplier?: SupplierItem | null
  }>(),
  {
    supplier: null,
  },
)

const emit = defineEmits<{
  saved: []
}>()

const isEdit: ComputedRef<boolean> = computed<boolean>(() => props.supplier !== null)
const title: ComputedRef<string> = computed<string>(() =>
  isEdit.value ? 'Редактировать поставщика' : 'Добавить поставщика',
)
const description: ComputedRef<string> = computed<string>(() =>
  isEdit.value ? 'Измените данные поставщика' : 'Укажите ИНН и название поставщика',
)
const idPrefix: ComputedRef<string> = computed<string>(() => (isEdit.value ? 'edit' : 'create'))

const emptyForm = (): SupplierFormData => ({
  inn: '',
  name: '',
  description: '',
  phone: '',
  email: '',
})

const form = ref<SupplierFormData>(emptyForm())
const isSaving = ref<boolean>(false)

const { execute: createSupplier } = useApiCall({
  fallbackMessage: 'Не удалось создать поставщика',
})

const { execute: updateSupplier } = useApiCall({
  fallbackMessage: 'Не удалось обновить поставщика',
})

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[560px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const fillForm = (): void => {
  const supplier: SupplierItem | null = props.supplier

  if (!supplier) {
    form.value = emptyForm()
    return
  }

  form.value = {
    inn: supplier.inn,
    name: supplier.name,
    description: supplier.description ?? '',
    phone: supplier.phone ?? '',
    email: supplier.email ?? '',
  }
}

watch(
  open,
  (isOpen: boolean): void => {
    if (isOpen) {
      fillForm()
    }
  },
)

const validateInn = (inn: string): string | null => {
  if (!/^\d{10}$|^\d{12}$/.test(inn)) {
    return 'ИНН должен содержать 10 или 12 цифр'
  }

  return null
}

const handleSubmit = async (): Promise<void> => {
  const innError: string | null = validateInn(form.value.inn.trim())

  if (innError) {
    toast.error(innError)
    return
  }

  if (!form.value.name.trim()) {
    toast.error('Введите название')
    return
  }

  isSaving.value = true

  try {
    const payload: CreateSupplierRequest = {
      inn: form.value.inn.trim(),
      name: form.value.name.trim(),
      description: form.value.description.trim() || undefined,
      phone: form.value.phone.trim() || undefined,
      email: form.value.email.trim() || undefined,
    }

    if (props.supplier) {
      const updatePayload: UpdateSupplierRequest = {
        ...payload,
        isActive: props.supplier.isActive,
      }
      await updateSupplier(() => suppliersApi.update(props.supplier!.id, updatePayload))
      toast.success('Поставщик обновлён')
    } else {
      await createSupplier(() => suppliersApi.create(payload))
      toast.success('Поставщик добавлен')
    }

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
              {{ title }}
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              {{ description }}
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
            <Label :for="`${idPrefix}-inn`">ИНН *</Label>
            <Input
              :id="`${idPrefix}-inn`"
              v-model="form.inn"
              placeholder="10 или 12 цифр"
              maxlength="12"
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label :for="`${idPrefix}-name`">Название *</Label>
            <Input
              :id="`${idPrefix}-name`"
              v-model="form.name"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label :for="`${idPrefix}-description`">Описание</Label>
            <Textarea
              :id="`${idPrefix}-description`"
              v-model="form.description"
              placeholder=""
              :rows="3"
              :class="inputClass"
            />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label :for="`${idPrefix}-phone`">Телефон</Label>
              <Input
                :id="`${idPrefix}-phone`"
                v-model="form.phone"
                placeholder=""
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label :for="`${idPrefix}-email`">Email</Label>
              <Input
                :id="`${idPrefix}-email`"
                v-model="form.email"
                type="email"
                placeholder=""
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
            {{ isEdit ? 'Сохранить' : 'Создать' }}
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
