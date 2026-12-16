import { describe, expect, it } from 'vitest'
import { paginationItemKey } from '@/utils/paginationKeys'
import type { PaginationSlotItem } from '@/utils/paginationKeys'

describe('paginationItemKey', () => {
  it('даёт уникальные ключи страницам и двум многоточиям в одном списке', () => {
    const items: PaginationSlotItem[] = [
      { type: 'page', value: 1 },
      { type: 'ellipsis' },
      { type: 'page', value: 5 },
      { type: 'page', value: 6 },
      { type: 'ellipsis' },
      { type: 'page', value: 20 },
    ]

    const keys = items.map(item => paginationItemKey(items, item))

    expect(new Set(keys).size).toBe(items.length)
    expect(keys).toEqual([
      'page-1',
      'ellipsis-after-1',
      'page-5',
      'page-6',
      'ellipsis-after-6',
      'page-20',
    ])
  })

  it('сохраняет ключ страницы при смене её позиции в списке', () => {
    const firstList: PaginationSlotItem[] = [
      { type: 'page', value: 1 },
      { type: 'page', value: 2 },
      { type: 'page', value: 3 },
    ]
    const secondList: PaginationSlotItem[] = [
      { type: 'ellipsis' },
      { type: 'page', value: 2 },
      { type: 'page', value: 3 },
    ]

    const page: PaginationSlotItem = { type: 'page', value: 2 }
    expect(paginationItemKey(firstList, page)).toBe(paginationItemKey(secondList, page))
  })

  it('не использует позицию для первого многоточия', () => {
    const items: PaginationSlotItem[] = [{ type: 'ellipsis' }]

    expect(paginationItemKey(items, items[0])).toBe('ellipsis-after-start')
  })
})