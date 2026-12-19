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
