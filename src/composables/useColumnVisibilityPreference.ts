import { ref, watch } from 'vue'
import type { Ref } from 'vue'

function readStoredVisibility(storageKey: string): Record<string, boolean> {
  try {
    const raw: string | null = localStorage.getItem(storageKey)

    if (!raw) {
      return {}
    }

    const parsed: unknown = JSON.parse(raw)

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    return parsed as Record<string, boolean>
  } catch {
    // Повреждённое значение в хранилище не должно ломать страницу: откатываемся к умолчаниям.
    return {}
  }
}

/**
 * Видимость колонок грида, сохраняемая в localStorage под ключом страницы.
 */
export function useColumnVisibilityPreference(storageKey: string): Ref<Record<string, boolean>> {
  const columnVisibility: Ref<Record<string, boolean>> = ref<Record<string, boolean>>(
    readStoredVisibility(storageKey),
  )

  watch(
    columnVisibility,
    (value: Record<string, boolean>) => {
      localStorage.setItem(storageKey, JSON.stringify(value))
    },
    { deep: true },
  )

  return columnVisibility
}
