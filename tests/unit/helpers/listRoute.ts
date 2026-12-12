import { reactive } from 'vue'
import { vi } from 'vitest'

/**
 * Маршрут страницы для тестов списков.
 *
 * Страницы читают состояние выборки из адреса и пишут его обратно через `router.replace`,
 * поэтому мок повторяет это поведение: запись в query сразу меняет `route.query`, как и в
 * настоящем роутере. Общий объект на файл теста создаёт один экземпляр состояния.
 */
export interface RouteState {
  query: Record<string, string>
  fullPath: string
}

export const routeState = reactive<RouteState>({ query: {}, fullPath: '/' })

export function applyRouteQuery(path: string, query: Record<string, string>): void {
  routeState.query = query
  const search: string = new URLSearchParams(query).toString()
  routeState.fullPath = search.length > 0 ? `${path}?${search}` : path
}

export const routerReplace = vi.fn((location: { query?: Record<string, string> }): Promise<void> => {
  applyRouteQuery('/catalogs', location.query ?? {})
  return Promise.resolve()
})

export const routerPush = vi.fn((): Promise<void> => Promise.resolve())

/** Сброс адреса перед тестом: иначе поиск предыдущего теста попадёт в следующий. */
export function resetRoute(path = '/'): void {
  applyRouteQuery(path, {})
  routerReplace.mockClear()
  routerPush.mockClear()
}

export const routerMock = {
  useRoute: () => routeState,
  useRouter: () => ({ push: routerPush, replace: routerReplace }),
  RouterLink: {
    props: ['to'],
    template: '<a :href="href"><slot /></a>',
    computed: {
      href(): string {
        const to = this.to as string | { name?: string; params?: Record<string, string> } | undefined
        if (typeof to === 'string') {
          return to
        }
        if (!to || !to.name) {
          return '#'
        }
        const params: Record<string, string> = to.params ?? {}
        return Object.keys(params).length > 0 ? `/${to.name}/${params.id}` : `/${to.name}`
      },
    },
  },
}
