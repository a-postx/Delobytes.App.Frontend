import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'
import { afterEach, describe, expect, it } from 'vitest'
import { useListQueryState } from '@/composables/useListQueryState'
import type { ListQueryState } from '@/composables/useListQueryState'

type Status = 'active' | 'all' | 'archived'
type Sort = 'code' | 'sku' | 'updatedAt'

const STATUSES: readonly Status[] = ['active', 'all', 'archived']
const SORTS: readonly Sort[] = ['code', 'sku', 'updatedAt']
const PAGE_SIZES: readonly number[] = [10, 25, 50]

/** Пауза в наборе в тестах минимальна: проверяется факт записи, а не её задержка. */
const SEARCH_DEBOUNCE_MS = 1

let state!: ListQueryState<Status, Sort>
let wrapper: VueWrapper | null = null

const Host = defineComponent({
  setup() {
    state = useListQueryState<Status, Sort>({
      statuses: STATUSES,
      defaultStatus: 'active',
      sorts: SORTS,
      defaultSort: 'updatedAt',
      defaultDirection: 'desc',
      pageSizes: PAGE_SIZES,
      defaultPageSize: 25,
      searchDebounceMs: SEARCH_DEBOUNCE_MS,
    })

    return () => h('div')
  },
})

async function mountAt(url: string): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/list', name: 'list', component: { template: '<div />' } }],
  })

  await router.push(url)
  await router.isReady()

  wrapper = mount(Host, { global: { plugins: [router] } })
  await flushPromises()

  return router
}

const waitForSearch = (): Promise<void> => new Promise<void>((resolve) => {
  setTimeout(resolve, SEARCH_DEBOUNCE_MS + 20)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('useListQueryState', () => {
  it('reads every axis from the address', async () => {
    await mountAt('/list?search=%20bag%20&status=archived&page=3&size=50&sort=code&dir=asc')

    expect(state.search.value).toBe('bag')
    expect(state.searchInput.value).toBe('bag')
    expect(state.status.value).toBe('archived')
    expect(state.page.value).toBe(3)
    expect(state.pageSize.value).toBe(50)
    expect(state.sort.value).toBe('code')
    expect(state.direction.value).toBe('asc')
  })

  it('falls back to defaults for values the page does not accept', async () => {
    await mountAt('/list?status=bogus&sort=price&dir=sideways&page=0&size=77&search=%20%20')

    expect(state.status.value).toBe('active')
    expect(state.sort.value).toBe('updatedAt')
    expect(state.direction.value).toBe('desc')
    expect(state.page.value).toBe(1)
    expect(state.pageSize.value).toBe(25)
    expect(state.search.value).toBeNull()
  })

  it('writes the trimmed search into the address and drops the page', async () => {
    const router = await mountAt('/list?page=3')

    state.searchInput.value = '  носки  '
    await waitForSearch()

    expect(router.currentRoute.value.query.search).toBe('носки')
    expect(router.currentRoute.value.query.page).toBeUndefined()
    expect(state.search.value).toBe('носки')
  })

  it('follows an external navigation without losing the typed value', async () => {
    const router = await mountAt('/list?search=старое&page=2')

    await router.replace({ query: { search: 'новое', page: '4' } })
    await flushPromises()

    expect(state.search.value).toBe('новое')
    expect(state.searchInput.value).toBe('новое')
    expect(state.page.value).toBe(4)
  })

  it('writes the page and omits the default page size', async () => {
    const router = await mountAt('/list')

    state.setPage(3)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBe('3')
    expect(router.currentRoute.value.query.size).toBeUndefined()

    state.setPage(1)
    await flushPromises()
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('keeps a non-default page size in the address', async () => {
    const router = await mountAt('/list')

    state.setPage(1, 50)
    await flushPromises()

    expect(router.currentRoute.value.query.size).toBe('50')
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('writes the sort and drops it for the default order', async () => {
    const router = await mountAt('/list')

    state.setSort('code', 'asc')
    await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ sort: 'code', dir: 'asc' })

    state.setSort('updatedAt', 'desc')
    await flushPromises()
    expect(router.currentRoute.value.query.sort).toBeUndefined()
    expect(router.currentRoute.value.query.dir).toBeUndefined()
  })

  it('ignores a sort key the page does not accept', async () => {
    const router = await mountAt('/list?sort=code')

    state.setSort('price', 'asc')
    await flushPromises()

    expect(router.currentRoute.value.query.sort).toBe('code')
    expect(router.currentRoute.value.query.dir).toBeUndefined()
  })

  it('writes the status and drops the page with it', async () => {
    const router = await mountAt('/list?page=4')

    state.setStatus('archived')
    await flushPromises()

    expect(router.currentRoute.value.query.status).toBe('archived')
    expect(router.currentRoute.value.query.page).toBeUndefined()

    state.setStatus('active')
    await flushPromises()

    expect(router.currentRoute.value.query.status).toBeUndefined()
  })

  it('keeps parameters owned by other blocks of the page', async () => {
    const router = await mountAt('/list?tab=cost&ref=mail')

    state.setPage(2)
    await flushPromises()

    expect(router.currentRoute.value.query).toMatchObject({ tab: 'cost', ref: 'mail', page: '2' })
  })

  it('merges writes issued in the same tick instead of losing the first one', async () => {
    const router = await mountAt('/list?page=5')

    state.setSort('sku', 'asc')
    state.setPage(1)
    await flushPromises()

    expect(router.currentRoute.value.query).toMatchObject({ sort: 'sku', dir: 'asc' })
    expect(router.currentRoute.value.query.page).toBeUndefined()
  })

  it('builds the state key from every axis and the requested page', async () => {
    await mountAt('/list')

    expect(state.stateKeyFor(1)).toBe(state.stateKey.value)
    expect(state.stateKeyFor(2)).not.toBe(state.stateKey.value)
  })
})
