export interface PaginationSlotItem {
  type: string
  value?: number
}

/**
 * Ключ элемента пагинации: страница идентифицируется номером, многоточие — предыдущей
 * страницей, а не позицией в списке. Поэтому при сдвиге страниц ключи не совпадают и не
 * переиспользуют чужой DOM.
 */
export const paginationItemKey = (
  items: readonly PaginationSlotItem[],
  item: PaginationSlotItem,
): string => {
  if (item.type === 'page') {
    return `page-${String(item.value)}`
  }
  const index: number = items.indexOf(item)
  const previous: PaginationSlotItem | undefined = index > 0 ? items[index - 1] : undefined
  return `ellipsis-after-${previous?.type === 'page' ? String(previous.value) : 'start'}`
}