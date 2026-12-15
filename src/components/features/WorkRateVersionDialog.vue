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
import { toast } from 'vue-sonner'
import { workRatesApi } from '@/services/api'
import type { CreateWorkRateVersionRequest, WorkRateItem } from '@/services/api'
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

const form = ref({ dailyWage: 0, validFrom: today() })
const isSaving = ref<boolean>(false)

const isDateInPast = computed<boolean>(() => {
  if (!form.value.validFrom) {
    return false
  }

  return form.value.validFrom < today()
})

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const { execute: addWorkRateVersion } = useApiCall({
  fallbackMessage: 'Не удалось добавить новую ставку',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      return
    }

    form.value = {
      dailyWage: props.rate?.activeVersion?.dailyWage ?? 0,
      validFrom: today(),
    }
  },
)

const handleSubmit = async (): Promise<void> => {
  if (!props.rate) {
    return
  }

  if (Number(form.value.dailyWage) <= 0) {
    toast.error('Укажите ставку больше нуля')
    return
  }

  if (!form.value.validFrom) {
    toast.error('Укажите дату начала действия')
    return
  }

  isSaving.value = true

  try {
    const payload: CreateWorkRateVersionRequest = {
      dailyWage: Number(form.value.dailyWage),
      validFrom: form.value.validFrom,
    }
    await addWorkRateVersion(() => workRatesApi.createVersion(props.rate!.id, payload))
    toast.success('Новая ставка добавлена')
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
            Новая ставка
          </DialogTitle>
          <DialogClose as-child>
            <button class="p-1 hover:bg-muted rounded-md transition-colors">
              <X class="size-4" />
            </button>
          </DialogClose>
        </div>

        <DialogDescription class="text-sm text-muted-foreground mb-4">
          Ставка «{{ rate?.name }}»: новая дневная ставка будет действовать с указанной даты,
          прежняя версия закроется.
        </DialogDescription>

        <div class="flex flex-col gap-4">
          <div :class="fieldClass">
            <Label for="version-wage">Дневная ставка (руб.)</Label>
            <Input
              id="version-wage"
              v-model.number="form.dailyWage"
              type="number"
              step="0.01"
              min="0"
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label for="version-validFrom">Действует с</Label>
            <Input
              id="version-validFrom"
              v-model="form.validFrom"
              type="date"
              :class="inputClass"
            />
            <p
              v-if="isDateInPast"
              class="text-xs text-warning mt-1"
            >
              Дата в прошлом изменит стоимость работ в прошлых расчётах
            </p>
          </div>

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
              {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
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
