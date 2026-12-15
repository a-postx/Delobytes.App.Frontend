import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { toast } from 'vue-sonner'
import { bomApi } from '@/services/api'
import type { ComponentItem } from '@/services/api'
import type { BomLineItem, ComponentCategory, PreviewProductBomCostLine } from '@/types/bom'
import { useBomChanges } from '@/composables/useBomChanges'

/**
 * Строка редактора. Количество — строка, потому что так его отдаёт v-model на input[type=number];
 * к числу оно приводится при отправке и при сравнении с серверным составом.
 */
export interface EditableBomRow {
  key: string
  componentId: string
  quantity: number | string
  /**
   * Строка добавлена в этом визите и ещё не сохранена. У такой строки нет кнопки удаления смысла
   * ради: пока состав не записан, её достаточно очистить крестиком внутри поля выбора.
   */
  isNew: boolean
}

/**
 * Компоненты, выбранные в этом визите. Справочник больше не загружается целиком — только страница
 * результатов поиска, — поэтому выбранную карточку запоминаем здесь: из неё берутся название,
 * единица и категория новой строки до сохранения состава.
 */
export interface UseProductBomRows {
  serverLines: Ref<BomLineItem[]>
  rows: Ref<EditableBomRow[]>
  isLoadingBom: Ref<boolean>
  bomLoadError: Ref<string | null>
  hasUnsavedChanges: ComputedRef<boolean>
  draftLines: ComputedRef<PreviewProductBomCostLine[]>
  loadBom: () => Promise<void>
  toEditableRows: (lines: BomLineItem[]) => EditableBomRow[]
  resetRowsToServer: () => void
  validateDraft: () => boolean
  addRow: () => void
  removeRow: (key: string) => void
  componentDisplay: (componentId: string) => { name: string; unit: ComponentItem['unit']; category: ComponentCategory | null } | null
  usedComponentIds: (row: EditableBomRow) => string[]
  rememberComponent: (component: ComponentItem) => void
  setRowComponent: (row: EditableBomRow, componentId: string) => void
}

/**
 * Состояние и операции над составом товара (BOM) редактора себестоимости: загрузка строк,
 * правки, отмена удаления через toast и валидация перед сохранением.
 */
export const useProductBomRows = (productId: ComputedRef<string>): UseProductBomRows => {
  const serverLines = ref<BomLineItem[]>([])
  const rows = ref<EditableBomRow[]>([])
  /**
   * Сбой первой загрузки состава. Пока он есть, редактор не показывает пустой состав: пустая
   * таблица читается как «состав не задан» и приглашает сохранить заведомо неверные данные.
   */
  const bomLoadError = ref<string | null>(null)
  const isLoadingBom = ref<boolean>(true)

  /**
   * Компоненты, выбранные в этом визите: карточка запоминается при выборе в комбобоксе.
   */
  const pickedComponents = ref<Record<string, ComponentItem>>({})

  /**
   * Карточка компонента для строки BOM. Выбранный в этом визите компонент известен из ответа
   * комбобокса, а сохранённая строка несёт имя, единицу и категорию с сервера — этого достаточно,
   * чтобы не держать в памяти весь справочник. Неизвестен только компонент, которого нет ни в одном
   * из двух источников (например, удалённый из справочника): строка покажет прочерк.
   */
  const componentDisplay = (componentId: string): { name: string; unit: ComponentItem['unit']; category: ComponentCategory | null } | null => {
    const picked = pickedComponents.value[componentId]
    if (picked) {
      return { name: picked.name, unit: picked.unit, category: picked.category }
    }
    const fromServer = serverLines.value.find(line => line.componentId === componentId)?.component
    if (fromServer) {
      return { name: fromServer.name, unit: fromServer.unit, category: fromServer.category }
    }
    return null
  }

  /** Компоненты, занятые другими строками: их не предлагаем, чтобы не завести дубль. */
  const usedComponentIds = (row: EditableBomRow): string[] =>
    rows.value
      .filter(other => other.key !== row.key && other.componentId !== '')
      .map(other => other.componentId)

  const rememberComponent = (component: ComponentItem): void => {
    pickedComponents.value = { ...pickedComponents.value, [component.id]: component }
  }

  const setRowComponent = (row: EditableBomRow, componentId: string): void => {
    row.componentId = componentId
  }

  /**
   * Строки API → строки редактора. Общий маппинг для загрузки состава и отмены правок.
   * Сохранённая строка помечается неудаляемой крестиком в поле выбора: у неё есть кнопка удаления строки.
   */
  const toEditableRows = (lines: BomLineItem[]): EditableBomRow[] =>
    lines.map(line => ({
      key: line.id,
      componentId: line.componentId,
      quantity: line.quantity,
      isNew: false,
    }))

  const loadBom = async (): Promise<void> => {
    const resp = await bomApi.getByProduct(productId.value)
    serverLines.value = resp.items
    rows.value = toEditableRows(resp.items)
  }

  const addRow = (): void => {
    rows.value.push({
      key: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      componentId: '',
      quantity: 1,
      isNew: true,
    })
  }

  /**
   * Снимок удалённой строки. Позицию берём до удаления: из таблицы строку уже не восстановить.
   * Отдельного состояния в компоненте нет — снимок живёт в замыкании toast, который его показывает.
   */
  interface RemovedBomRow {
    row: EditableBomRow
    index: number
  }

  const removeRow = (key: string): void => {
    const index: number = rows.value.findIndex(row => row.key === key)
    if (index === -1) {
      return
    }

    // Копия строки, а не ссылка: исходный объект после удаления остаётся только здесь.
    const removed: RemovedBomRow = { row: { ...rows.value[index] }, index }
    const name: string | undefined = componentDisplay(removed.row.componentId)?.name

    rows.value = rows.value.filter(row => row.key !== key)

    toast(
      name ? `Компонент «${name}» удалён из состава` : 'Компонент удалён из состава',
      {
        // 8 секунд вместо стандартных 4: отмена удаления — осознанное действие,
        // за это время пользователь успевает заметить пропажу строки и вернуть её.
        duration: 8000,
        action: {
          label: 'Отменить',
          onClick: (): void => restoreRow(removed),
        },
      },
    )
  }

  /** Возврат удалённой строки на прежнее место с прежним количеством. */
  const restoreRow = (removed: RemovedBomRow): void => {
    if (rows.value.some(row => row.key === removed.row.key)) {
      return
    }

    const restored: EditableBomRow[] = [...rows.value]
    restored.splice(removed.index, 0, { ...removed.row })
    rows.value = restored
  }

  const serverLinesComparable = computed(() =>
    serverLines.value.map(line => ({ componentId: line.componentId, quantity: line.quantity })),
  )

  const rowsComparable = computed(() =>
    rows.value.map(row => ({ componentId: row.componentId, quantity: row.quantity })),
  )

  const { hasUnsavedChanges } = useBomChanges(serverLinesComparable, rowsComparable)

  const draftLines = computed<PreviewProductBomCostLine[]>(() =>
    rows.value.map(row => ({ componentId: row.componentId, quantity: Number(row.quantity) })),
  )

  /**
   * Проверяет черновик теми же правилами, что и сохранение.
   * Иначе предпросмотр показал бы сумму для состава, который бэкенд потом не примет.
   */
  const validateDraft = (): boolean => {
    for (const row of rows.value) {
      if (!row.componentId) {
        toast.error('Выберите компонент во всех строках состава')
        return false
      }
      if (!row.quantity || Number(row.quantity) <= 0) {
        toast.error('Количество должно быть больше нуля во всех строках')
        return false
      }
    }

    const ids = rows.value.map(row => row.componentId)
    if (new Set(ids).size !== ids.length) {
      toast.error('Один компонент нельзя указать в составе дважды')
      return false
    }

    return true
  }

  /**
   * Отмена правок: строки возвращаются к сохранённому составу.
   * Массив заменяется целиком, а не правится на месте — иначе useBomChanges не увидит
   * новое значение и секция останется помеченной как изменённая.
   */
  const resetRowsToServer = (): void => {
    rows.value = toEditableRows(serverLines.value)
  }

  return {
    serverLines,
    rows,
    isLoadingBom,
    bomLoadError,
    hasUnsavedChanges,
    draftLines,
    loadBom,
    toEditableRows,
    resetRowsToServer,
    validateDraft,
    addRow,
    removeRow,
    componentDisplay,
    usedComponentIds,
    rememberComponent,
    setRowComponent,
  }
}