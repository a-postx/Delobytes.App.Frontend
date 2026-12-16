import { storeToRefs } from 'pinia'
import type { ComputedRef, Ref } from 'vue'
import { useThemeStore } from '@/stores/theme'
import type { Theme } from '@/stores/theme'

export type { Theme } from '@/stores/theme'

export function useTheme(): {
  theme: Ref<Theme>
  isDark: ComputedRef<boolean>
  initTheme: () => void
  setTheme: (selectedTheme: Theme) => void
  toggleTheme: () => void
} {
  const store = useThemeStore()
  const { theme, isDark } = storeToRefs(store)

  return {
    theme,
    isDark,
    initTheme: store.initTheme,
    setTheme: store.setTheme,
    toggleTheme: store.toggleTheme,
  }
}