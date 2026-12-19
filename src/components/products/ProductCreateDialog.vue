<script setup lang="ts">
import { ref, watch } from 'vue'
import { Plus, X, X as XIcon } from 'lucide-vue-next'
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
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { toast } from 'vue-sonner'
import { catalogProductsApi } from '@/services/api'
import { removeBarcodeRow, stripBarcodeRowKey, toBarcodeRow } from '@/utils/barcodeRows'
import type { BarcodeRow } from '@/utils/barcodeRows'
import type { CreateProductRequest, PackingUnit } from '@/types/products'

type PackingUnitForm = {
  [K in keyof Required<PackingUnit>]: string
}

interface FormData {
  sku: string
  name: string
  description: string
  barcodes: BarcodeRow[]
  packingUnit: PackingUnitForm
}

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  created: []
}>()

const emptyForm = (): FormData => ({
  sku: '',
  name: '',
  description: '',
  barcodes: [],
  packingUnit: {
    lengthCm: '',
    widthCm: '',
    heightCm: '',
    weightKg: '',
  },
})

const BARCODE_SYMBOLOGY_EAN13 = 'EAN13'

const form = ref<FormData>(emptyForm())
const newBarcode = ref({ value: '', type: BARCODE_SYMBOLOGY_EAN13, isDefault: false })
const isSaving = ref<boolean>(false)

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[560px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      return
    }

    form.value = emptyForm()
    newBarcode.value = { value: '', type: BARCODE_SYMBOLOGY_EAN13, isDefault: false }
  },
)

const addBarcode = (): void => {
  if (!newBarcode.value.value.trim()) {
    toast.error('Введите значение баркода')
    return
  }

  form.value.barcodes.push(toBarcodeRow({ ...newBarcode.value }))
  newBarcode.value = { value: '', type: BARCODE_SYMBOLOGY_EAN13, isDefault: false }
}

const removeBarcode = (key: string): void => {
  form.value.barcodes = removeBarcodeRow(form.value.barcodes, key)
}

const handleCreate = async (): Promise<void> => {
  if (!form.value.sku.trim()) {
    toast.error('Введите SKU')
    return
  }

  if (!form.value.name.trim()) {
    toast.error('Введите название')
    return
  }

  isSaving.value = true

  try {
    const payload: CreateProductRequest = {
      sku: form.value.sku.trim(),
      name: form.value.name.trim(),
      description: form.value.description.trim() || undefined,
    }

    if (form.value.barcodes.length > 0) {
      payload.barcodes = form.value.barcodes.map(row => {
        const barcode = stripBarcodeRowKey(row)
        return {
          value: barcode.value.trim(),
          type: barcode.type?.trim() || undefined,
          isDefault: barcode.isDefault,
        }
      })
    }

    if (form.value.packingUnit.lengthCm && form.value.packingUnit.widthCm && form.value.packingUnit.heightCm) {
      payload.packingUnit = {
        lengthCm: parseFloat(form.value.packingUnit.lengthCm),
        widthCm: parseFloat(form.value.packingUnit.widthCm),
        heightCm: parseFloat(form.value.packingUnit.heightCm),
        weightKg: form.value.packingUnit.weightKg ? parseFloat(form.value.packingUnit.weightKg) : undefined,
      }
    }

    await catalogProductsApi.create(payload)
    toast.success('Товар добавлен')
    open.value = false
    emit('created')
  } catch {
    toast.error('Не удалось создать товар')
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
              Добавить товар
            </DialogTitle>
            <DialogDescription class="text-sm text-muted-foreground mt-1">
              Создайте новый товар в каталоге
            </DialogDescription>
          </div>
          <DialogClose as-child>
            <Button
              variant="ghost"
              size="sm"
              class="size-8 p-0"
            >
              <X class="size-4" />
            </Button>
          </DialogClose>
        </div>

        <div class="flex flex-col gap-4">
          <div :class="fieldClass">
            <Label for="create-sku">SKU *</Label>
            <Input
              id="create-sku"
              v-model="form.sku"
              placeholder="PROD-001"
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label for="create-name">Название *</Label>
            <Input
              id="create-name"
              v-model="form.name"
              placeholder="Название товара"
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label for="create-description">Описание</Label>
            <Textarea
              id="create-description"
              v-model="form.description"
              placeholder="Краткое описание"
              :rows="3"
              :class="inputClass"
            />
          </div>

          <div :class="fieldClass">
            <Label>Баркоды товара</Label>
            <div class="flex flex-col gap-2 mt-1">
              <div
                v-if="form.barcodes.length > 0"
                class="flex flex-col gap-2 mb-2"
              >
                <div
                  v-for="barcode in form.barcodes"
                  :key="barcode.key"
                  class="flex items-center gap-2 p-2 bg-muted rounded-md"
                >
                  <Badge
                    variant="secondary"
                    class="flex-shrink-0"
                  >
                    {{ barcode.value }}
                  </Badge>
                  <span
                    v-if="barcode.type && barcode.type !== BARCODE_SYMBOLOGY_EAN13"
                    class="text-xs text-muted-foreground"
                  >{{ barcode.type }}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    class="size-6 ml-auto"
                    @click="removeBarcode(barcode.key)"
                  >
                    <XIcon class="size-3" />
                  </Button>
                </div>
              </div>
              <div class="flex gap-2">
                <Input
                  v-model="newBarcode.value"
                  placeholder="Значение баркода"
                  class="flex-1"
                  aria-label="Значение баркода"
                />
                <select
                  v-model="newBarcode.type"
                  class="w-32 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  aria-label="Символика баркода"
                >
                  <option :value="BARCODE_SYMBOLOGY_EAN13">
                    {{ BARCODE_SYMBOLOGY_EAN13 }}
                  </option>
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  @click="addBarcode"
                >
                  <Plus class="size-4" />
                </Button>
              </div>
            </div>
          </div>

          <div :class="fieldClass">
            <Label>Габариты упаковки (см, кг)</Label>
            <div class="flex gap-2 mt-1">
              <Input
                v-model="form.packingUnit.lengthCm"
                placeholder="Длина"
                type="number"
                step="0.01"
              />
              <Input
                v-model="form.packingUnit.widthCm"
                placeholder="Ширина"
                type="number"
                step="0.01"
              />
            </div>
            <div class="flex gap-2 mt-1">
              <Input
                v-model="form.packingUnit.heightCm"
                placeholder="Высота"
                type="number"
                step="0.01"
              />
              <Input
                v-model="form.packingUnit.weightKg"
                placeholder="Вес"
                type="number"
                step="0.01"
              />
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-3 mt-6">
          <DialogClose as-child>
            <Button variant="outline">
              Отмена
            </Button>
          </DialogClose>
          <Button
            :disabled="isSaving"
            @click="handleCreate"
          >
            <Spinner
              v-if="isSaving"
              class="mr-2"
            />
            {{ isSaving ? 'Сохранение...' : 'Создать' }}
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
