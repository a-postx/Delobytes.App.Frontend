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
import { toast } from 'vue-sonner'
import { financeExpensesApi } from '@/services/api'
import { useApiCall } from '@/composables/useApiCall'

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  saved: []
}>()

const name = ref<string>('')
const isSaving = ref<boolean>(false)

const { execute: createCategory } = useApiCall({
  fallbackMessage: 'Не удалось создать категорию',
})

watch(open, (isOpen: boolean): void => {
  if (isOpen) {
    name.value = ''
  }
})

async function handleSubmit(): Promise<void> {
  const trimmed: string = name.value.trim()

  if (!trimmed) {
    toast.error('Укажите название категории')
    return
  }

  isSaving.value = true

  try {
    await createCategory(() => financeExpensesApi.createCategory({ name: trimmed }))
    toast.success('Категория добавлена')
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
      <DialogContent class="fixed top-[50%] left-[50%] z-[100] max-h-[90vh] w-[90vw] max-w-[480px] translate-x-[-50%] translate-y-[-50%] overflow-y-auto rounded-lg border bg-popover p-6 text-popover-foreground shadow-lg focus:outline-none">
        <div class="mb-4 flex items-start justify-between">
          <div>
            <DialogTitle class="text-lg font-semibold">
              Новая категория расходов
            </DialogTitle>
            <DialogDescription class="mt-1 text-sm text-muted-foreground">
              Категория появится в списке для ручного ввода расходов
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
          <div class="flex flex-col gap-1">
            <Label for="category-name">Название *</Label>
            <Input
              id="category-name"
              v-model="name"
              maxlength="200"
              placeholder="Например, обработка возвратов"
              class="mt-1"
            />
          </div>

          <div class="mt-2 flex justify-end gap-3">
            <Button
              variant="outline"
              :disabled="isSaving"
              @click="open = false"
            >
              Отмена
            </Button>
            <Button
              :disabled="isSaving"
              @click="handleSubmit"
            >
              <Spinner v-if="isSaving" />
              Добавить
            </Button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
