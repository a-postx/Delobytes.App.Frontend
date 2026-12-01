import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'

vi.mock('@/services/api', () => ({
  productCostApi: {
    getCostPeriods: vi.fn(),
  },
}))

vi.mock('@/composables/useTenantMoney', () => ({
  useTenantMoney: () => ({ formatMoney: (value: number): string => `${value.toFixed(2)} ₽` }),
}))

vi.mock('@/composables/useTenantToday', () => ({
  useTenantToday: () => ({ todayIso: (): string => '2026-12-01' }),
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
import { toast } from 'vue-sonner'
import ProductCostHistoryDialog from '@/components/products/ProductCostHistoryDialog.vue'

const getCostPeriods = vi.mocked(productCostApi.getCostPeriods)
const toastFn = vi.mocked(toast)

const PERIODS = {
  items: [
    {
      validFrom: '2026-05-14',
      validTo: null,
      totalCost: 229,
      basis: 'DirectCost' as const,
      isComplete: true,
    },
    {
      validFrom: '2026-04-01',
      validTo: '2026-05-14',
      totalCost: 219,
      basis: 'DirectCost' as const,
      isComplete: true,
    },
    {
      validFrom: '2026-02-01',
      validTo: '2026-04-01',
      totalCost: 198.4,
      basis: 'Components' as const,
      isComplete: false,
    },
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

describe('ProductCostHistoryDialog — история периодами', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCostPeriods.mockResolvedValue(PERIODS)
  })

  it('загружает периоды при открытии, а не на монтировании', async () => {
    const wrapper = mount(ProductCostHistoryDialog, {
      props: { productId: 'p1', open: false },
    })
    await flushPromises()

    expect(getCostPeriods).not.toHaveBeenCalled()

    await wrapper.setProps({ open: true })
    await flushPromises()

    expect(getCostPeriods).toHaveBeenCalledWith('p1')
  })

  it('показывает действующую себестоимость первой карточкой', async () => {
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Сейчас')
    expect(wrapper.text()).toContain('229.00 ₽')
    expect(wrapper.text()).toContain('Одной цифрой')
    expect(wrapper.text()).toContain('Полный расчёт')
    expect(wrapper.text()).toContain('с 14.05.2026')
  })

  it('строит график и список прошлых периодов, не повторяя действующий', async () => {
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Изменения')
    expect(wrapper.text()).toContain('периодов: 3')
    expect(wrapper.find('svg.overflow-visible').exists()).toBe(true)

    expect(wrapper.text()).toContain('Прошлые периоды')
    expect(wrapper.text()).toContain('с 01.04.2026 по 14.05.2026')
    expect(wrapper.text()).toContain('219.00 ₽')
    expect(wrapper.text()).toContain('с 01.02.2026 по 01.04.2026')
    expect(wrapper.text()).toContain('198.40 ₽')
    expect(wrapper.text()).toContain('По составу')
  })

  it('не рисует график ради одного периода', async () => {
    getCostPeriods.mockResolvedValue({ items: [PERIODS.items[0]] })

    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Сейчас')
    expect(wrapper.text()).not.toContain('Изменения')
    expect(wrapper.find('svg.overflow-visible').exists()).toBe(false)
  })

  it('показывает пустое состояние, когда расчёта ещё не было', async () => {
    getCostPeriods.mockResolvedValue({ items: [] })

    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('Себестоимость ещё не рассчитана')
    expect(wrapper.text()).not.toContain('Сейчас')
  })

  it('сообщает об ошибке загрузки истории', async () => {
    getCostPeriods.mockRejectedValue(new Error('500'))

    const wrapper = await openDialog()

    expect(toastFn.error).toHaveBeenCalledWith('Не удалось загрузить историю себестоимости')
    expect(wrapper.text()).toContain('История себестоимости')
  })
})
