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
import { componentsApi, Unit } from '@/services/api'
import type { ComponentItem, UpdateComponentRequest } from '@/services/api'
import type { ComponentCategory } from '@/types/bom'
import { useApiCall } from '@/composables/useApiCall'
import {
  CATEGORY_OPTIONS,
  COMPONENT_SELECT_CLASS,
  UNIT_OPTIONS,
} from './componentFormOptions'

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

const editForm = ref({
  name: '',
  description: '',
  unit: Unit.Piece,
  category: 'Material' as ComponentCategory,
})

/**
 * Единицу можно менять только пока у компонента нет цен: сохранённая цена описывает количество
 * в этой единице, и состав товаров задаётся в ней же. Бэкенд проверяет то же правило и отвечает 409.
 */
const isUnitLocked: ComputedRef<boolean> = computed<boolean>(() => props.component?.activePrice != null)
const isSaving = ref<boolean>(false)

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[520px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const { execute: updateComponent } = useApiCall({
  fallbackMessage: 'Не удалось обновить компонент',
})

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen || !props.component) {
      return
    }

    editForm.value = {
      name: props.component.name,
      description: props.component.description ?? '',
      unit: props.component.unit,
      category: props.component.category ?? 'Material',
    }
  },
)

const handleSubmit = async (): Promise<void> => {
  if (!props.component) {
    return
  }

  if (!editForm.value.name.trim()) {
    toast.error('Введите название')
    return
  }

  isSaving.value = true

  try {
    const payload: UpdateComponentRequest = {
      name: editForm.value.name.trim(),
      description: editForm.value.description.trim() || undefined,
      unit: editForm.value.unit,
      category: editForm.value.category,
    }
    await updateComponent(() => componentsApi.update(props.component!.id, payload))
    toast.success('Компонент обновлён')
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
              Редактировать компонент
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              Изменение категории влияет на распределение затрат в последующих расчётах себестоимости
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
            <Label for="edit-name">Название *</Label>
            <Input
              id="edit-name"
              v-model="editForm.name"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label for="edit-description">Описание</Label>
            <Input
              id="edit-description"
              v-model="editForm.description"
              placeholder=""
              :class="inputClass"
            />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div :class="fieldClass">
              <Label for="edit-unit">Единица измерения *</Label>
              <select
                id="edit-unit"
                v-model.number="editForm.unit"
                :class="COMPONENT_SELECT_CLASS"
                :disabled="isUnitLocked"
              >
                <option
                  v-for="opt in UNIT_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
              <p
                v-if="isUnitLocked"
                class="text-xs text-muted-foreground mt-1"
              >
                Единицу нельзя изменить: сохранённые цены и состав товаров заданы в ней
              </p>
            </div>

            <div :class="fieldClass">
              <Label for="edit-category">Категория *</Label>
              <select
                id="edit-category"
                v-model="editForm.category"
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
