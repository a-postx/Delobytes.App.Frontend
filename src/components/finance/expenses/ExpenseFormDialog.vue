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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { toast } from 'vue-sonner'
import { financeExpensesApi } from '@/services/api'
import type { ChannelItem } from '@/services/api'
import type { PnlExpenseCategory, PnlExpenseEntry } from '@/types/financeExpenses'
import { useApiCall } from '@/composables/useApiCall'

const NO_CHANNEL = '__none__'
const selectContentClass = 'z-[110] pointer-events-auto'

interface ExpenseFormData {
  categoryId: string
  amount: string
  periodFrom: string
  periodTo: string
  channelId: string
  description: string
}

const open = defineModel<boolean>('open', { required: true })

const props = withDefaults(
  defineProps<{
    expense?: PnlExpenseEntry | null
    categories: PnlExpenseCategory[]
    channels: ChannelItem[]
    defaultFrom: string
    defaultTo: string
  }>(),
  {
    expense: null,
  },
)

const emit = defineEmits<{
  saved: []
}>()

const isEdit: ComputedRef<boolean> = computed<boolean>(() => props.expense !== null)
const title: ComputedRef<string> = computed<string>(() =>
  isEdit.value ? 'Редактировать расход' : 'Добавить расход',
)
const description: ComputedRef<string> = computed<string>(() =>
  isEdit.value ? 'Измените данные периодического расхода' : 'Укажите категорию, сумму и период расхода',
)

const emptyForm = (): ExpenseFormData => ({
  categoryId: props.categories[0]?.id ?? '',
  amount: '',
  periodFrom: props.defaultFrom,
  periodTo: props.defaultTo,
  channelId: NO_CHANNEL,
  description: '',
})

const form = ref<ExpenseFormData>(emptyForm())
const isSaving = ref<boolean>(false)

const { execute: createExpense } = useApiCall({
  fallbackMessage: 'Не удалось создать расход',
})
const { execute: updateExpense } = useApiCall({
  fallbackMessage: 'Не удалось обновить расход',
})

const channelOptions: ComputedRef<ChannelItem[]> = computed<ChannelItem[]>(() =>
  [...props.channels].sort((left: ChannelItem, right: ChannelItem) =>
    left.name.localeCompare(right.name, 'ru')),
)

function fillForm(): void {
  const expense: PnlExpenseEntry | null = props.expense

  if (!expense) {
    form.value = emptyForm()
    return
  }

  form.value = {
    categoryId: expense.categoryId,
    amount: String(expense.amount),
    periodFrom: expense.periodFrom,
    periodTo: expense.periodTo,
    channelId: expense.channelId ?? NO_CHANNEL,
    description: expense.description ?? '',
  }
}

watch(open, (isOpen: boolean): void => {
  if (isOpen) {
    fillForm()
  }
})

watch(
  () => props.categories,
  (categories: PnlExpenseCategory[]): void => {
    if (open.value && !form.value.categoryId && categories.length > 0) {
      form.value.categoryId = categories[0].id
    }
  },
)

function parseAmount(value: string): number {
  const normalized: string = value.trim().replace(',', '.')
  return Number(normalized)
}

async function handleSubmit(): Promise<void> {
  if (!form.value.categoryId) {
    toast.error('Выберите категорию расхода')
    return
  }

  const amount: number = parseAmount(form.value.amount)

  if (!Number.isFinite(amount) || amount <= 0) {
    toast.error('Сумма должна быть больше нуля')
    return
  }

  if (!form.value.periodFrom || !form.value.periodTo) {
    toast.error('Укажите период расхода')
    return
  }

  if (form.value.periodFrom > form.value.periodTo) {
    toast.error('Начало периода не может быть позже конца')
    return
  }

  isSaving.value = true

  try {
    const payload = {
      categoryId: form.value.categoryId,
      channelId: form.value.channelId === NO_CHANNEL ? null : form.value.channelId,
      amount,
      periodFrom: form.value.periodFrom,
      periodTo: form.value.periodTo,
      documentDate: form.value.periodFrom,
      description: form.value.description.trim() || null,
    }

    if (props.expense) {
      await updateExpense(() => financeExpensesApi.updateExpense(props.expense!.id, payload))
      toast.success('Расход обновлён')
    } else {
      await createExpense(() => financeExpensesApi.createExpense(payload))
      toast.success('Расход добавлен')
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
      <DialogContent class="fixed top-[50%] left-[50%] z-[100] max-h-[90vh] w-[90vw] max-w-[560px] translate-x-[-50%] translate-y-[-50%] overflow-y-auto rounded-lg border bg-popover p-6 text-popover-foreground shadow-lg focus:outline-none">
        <div class="mb-4 flex items-start justify-between">
          <div>
            <DialogTitle class="text-lg font-semibold">
              {{ title }}
            </DialogTitle>
            <DialogDescription class="mt-1 text-sm text-muted-foreground">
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
          <div class="flex flex-col gap-1">
            <Label>Категория *</Label>
            <Select v-model="form.categoryId">
              <SelectTrigger class="mt-1">
                <SelectValue placeholder="Выберите категорию" />
              </SelectTrigger>
              <SelectContent :class="selectContentClass">
                <SelectItem
                  v-for="category in props.categories"
                  :key="category.id"
                  :value="category.id"
                >
                  {{ category.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <Label for="expense-amount">Сумма, ₽ *</Label>
              <Input
                id="expense-amount"
                v-model="form.amount"
                type="number"
                min="0"
                step="0.01"
                placeholder="0,00"
                class="mt-1"
              />
            </div>

            <div class="flex flex-col gap-1">
              <Label>Канал</Label>
              <Select v-model="form.channelId">
                <SelectTrigger class="mt-1">
                  <SelectValue placeholder="Без привязки к каналу" />
                </SelectTrigger>
                <SelectContent :class="selectContentClass">
                  <SelectItem :value="NO_CHANNEL">
                    Без привязки к каналу
                  </SelectItem>
                  <SelectItem
                    v-for="channel in channelOptions"
                    :key="channel.id"
                    :value="channel.id"
                  >
                    {{ channel.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <Label for="expense-period-from">Период с *</Label>
              <Input
                id="expense-period-from"
                v-model="form.periodFrom"
                type="date"
                class="mt-1"
              />
            </div>
            <div class="flex flex-col gap-1">
              <Label for="expense-period-to">Период по *</Label>
              <Input
                id="expense-period-to"
                v-model="form.periodTo"
                type="date"
                class="mt-1"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <Label for="expense-description">Комментарий</Label>
            <Textarea
              id="expense-description"
              v-model="form.description"
              :rows="3"
              maxlength="500"
              placeholder="Например, хранение на WB за ноябрь"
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
              {{ isEdit ? 'Сохранить' : 'Добавить' }}
            </Button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
