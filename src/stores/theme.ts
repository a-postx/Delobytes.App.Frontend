import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { defineStore } from 'pinia'

export type Theme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'app-theme'
const DARK_CLASS = 'dark'

const readStoredTheme = (): Theme => {
  if (typeof window === 'undefined') {
    return 'light'
  }

  return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

export const useThemeStore = defineStore('theme', () => {
  const theme: Ref<Theme> = ref(readStoredTheme())

  const isDark: ComputedRef<boolean> = computed(() => theme.value === 'dark')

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
    applyTheme(theme.value)
  }

  const setTheme = (selectedTheme: Theme): void => {
    theme.value = selectedTheme
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, selectedTheme)
    }
    applyTheme(selectedTheme)
  }

  const toggleTheme = (): void => {
    const newTheme: Theme = theme.value === 'light' ? 'dark' : 'light'
    setTheme(newTheme)
  }

  return {
    theme,
    isDark,
    initTheme,
    setTheme,
    toggleTheme,
  }
})