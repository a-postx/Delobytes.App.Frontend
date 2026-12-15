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
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { toast } from 'vue-sonner'
import { workRatesApi } from '@/services/api'
import type {
  CreateWorkRateRequest,
  UpdateWorkRateRequest,
  WorkRateItem,
} from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'
import { useTenantToday } from '@/composables/useTenantToday'

const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    rate?: WorkRateItem | null
  }>(),
  {
    rate: null,
  },
)

const emit = defineEmits<{
  saved: []
}>()

const { todayIso } = useTenantToday()
const today = (): string => todayIso()

const isEdit: ComputedRef<boolean> = computed<boolean>(() => props.rate !== null)
const idPrefix: ComputedRef<string> = computed<string>(() => (isEdit.value ? 'edit' : 'create'))

const form = ref({ name: '', dailyWage: 0, validFrom: today() })
const isSaving = ref<boolean>(false)

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const { execute: createWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось создать ставку работ',
})

const { execute: updateWorkRate } = useApiCall({
  fallbackMessage: 'Не удалось обновить ставку работ',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      return
    }

    form.value = props.rate
      ? { name: props.rate.name, dailyWage: 0, validFrom: today() }
      : { name: '', dailyWage: 0, validFrom: today() }
  },
)

const handleSubmit = async (): Promise<void> => {
  if (!form.value.name.trim()) {
    toast.error('Введите название')
    return
  }

  if (!isEdit.value && !form.value.validFrom) {
    toast.error('Укажите дату начала действия')
    return
  }

  isSaving.value = true

  try {
    if (props.rate) {
      const payload: UpdateWorkRateRequest = {
        name: form.value.name.trim(),
        isActive: props.rate.isActive,
      }
      await updateWorkRate(() => workRatesApi.update(props.rate!.id, payload))
      toast.success('Ставка работ обновлена')
    } else {
      const payload: CreateWorkRateRequest = {
        name: form.value.name.trim(),
        dailyWage: Number(form.value.dailyWage),
        validFrom: form.value.validFrom,
      }
      await createWorkRate(() => workRatesApi.create(payload))
      toast.success('Ставка работ добавлена')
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
        <div class="flex items-center justify-between mb-4">
          <DialogTitle class="text-lg font-semibold">
            {{ isEdit ? 'Редактировать ставку работ' : 'Добавить ставку работ' }}
          </DialogTitle>
          <DialogClose as-child>
            <button class="p-1 hover:bg-muted rounded-md transition-colors">
              <X class="size-4" />
            </button>
          </DialogClose>
        </div>

        <DialogDescription class="text-sm text-muted-foreground mb-4">
          {{ isEdit
            ? 'Укажите новое название.'
            : 'Создайте ставку оплаты труда, которая действует с определённой даты.' }}
        </DialogDescription>

        <div class="flex flex-col gap-4">
          <div :class="fieldClass">
            <Label :for="`${idPrefix}-name`">Название</Label>
            <Input
              :id="`${idPrefix}-name`"
              v-model="form.name"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <template v-if="!isEdit">
            <div :class="fieldClass">
              <Label :for="`${idPrefix}-wage`">Дневная ставка (руб.)</Label>
              <Input
                :id="`${idPrefix}-wage`"
                v-model.number="form.dailyWage"
                type="number"
                step="0.01"
                min="0"
                :class="inputClass"
              />
            </div>

            <div :class="fieldClass">
              <Label :for="`${idPrefix}-validFrom`">Действует с</Label>
              <Input
                :id="`${idPrefix}-validFrom`"
                v-model="form.validFrom"
                type="date"
                :class="inputClass"
              />
            </div>
          </template>

          <div class="flex gap-2 mt-2">
            <Button
              :disabled="isSaving"
              class="flex-1"
              @click="handleSubmit"
            >
              <Spinner
                v-if="isSaving"
                class="size-4 mr-2"
              />
              {{ isSaving
                ? (isEdit ? 'Сохранение...' : 'Создание...')
                : (isEdit ? 'Сохранить' : 'Создать') }}
            </Button>
            <DialogClose as-child>
              <Button
                variant="outline"
                :disabled="isSaving"
              >
                Отмена
              </Button>
            </DialogClose>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
