<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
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
import { extractErrorMessage } from '@/services/api/errors'
import { removeBarcodeRow, stripBarcodeRowKey, toBarcodeRow } from '@/utils/barcodeRows'
import {
  MAX_PRODUCT_PHOTOS,
  PHOTO_ACCEPT_ATTRIBUTE,
  validatePhotoFiles,
} from '@/utils/productPhotos'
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

interface PendingPhoto {
  key: string
  file: File
  previewUrl: string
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

const createPhotoKey = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `photo-${globalThis.crypto.randomUUID()}`
  }
  return `photo-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const BARCODE_SYMBOLOGY_EAN13 = 'EAN13'

const form = ref<FormData>(emptyForm())
const newBarcode = ref({ value: '', type: BARCODE_SYMBOLOGY_EAN13, isDefault: false })
const isSaving = ref<boolean>(false)
const pendingPhotos = ref<PendingPhoto[]>([])
const photoInputEl = ref<HTMLInputElement | null>(null)
const createdProductId = ref<string | null>(null)
const uploadNotice = ref<string>('')

const dialogContentClass = 'bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[90vh] w-[90vw] max-w-[900px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100] overflow-y-auto'
const fieldClass = 'flex flex-col gap-1'
const inputClass = 'mt-1'

const revokePendingPhotos = (): void => {
  for (const photo of pendingPhotos.value) {
    URL.revokeObjectURL(photo.previewUrl)
  }
  pendingPhotos.value = []
}

watch(
  open,
  (isOpen: boolean): void => {
    if (!isOpen) {
      revokePendingPhotos()
      createdProductId.value = null
      uploadNotice.value = ''
      return
    }

    revokePendingPhotos()
    form.value = emptyForm()
    newBarcode.value = { value: '', type: BARCODE_SYMBOLOGY_EAN13, isDefault: false }
    createdProductId.value = null
    uploadNotice.value = ''
  },
)

onBeforeUnmount(revokePendingPhotos)

const openPhotoPicker = (): void => {
  if (isSaving.value || pendingPhotos.value.length >= MAX_PRODUCT_PHOTOS) {
    return
  }

  photoInputEl.value?.click()
}

const handlePhotoFiles = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''

  if (files.length === 0) {
    return
  }

  const { valid, errors } = validatePhotoFiles(files, pendingPhotos.value.length)

  if (errors.length > 0) {
    toast.error(errors[0])
  }

  for (const file of valid) {
    pendingPhotos.value.push({
      key: createPhotoKey(),
      file,
      previewUrl: URL.createObjectURL(file),
    })
  }
}

const removePendingPhoto = (key: string): void => {
  const photo = pendingPhotos.value.find(item => item.key === key)

  if (photo) {
    URL.revokeObjectURL(photo.previewUrl)
  }

  pendingPhotos.value = pendingPhotos.value.filter(item => item.key !== key)
}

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

const uploadPendingPhotos = async (): Promise<boolean> => {
  if (!createdProductId.value) {
    return false
  }

  const uploadedKeys: string[] = []
  let firstError: string | null = null

  for (const photo of [...pendingPhotos.value]) {
    try {
      await catalogProductsApi.uploadPhoto(createdProductId.value, photo.file)
      uploadedKeys.push(photo.key)
    } catch (error: unknown) {
      firstError = extractErrorMessage(error, 'Не удалось загрузить фотографию')
    }
  }

  for (const key of uploadedKeys) {
    removePendingPhoto(key)
  }

  if (firstError) {
    uploadNotice.value = 'Товар создан, но часть фотографий не загружена. Повторите загрузку.'
    toast.error(firstError)
    return false
  }

  uploadNotice.value = ''
  return pendingPhotos.value.length === 0
}

const handleCreate = async (): Promise<void> => {
  if (isSaving.value) {
    return
  }

  if (createdProductId.value) {
    isSaving.value = true

    try {
      const uploadedAll = await uploadPendingPhotos()

      if (uploadedAll) {
        toast.success('Товар добавлен')
        open.value = false
      }
    } finally {
      isSaving.value = false
    }

    return
  }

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

    const created = await catalogProductsApi.create(payload)
    createdProductId.value = created.id
    emit('created')

    if (pendingPhotos.value.length > 0) {
      const uploadedAll = await uploadPendingPhotos()

      if (!uploadedAll) {
        return
      }
    }

    toast.success('Товар добавлен')
    open.value = false
  } catch (error: unknown) {
    toast.error(extractErrorMessage(error, 'Не удалось создать товар'))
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

        <div class="grid gap-6 sm:grid-cols-[240px_1fr]">
          <div class="flex flex-col gap-2">
            <Label>Фотографии товара</Label>
            <div
              v-if="pendingPhotos.length > 0"
              class="photo-preview-grid"
            >
              <div
                v-for="photo in pendingPhotos"
                :key="photo.key"
                class="photo-preview"
              >
                <img
                  :src="photo.previewUrl"
                  :alt="photo.file.name"
                  class="photo-preview-img"
                >
                <button
                  type="button"
                  class="photo-preview-remove"
                  aria-label="Удалить фото"
                  :disabled="isSaving"
                  @click="removePendingPhoto(photo.key)"
                >
                  <XIcon class="size-3" />
                </button>
              </div>
            </div>
            <div
              v-else
              class="photo-preview-empty"
            >
              Нет фотографий
            </div>
            <input
              ref="photoInputEl"
              type="file"
              :accept="PHOTO_ACCEPT_ATTRIBUTE"
              multiple
              class="hidden"
              aria-label="Выбрать фотографии"
              @change="handlePhotoFiles"
            >
            <Button
              variant="outline"
              size="sm"
              class="gap-2"
              :disabled="isSaving || pendingPhotos.length >= MAX_PRODUCT_PHOTOS"
              @click="openPhotoPicker"
            >
              <Plus class="size-4" />
              Добавить фото
            </Button>
            <p class="text-xs text-muted-foreground">
              JPEG, PNG или WebP до 10 МБ. Не более 30 фотографий.
            </p>
            <p
              v-if="uploadNotice"
              class="text-xs text-destructive"
            >
              {{ uploadNotice }}
            </p>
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
            {{ isSaving ? 'Сохранение...' : (createdProductId ? 'Повторить загрузку' : 'Создать') }}
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.photo-preview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.photo-preview {
  position: relative;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border-radius: calc(var(--radius) * 0.75);
  border: 1px solid hsl(var(--border));
  background: hsl(var(--muted));
}

.photo-preview-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.photo-preview-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 1px solid hsl(var(--border));
  background: hsl(var(--background) / 0.9);
  color: hsl(var(--foreground));
  cursor: pointer;
  padding: 0;
}

.photo-preview-remove:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.photo-preview-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  padding: 16px;
  border: 1px dashed hsl(var(--border));
  border-radius: var(--radius);
  background: hsl(var(--muted) / 0.4);
  color: hsl(var(--muted-foreground));
  font-size: 13px;
}
</style>
