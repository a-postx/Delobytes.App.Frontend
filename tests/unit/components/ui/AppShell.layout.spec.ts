import { beforeAll, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import AppNavBar from '@/components/AppNavBar.vue'
import { Sidebar, SidebarInset, SidebarProvider } from '@/components/ui/sidebar'

vi.mock('vue-router', () => ({
  useRoute: () => ({ meta: { title: 'Компоненты' }, matched: [] }),
}))

vi.mock('@/router/navGroups', () => ({
  resolveNavGroupLabel: () => null,
}))

/**
 * Контракт лэйаута: колонка контента сжимается, таблица скроллится внутри себя,
 * а сайдбар лежит выше липкой шапки. Иначе широкое содержимое снова начнёт
 * скроллить весь документ и уводить контент под меню.
 */
const zIndexOf = (element: { classes: () => string[] }): number => {
  const zClass = element.classes().find((className: string) => /^z-\d+$/.test(className))

  return zClass ? Number(zClass.slice(2)) : 0
}

const mountShell = () =>
  mount(
    defineComponent({
      render: () =>
        h(SidebarProvider, null, {
          default: () => [h(Sidebar), h(SidebarInset, null, { default: () => h(AppNavBar) })],
        }),
    }),
  )

describe('AppShell: устойчивость к широкому содержимому', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    })
  })

  it('даёт колонке контента сжиматься ниже min-content', () => {
    const wrapper = mount(SidebarInset)

    expect(wrapper.classes()).toContain('min-w-0')
  })

  it('держит сайдбар выше липкой шапки', () => {
    const shell = mountShell()

    const sidebarPanel = shell.get('.fixed')
    const header = shell.get('header')

    expect(zIndexOf(sidebarPanel)).toBeGreaterThan(zIndexOf(header))
  })
})
