import type { ProductPhoto } from '@/types/products'

export const MAX_PRODUCT_PHOTOS = 30
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const PHOTO_ACCEPT_ATTRIBUTE = ACCEPTED_PHOTO_TYPES.join(',')

export interface PhotoFilesValidation {
  valid: File[]
  errors: string[]
}

const isAcceptedType = (file: File): boolean =>
  (ACCEPTED_PHOTO_TYPES as readonly string[]).includes(file.type)

/**
 * Быстрая клиентская проверка перед отправкой. Окончательное решение остаётся за бэкендом:
 * он декодирует файл и проверяет формат, размеры и лимит количества фотографий.
 */
export const validatePhotoFiles = (
  files: File[],
  existingCount: number,
): PhotoFilesValidation => {
  const valid: File[] = []
  const errors: string[] = []
  let remaining = Math.max(0, MAX_PRODUCT_PHOTOS - existingCount)

  for (const file of files) {
    if (!isAcceptedType(file)) {
      errors.push(`Файл «${file.name}»: поддерживаются только JPEG, PNG и WebP.`)
      continue
    }

    if (file.size > MAX_PHOTO_BYTES) {
      errors.push(`Файл «${file.name}»: размер не должен превышать 10 МБ.`)
      continue
    }

    if (remaining <= 0) {
      errors.push(`У товара может быть не более ${MAX_PRODUCT_PHOTOS} фотографий.`)
      continue
    }

    remaining -= 1
    valid.push(file)
  }

  return { valid, errors }
}

/**
 * Переставляет логические фото локально, до ответа сервера: порядок задаётся списком groupId,
 * а оба варианта одного фото получают одинаковый displayOrder и остаются рядом.
 */
export const applyPhotoGroupOrder = (
  photos: ProductPhoto[],
  groupIds: string[],
): ProductPhoto[] => {
  const order = new Map<string, number>(groupIds.map((groupId, index) => [groupId, index + 1]))

  return photos
    .map(photo => {
      const displayOrder = order.get(photo.groupId)
      return displayOrder === undefined ? photo : { ...photo, displayOrder }
    })
    .sort((left, right) =>
      left.displayOrder - right.displayOrder || left.sizeVariant.localeCompare(right.sizeVariant)
    )
}
