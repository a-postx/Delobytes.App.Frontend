import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/services/api/client', () => ({
  HEAVY_API_TIMEOUT_MS: 60000,
  axiosInstance: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

import { axiosInstance } from '@/services/api/client'
import { catalogProductsApi } from '@/services/api/endpoints/products'
import { ProductStatus } from '@/types/products'
import type { GetProductsResponse } from '@/types/products'

const ax = axiosInstance as unknown as {
  get: ReturnType<typeof vi.fn>
  post: ReturnType<typeof vi.fn>
  put: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
}

const emptyResponse: GetProductsResponse = { items: [] }

/** Query-объект последнего вызова: именно он уходит в строку запроса. */
const lastQuery = (): Record<string, unknown> => {
  const [, config] = ax.get.mock.calls.at(-1) as [string, { params: Record<string, unknown> }]
  return config.params
}

describe('catalogProductsApi.getAll — поиск в query', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ax.get.mockResolvedValue({ data: emptyResponse })
  })

  it('кладёт search в query при непустом значении', async () => {
    await catalogProductsApi.getAll(ProductStatus.Active, { search: 'носки' })

    expect(ax.get).toHaveBeenCalledWith('/api/catalogs/products', expect.anything())
    expect(lastQuery()).toMatchObject({ search: 'носки' })
  })

  it('не кладёт ключ search при undefined', async () => {
    await catalogProductsApi.getAll(ProductStatus.Active, { search: undefined })

    expect(lastQuery()).not.toHaveProperty('search')
  })

  it('не кладёт ключ search, когда параметры передачи не содержат его вовсе', async () => {
    await catalogProductsApi.getAll(ProductStatus.Active, { page: 1 })

    expect(lastQuery()).not.toHaveProperty('search')
  })

  it('не меняет поведение вызова без параметров', async () => {
    await catalogProductsApi.getAll()

    expect(ax.get).toHaveBeenCalledWith('/api/catalogs/products', { params: {} })
  })

  it('сериализует остальные параметры как раньше', async () => {
    await catalogProductsApi.getAll(ProductStatus.Archived, {
      page: 3,
      pageSize: 50,
      sortBy: 'sku',
      sortDir: 'desc',
      includeCounts: true,
    })

    expect(lastQuery()).toEqual({
      status: ProductStatus.Archived,
      page: 3,
      pageSize: 50,
      sortBy: 'sku',
      sortDir: 'desc',
      includeCounts: true,
    })
  })

  it('сериализует search вместе с остальными параметрами', async () => {
    await catalogProductsApi.getAll(undefined, {
      page: 2,
      pageSize: 25,
      sortBy: 'name',
      sortDir: 'asc',
      includeCounts: false,
      search: 'SKU-42',
    })

    expect(lastQuery()).toEqual({
      page: 2,
      pageSize: 25,
      sortBy: 'name',
      sortDir: 'asc',
      includeCounts: false,
      search: 'SKU-42',
    })
  })
})

describe('catalogProductsApi — фотографии товара', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ax.post.mockResolvedValue({ data: { photos: [] } })
    ax.put.mockResolvedValue({ data: { photos: [] } })
    ax.delete.mockResolvedValue({ data: { photos: [] } })
  })

  it('uploadPhoto sends multipart FormData and uses the heavy timeout', async () => {
    const file = new File(['x'], 'photo.png', { type: 'image/png' })

    await catalogProductsApi.uploadPhoto('product-1', file)

    expect(ax.post).toHaveBeenCalledWith(
      '/api/catalogs/products/product-1/photos',
      expect.any(FormData),
      expect.objectContaining({
        timeout: 60000,
        headers: { 'Content-Type': 'multipart/form-data' },
      }),
    )
    const formData = ax.post.mock.calls[0][1] as FormData
    expect(formData.get('file')).toBe(file)
  })

  it('deletePhoto addresses the logical photo by groupId', async () => {
    await catalogProductsApi.deletePhoto('product-1', 'group-1')

    expect(ax.delete).toHaveBeenCalledWith('/api/catalogs/products/product-1/photos/group-1')
  })

  it('reorderPhotos sends the full ordered list of group ids', async () => {
    await catalogProductsApi.reorderPhotos('product-1', ['group-2', 'group-1'])

    expect(ax.put).toHaveBeenCalledWith(
      '/api/catalogs/products/product-1/photos/order',
      { groupIds: ['group-2', 'group-1'] },
    )
  })
})
