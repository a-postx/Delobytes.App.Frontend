import { describe, it, expect } from 'vitest'
import {
  MAX_PHOTO_BYTES,
  MAX_PRODUCT_PHOTOS,
  applyPhotoGroupOrder,
  validatePhotoFiles,
} from '@/utils/productPhotos'
import type { ProductPhoto } from '@/types/products'

const file = (name: string, type: string, size: number): File => {
  const result = new File(['x'], name, { type })
  Object.defineProperty(result, 'size', { value: size })
  return result
}

describe('validatePhotoFiles', () => {
  it('accepts jpeg, png and webp files', () => {
    const files = [
      file('a.jpg', 'image/jpeg', 100),
      file('b.png', 'image/png', 100),
      file('c.webp', 'image/webp', 100),
    ]

    const result = validatePhotoFiles(files, 0)

    expect(result.valid).toHaveLength(3)
    expect(result.errors).toEqual([])
  })

  it('rejects unsupported types and oversized files', () => {
    const result = validatePhotoFiles(
      [
        file('a.gif', 'image/gif', 100),
        file('b.png', 'image/png', MAX_PHOTO_BYTES + 1),
      ],
      0,
    )

    expect(result.valid).toHaveLength(0)
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0]).toContain('JPEG, PNG и WebP')
    expect(result.errors[1]).toContain('10 МБ')
  })

  it('enforces the 30 photo limit accounting for existing photos', () => {
    const result = validatePhotoFiles(
      [file('a.png', 'image/png', 100), file('b.png', 'image/png', 100)],
      MAX_PRODUCT_PHOTOS - 1,
    )

    expect(result.valid).toHaveLength(1)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('30')
  })
})

describe('applyPhotoGroupOrder', () => {
  const photo = (groupId: string, displayOrder: number, sizeVariant: string): ProductPhoto => ({
    id: `${groupId}-${sizeVariant}`,
    groupId,
    displayOrder,
    sizeVariant,
    url: `https://cdn.test/${groupId}.webp`,
  })

  it('reorders both size variants together and assigns new display orders', () => {
    const photos = [
      photo('group-1', 1, 'large'),
      photo('group-1', 1, 'thumbnail'),
      photo('group-2', 2, 'large'),
      photo('group-2', 2, 'thumbnail'),
    ]

    const ordered = applyPhotoGroupOrder(photos, ['group-2', 'group-1'])

    expect(ordered.map(item => `${item.groupId}:${item.sizeVariant}:${item.displayOrder}`)).toEqual([
      'group-2:large:1',
      'group-2:thumbnail:1',
      'group-1:large:2',
      'group-1:thumbnail:2',
    ])
  })
})
