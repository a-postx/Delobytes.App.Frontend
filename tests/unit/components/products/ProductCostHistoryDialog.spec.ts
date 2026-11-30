import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  productCostApi: {
    getHistory: vi.fn(),
    getDirectCostVersions: vi.fn(),
  },
}))

vi.mock('@/composables/useTenantMoney', () => ({
  useTenantMoney: () => ({ formatMoney: (value: number): string => `${value.toFixed(2)} ₽` }),
}))

vi.mock('@/composables/useTenantToday', () => ({
  useTenantToday: () => ({ timeZone: { value: 'UTC' }, todayIso: (): string => '2026-05-14' }),
}))

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

// Диалог рендерится стабами: портал и модальность здесь не проверяются.
vi.mock('@/components/ui/dialog', () => ({
  DialogRoot: { props: ['open'], emits: ['update:open'], template: '<div><slot /></div>' },
  DialogPortal: { template: '<div><slot /></div>' },
  DialogOverlay: { template: '<div />' },
  DialogContent: { template: '<div><slot /></div>' },
  DialogTitle: { template: '<div><slot /></div>' },
  DialogDescription: { template: '<div><slot /></div>' },
  DialogClose: { template: '<div><slot /></div>' },
}))

import { productCostApi } from '@/services/api'
import ProductCostHistoryDialog from '@/components/products/ProductCostHistoryDialog.vue'

const getHistory = vi.mocked(productCostApi.getHistory)
const getDirectCostVersions = vi.mocked(productCostApi.getDirectCostVersions)

const SNAPSHOTS = {
  totalCount: 2,
  items: [
    {
      id: 's2',
      productId: 'p1',
      asOfDate: '2026-05-14',
      materialCost: 0,
      logisticsCost: 0,
      packagingCost: 0,
      laborCost: 0,
      totalCost: 232,
      isComplete: true,
      linesSnapshotJson: '[]',
      triggerReason: 'CostBasisChanged',
      calculatedAt: '2026-05-14T09:00:00Z',
    },
    {
      id: 's1',
      productId: 'p1',
      asOfDate: '2026-04-01',
      materialCost: 120,
      logisticsCost: 30,
      packagingCost: 10,
      laborCost: 400,
      totalCost: 226,
      isComplete: true,
      linesSnapshotJson: '[]',
      triggerReason: 'ComponentPriceChanged',
      calculatedAt: '2026-04-01T09:00:00Z',
    },
  ],
}

const VERSIONS = {
  items: [
    { id: 'v3', amountPerUnit: 232, validFrom: '2026-05-14', validTo: null, createdAt: '2026-05-14T09:00:00Z' },
    { id: 'v2', amountPerUnit: 226, validFrom: '2026-04-01', validTo: '2026-05-14', createdAt: '2026-04-01T09:00:00Z' },
    { id: 'v1', amountPerUnit: 198.4, validFrom: '2026-02-01', validTo: '2026-04-01', createdAt: '2026-02-01T09:00:00Z' },
  ],
}

async function openDialog(): Promise<VueWrapper> {
  const wrapper = mount(ProductCostHistoryDialog, {
    props: { productId: 'p1', open: false },
  })

  await wrapper.setProps({ open: true })
  await flushPromises()

  return wrapper
}

describe('ProductCostHistoryDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getHistory.mockResolvedValue(SNAPSHOTS)
    getDirectCostVersions.mockResolvedValue(VERSIONS)
  })

  it('загружает версии цифры вместе со снимками при открытии', async () => {
    await openDialog()

    expect(getHistory).toHaveBeenCalledWith('p1')
    expect(getDirectCostVersions).toHaveBeenCalledWith('p1')
  })

  it('показывает график версий и действующую цифру', async () => {
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Как менялась цифра')
    expect(wrapper.text()).toContain('версий: 3')
    expect(wrapper.text()).toContain('действует 232.00 ₽')
    expect(wrapper.find('svg').exists()).toBe(true)
  })

  it('переводит причину снимка на человеческий язык', async () => {
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Переключили источник себестоимости')
    expect(wrapper.text()).toContain('Изменилась цена компонента')
  })

  it('не показывает график, если версий нет', async () => {
    getDirectCostVersions.mockResolvedValue({ items: [] })

    const wrapper = await openDialog()

    expect(wrapper.text()).not.toContain('Как менялась цифра')
    expect(wrapper.text()).toContain('Снимки расчёта')
  })

  it('сообщает об ошибке загрузки истории', async () => {
    getHistory.mockRejectedValue(new Error('500'))

    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('История себестоимости')
    expect(getDirectCostVersions).toHaveBeenCalled()
  })
})
