import { computed } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import type { DataGridPaginationState } from '@/components/ui/data-grid'
import type { SortingState } from '@tanstack/vue-table'

export interface ServerListGridSource<Sort extends string> {
  page: Readonly<Ref<number>>
  pageSize: Readonly<Ref<number>>
  sort: Readonly<Ref<Sort>>
  direction: Readonly<Ref<'asc' | 'desc'>>
  setPage: (page: number, pageSize?: number) => void
  setSort: (sort: Sort, direction: 'asc' | 'desc') => void
}

export interface ServerListGrid {
  paginationModel: ComputedRef<DataGridPaginationState>
  sortingModel: ComputedRef<SortingState>
  handlePaginationChange: (next: DataGridPaginationState) => void
  handleSortingChange: (next: SortingState) => void
}

/**
 * Мост между состоянием серверного списка (источник правды в адресе) и DataGrid:
 * грид только отображает модели и передаёт изменения обратно в query.
 */
export function useServerListGrid<Sort extends string>(
  source: ServerListGridSource<Sort>,
  isSortKey: (value: string) => value is Sort,
): ServerListGrid {
  const paginationModel: ComputedRef<DataGridPaginationState> = computed<DataGridPaginationState>(() => ({
    pageIndex: source.page.value - 1,
    pageSize: source.pageSize.value,
  }))

  const sortingModel: ComputedRef<SortingState> = computed<SortingState>(() => [
    { id: source.sort.value, desc: source.direction.value === 'desc' },
  ])

  const handlePaginationChange = (next: DataGridPaginationState): void => {
    source.setPage(next.pageIndex + 1, next.pageSize)
  }

  const handleSortingChange = (next: SortingState): void => {
    const first = next[0]

    if (first === undefined || !isSortKey(first.id)) {
      return
    }

    source.setSort(first.id, first.desc ? 'desc' : 'asc')
  }

  return {
    paginationModel,
    sortingModel,
    handlePaginationChange,
    handleSortingChange,
  }
}
