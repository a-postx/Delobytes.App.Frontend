import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useThemeStore } from '@/stores/theme'

interface SystemThemeMock {
  setMatches: (matches: boolean) => void
}

const mockSystemDark = (initialMatches: boolean): SystemThemeMock => {
  let matches: boolean = initialMatches
  const listeners: Set<(event: MediaQueryListEvent) => void> = new Set()

  const mediaQueryList = {
    get matches(): boolean {
      return matches
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void): void => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void): void => {
      listeners.delete(listener)
    },
    addListener: (listener: (event: MediaQueryListEvent) => void): void => {
      listeners.add(listener)
    },
    removeListener: (listener: (event: MediaQueryListEvent) => void): void => {
      listeners.delete(listener)
    },
    dispatchEvent: (): boolean => true,
  }

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => mediaQueryList),
  })

  return {
    setMatches: (nextMatches: boolean): void => {
      matches = nextMatches
      listeners.forEach((listener) => {
        listener({ matches: nextMatches, media: mediaQueryList.media } as MediaQueryListEvent)
      })
    },
  }
}

describe('useThemeStore: системная тема', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = ''
  })

  it('по умолчанию использует системную тему и следует светлой ОС', () => {
    mockSystemDark(false)

    const store = useThemeStore()

    expect(store.preference).toBe('system')
    expect(store.resolvedTheme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('применяет тёмную тему, если ОС в тёмной теме', () => {
    mockSystemDark(true)

    const store = useThemeStore()

    expect(store.resolvedTheme).toBe('dark')
    expect(store.isDark).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('мгновенно реагирует на переключение системной темы без перезагрузки', async () => {
    const system: SystemThemeMock = mockSystemDark(false)
    const store = useThemeStore()

    system.setMatches(true)
    await nextTick()

    expect(store.resolvedTheme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    system.setMatches(false)
    await nextTick()

    expect(store.resolvedTheme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('явный выбор темы сохраняется и игнорирует системную тему', async () => {
    window.localStorage.setItem('app-theme', 'dark')
    const system: SystemThemeMock = mockSystemDark(false)

    const store = useThemeStore()

    expect(store.preference).toBe('dark')
    expect(store.isDark).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    system.setMatches(true)
    await nextTick()
    system.setMatches(false)
    await nextTick()

    expect(store.resolvedTheme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('setTheme сохраняет выбор и переключает режим обратно на системный', async () => {
    const system: SystemThemeMock = mockSystemDark(true)
    const store = useThemeStore()

    store.setTheme('light')
    await nextTick()

    expect(store.preference).toBe('light')
    expect(window.localStorage.getItem('app-theme')).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    system.setMatches(false)
    await nextTick()
    expect(store.resolvedTheme).toBe('light')

    store.setTheme('system')
    await nextTick()

    expect(store.preference).toBe('system')
    expect(window.localStorage.getItem('app-theme')).toBe('system')
    expect(store.resolvedTheme).toBe('light')

    system.setMatches(true)
    await nextTick()

    expect(store.resolvedTheme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('понимает старое значение в JSON-кавычках', () => {
    window.localStorage.setItem('app-theme', '"dark"')

    const store = useThemeStore()

    expect(store.preference).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('некорректное значение в хранилище трактует как системную тему', () => {
    window.localStorage.setItem('app-theme', 'unknown-value')
    mockSystemDark(true)

    const store = useThemeStore()

    expect(store.preference).toBe('system')
    expect(store.resolvedTheme).toBe('dark')
  })
})
