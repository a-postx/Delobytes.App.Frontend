import { computed, ref, watchEffect } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { defineStore } from 'pinia'
import { usePreferredDark } from '@vueuse/core'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'

const THEME_STORAGE_KEY = 'app-theme'
const DARK_CLASS = 'dark'
const DEFAULT_PREFERENCE: ThemePreference = 'system'

const isThemePreference = (value: string | null): value is ThemePreference => {
  return value === 'light' || value === 'dark' || value === 'system'
}

const normalizeStoredPreference = (rawValue: string | null): ThemePreference => {
  if (rawValue === null) {
    return DEFAULT_PREFERENCE
  }

  // Старые и внешние записи могли сохранить значение как JSON-строку.
  const normalizedValue: string = rawValue.replace(/^"|"$/g, '')

  return isThemePreference(normalizedValue) ? normalizedValue : DEFAULT_PREFERENCE
}

const readStoredPreference = (): ThemePreference => {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFERENCE
  }

  try {
    return normalizeStoredPreference(window.localStorage.getItem(THEME_STORAGE_KEY))
  } catch (error) {
    // Storage недоступен (приватный режим, запрет cookies) — работаем в системной теме.
    return DEFAULT_PREFERENCE
  }
}

export const useThemeStore = defineStore('theme', () => {
  const preference: Ref<ThemePreference> = ref(readStoredPreference())
  const systemPrefersDark: Ref<boolean> = usePreferredDark()

  const resolvedTheme: ComputedRef<Theme> = computed(() => {
    if (preference.value === 'system') {
      return systemPrefersDark.value ? 'dark' : 'light'
    }

    return preference.value
  })

  const isDark: ComputedRef<boolean> = computed(() => resolvedTheme.value === 'dark')

  const applyTheme = (selectedTheme: Theme): void => {
    if (typeof document === 'undefined') {
      return
    }

    const htmlElement = document.documentElement

    if (selectedTheme === 'dark') {
      htmlElement.classList.add(DARK_CLASS)
    } else {
      htmlElement.classList.remove(DARK_CLASS)
    }
  }

  const initTheme = (): void => {
    applyTheme(resolvedTheme.value)
  }

  const setTheme = (selectedPreference: ThemePreference): void => {
    preference.value = selectedPreference

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, selectedPreference)
      } catch (error) {
        // Storage недоступен — выбор действует до перезагрузки страницы.
      }
    }
  }

  watchEffect(() => {
    applyTheme(resolvedTheme.value)
  })

  return {
    preference,
    resolvedTheme,
    isDark,
    initTheme,
    setTheme,
  }
})
