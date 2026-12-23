import { storeToRefs } from 'pinia'
import type { ComputedRef, Ref } from 'vue'
import { useThemeStore } from '@/stores/theme'
import type { Theme, ThemePreference } from '@/stores/theme'

export type { Theme, ThemePreference } from '@/stores/theme'

export function useTheme(): {
  preference: Ref<ThemePreference>
  resolvedTheme: ComputedRef<Theme>
  isDark: ComputedRef<boolean>
  initTheme: () => void
  setTheme: (selectedPreference: ThemePreference) => void
} {
  const store = useThemeStore()
  const { preference, resolvedTheme, isDark } = storeToRefs(store)

  return {
    preference,
    resolvedTheme,
    isDark,
    initTheme: store.initTheme,
    setTheme: store.setTheme,
  }
}
