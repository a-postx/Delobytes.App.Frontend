// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises, VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, nextTick } from 'vue'
import TaxProfileCard from '@/components/features/TaxProfileCard.vue'
import { tenantTaxProfilesApi } from '@/services/api/endpoints/tenantTaxProfiles'
import type {
  GetTenantTaxProfilesResponse,
  TenantTaxProfileItem,
} from '@/services/api/endpoints/tenantTaxProfiles'
import { usePermissions } from '@/composables/usePermissions'
import { toast } from 'vue-sonner'

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: vi.fn(),
}))

vi.mock('@/services/api/endpoints/tenantTaxProfiles', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/endpoints/tenantTaxProfiles')>(
    '@/services/api/endpoints/tenantTaxProfiles'
  )

  return {
    ...actual,
    tenantTaxProfilesApi: {
      getAll: vi.fn(),
      getActive: vi.fn(),
      create: vi.fn(),
      remove: vi.fn(),
    },
  }
})

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

/**
 * Диалоги reka-ui рендерят содержимое в портал, что неудобно для проверок из теста.
 * Стабы повторяют контракт v-model: содержимое показывается только при open,
 * а действия просто эмитят события клика.
 */
const CardStub = defineComponent({ template: '<div><slot /></div>' })

const InputStub = defineComponent({
  props: {
    modelValue: { type: [String, Number], default: '' },
    id: String,
    type: String,
    min: String,
  },
  emits: ['update:modelValue'],
  template: '<input :id="id" :type="type" :min="min" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
})

const ButtonStub = defineComponent({
  props: { disabled: Boolean },
  emits: ['click'],
  template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
})

const SpinnerStub = defineComponent({ template: '<span data-stub="spinner" />' })

const BadgeStub = defineComponent({ template: '<span data-stub="badge"><slot /></span>' })

const SelectStub = defineComponent({
  props: {
    modelValue: { type: String, default: '' },
  },
  emits: ['update:modelValue'],
  template: '<div data-stub="select"><slot /></div>',
})

const SelectTriggerStub = defineComponent({ template: '<div><slot /></div>' })
const SelectValueStub = defineComponent({ template: '<span />' })
const SelectContentStub = defineComponent({ template: '<div><slot /></div>' })

const SelectItemStub = defineComponent({
  props: { value: { type: String, required: true } },
  emits: ['update:modelValue'],
  template: '<div data-stub="select-item" :data-value="value" @click="$emit(\'update:modelValue\', value)"><slot /></div>',
})

const DialogStub = defineComponent({
  props: { open: Boolean },
  emits: ['update:open'],
  template: '<div v-if="open" data-stub="dialog"><slot /></div>',
})

const AlertDialogStub = defineComponent({
  props: { open: Boolean },
  emits: ['update:open'],
  template: '<div v-if="open" data-stub="alert-dialog"><slot /></div>',
})

const PassthroughStub = defineComponent({
  emits: ['click'],
  template: '<div @click="$emit(\'click\')"><slot /></div>',
})

/**
 * Поповер истории рендерится в портал и только когда открыт. Для проверок содержимого
 * стаб всегда показывает слот: список версий есть в DOM, триггер остаётся кнопкой.
 */
const PopoverStub = defineComponent({
  props: { open: Boolean },
  emits: ['update:open'],
  template: '<div data-stub="popover"><slot /></div>',
})

const PopoverTriggerStub = defineComponent({
  emits: ['click'],
  template: '<span data-stub="popover-trigger" @click="$emit(\'click\')"><slot /></span>',
})

const PopoverContentStub = defineComponent({
  template: '<div data-stub="popover-content"><slot /></div>',
})

const globalStubs = {
  Card: CardStub,
  CardHeader: CardStub,
  CardTitle: CardStub,
  CardDescription: CardStub,
  CardContent: CardStub,
  CardFooter: CardStub,
  Input: InputStub,
  Button: ButtonStub,
  Spinner: SpinnerStub,
  Badge: BadgeStub,
  Select: SelectStub,
  SelectTrigger: SelectTriggerStub,
  SelectValue: SelectValueStub,
  SelectContent: SelectContentStub,
  SelectItem: SelectItemStub,
  DialogRoot: DialogStub,
  DialogPortal: PassthroughStub,
  DialogOverlay: PassthroughStub,
  DialogContent: PassthroughStub,
  DialogTitle: PassthroughStub,
  DialogDescription: PassthroughStub,
  DialogClose: PassthroughStub,
  AlertDialogRoot: AlertDialogStub,
  AlertDialogPortal: PassthroughStub,
  AlertDialogOverlay: PassthroughStub,
  AlertDialogContent: PassthroughStub,
  AlertDialogTitle: PassthroughStub,
  AlertDialogDescription: PassthroughStub,
  AlertDialogAction: PassthroughStub,
  AlertDialogCancel: PassthroughStub,
  Popover: PopoverStub,
  PopoverTrigger: PopoverTriggerStub,
  PopoverContent: PopoverContentStub,
}

const PROFILE_OLD: TenantTaxProfileItem = {
  id: '11111111-1111-1111-1111-111111111111',
  regime: 'UsnIncome',
  ratePercent: 6,
  vat: 'None',
  validFrom: '2025-01-01',
  createdAt: '2025-01-01T00:00:00+00:00',
}

const PROFILE_NEW: TenantTaxProfileItem = {
  id: '22222222-2222-2222-2222-222222222222',
  regime: 'UsnIncome',
  ratePercent: 7,
  vat: 'Five',
  validFrom: '2026-01-01',
  createdAt: '2026-01-01T00:00:00+00:00',
}

const PROFILE_SCHEDULED: TenantTaxProfileItem = {
  id: '33333333-3333-3333-3333-333333333333',
  regime: 'UsnIncome',
  ratePercent: 8,
  vat: 'Seven',
  validFrom: '2026-09-01',
  createdAt: '2026-06-01T00:00:00+00:00',
}

/**
 * Форма ответа бэкенда: карточка только рендерит уже принятые решения (какая версия
 * действует сегодня, какую можно удалить, с какой даты начинается новая версия).
 */
const profilesResponse = (
  items: TenantTaxProfileItem[],
  overrides: Partial<GetTenantTaxProfilesResponse> = {},
): GetTenantTaxProfilesResponse => ({
  items,
  activeId: null,
  latestId: null,
  nextValidFrom: null,
  deletableId: null,
  ...overrides,
})

const mockCanEdit = (canEdit: boolean): void => {
  vi.mocked(usePermissions).mockReturnValue({
    canEditTenantSettings: computed(() => canEdit),
  } as unknown as ReturnType<typeof usePermissions>)
}

const mountCard = async (): Promise<VueWrapper> => {
  const wrapper = mount(TaxProfileCard, { global: { stubs: globalStubs } })
  await flushPromises()
  await nextTick()
  return wrapper
}

const findButton = (wrapper: VueWrapper, text: string) =>
  wrapper.findAll('button').find((button) => button.text() === text)

/** Кнопки диалога ищем внутри самого диалога: в списке карточки кнопки тоже есть. */
const findDialogButton = (wrapper: VueWrapper, text: string) =>
  wrapper
    .find('[data-stub="dialog"]')
    .findAll('button')
    .find((button) => button.text() === text)

const findConfirmButton = (wrapper: VueWrapper) =>
  wrapper
    .find('[data-stub="alert-dialog"]')
    .findAll('button')
    .find((button) => button.text() === 'Удалить')

/**
 * Создание версии доступно из шапки, а в пустом состоянии — из блока «Задать ставку».
 * Тест не должен зависеть от того, есть ли уже ставки в фикстуре.
 */
const openCreateDialog = async (wrapper: VueWrapper): Promise<void> => {
  const button = findButton(wrapper, 'Изменить ставку') ?? findButton(wrapper, 'Задать ставку')

  await button!.trigger('click')
  await nextTick()
}

describe('TaxProfileCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCanEdit(true)
    vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(profilesResponse([]))
    vi.mocked(tenantTaxProfilesApi.create).mockResolvedValue({ id: 'new-id', conflict: false })
    vi.mocked(tenantTaxProfilesApi.remove).mockResolvedValue(undefined)
  })

  describe('render', () => {
    it('requests the profiles once on mount', async () => {
      await mountCard()

      expect(tenantTaxProfilesApi.getAll).toHaveBeenCalledTimes(1)
    })

    it('renders the card title', async () => {
      const wrapper = await mountCard()

      expect(wrapper.text()).toContain('Налоговые настройки')
    })

    it('renders the current rate and every version in the history', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW, PROFILE_OLD], {
          activeId: PROFILE_OLD.id,
          latestId: PROFILE_NEW.id,
        }),
      )

      const wrapper = await mountCard()
      const text: string = wrapper.text()

      expect(text).toContain('УСН «Доходы»')
      expect(text).toContain('6 %')
      expect(text).toContain('7 %')
      expect(text).toContain('ННДС 5%')
      expect(text).toContain('Без НДС')
      expect(text).toContain('Действует с')
      expect(text).toContain('01.01.2026')
      expect(text).toContain('01.01.2025')
    })

    it('shows the scheduled version next to the current one', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED, PROFILE_OLD], {
          activeId: PROFILE_OLD.id,
          latestId: PROFILE_SCHEDULED.id,
        }),
      )

      const wrapper = await mountCard()
      const text: string = wrapper.text()

      expect(text).toContain('Действует с')
      expect(text).toContain('01.01.2025')
      expect(text).toContain('Следующая версия')
      expect(text).toContain('8 % с 01.09.2026')
    })

    it('marks the version the backend reports as active, not the newest one', async () => {
      // Ключевой контракт: «текущая» версия приходит с бэкенда. Здесь активна старая версия,
      // а назначенная (PROFILE_NEW) — будущая, и бейджа «Действует» у неё быть не должно.
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW, PROFILE_OLD], {
          activeId: PROFILE_OLD.id,
          latestId: PROFILE_NEW.id,
        }),
      )

      const wrapper = await mountCard()
      const rows = wrapper.findAll('li')

      expect(rows).toHaveLength(2)
      expect(rows[0].text()).not.toContain('Действует')
      expect(rows[1].text()).toContain('Действует')
    })

    it('renders the versions in the order the API returned them', async () => {
      // Порядок — часть контракта ответа: карточка больше не сортирует список сама.
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_OLD, PROFILE_NEW], { latestId: PROFILE_NEW.id }),
      )

      const wrapper = await mountCard()
      const rows = wrapper.findAll('li')

      expect(rows[0].text()).toContain('01.01.2025')
      expect(rows[1].text()).toContain('01.01.2026')
    })

    it('shows an explanatory empty state when there are no profiles', async () => {
      const wrapper = await mountCard()

      expect(wrapper.findAll('li')).toHaveLength(0)
      expect(wrapper.text()).toContain('Ставки не заданы')
    })
  })

  describe('permissions', () => {
    it('hides the create buttons for a non-administrator', async () => {
      mockCanEdit(false)

      const wrapper = await mountCard()

      expect(findButton(wrapper, 'Изменить ставку')).toBeUndefined()
      expect(findButton(wrapper, 'Задать ставку')).toBeUndefined()
    })

    it('hides the delete buttons for a non-administrator', async () => {
      mockCanEdit(false)
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW], { deletableId: PROFILE_NEW.id }),
      )

      const wrapper = await mountCard()

      expect(wrapper.findAll('li')[0].findAll('button')).toHaveLength(0)
    })

    it('explains why editing is unavailable', async () => {
      mockCanEdit(false)

      const wrapper = await mountCard()

      expect(wrapper.text()).toContain('Только администраторы могут изменять')
    })
  })

  describe('creating a version', () => {
    it('opens the dialog with the rate in percent and defaults to today', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      expect(dialog.exists()).toBe(true)
      expect(dialog.text()).toContain('Введите налоговый режим')
      expect(dialog.text()).toContain('Невозвратный НДС')
      expect(dialog.text()).not.toContain('22%')
      expect(dialog.find('input[type="date"]').element.value).toBe(
        new Date().toISOString().slice(0, 10)
      )
    })

    it('defaults the start date to the first date the backend accepts', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW], { nextValidFrom: '2026-01-02' }),
      )

      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      expect(wrapper.find('[data-stub="dialog"]').find('input[type="date"]').element.value).toBe(
        '2026-01-02'
      )
    })

    it('sends the rate as a percentage number, not as a share', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      await dialog.find('input[type="number"]').setValue('6')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantTaxProfilesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ ratePercent: 6, regime: 'UsnIncome' })
      )
    })

    it('accepts a fractional rate entered with a dot', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      await dialog.find('input[type="number"]').setValue('7.5')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantTaxProfilesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ ratePercent: 7.5 })
      )
    })

    it('treats a comma as unusable because the field is numeric', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      const rateInput = dialog.find('input[type="number"]')

      // input[type=number] отбрасывает запятую: значение остаётся пустым, поэтому
      // проверка ставки отклоняет ввод. Ввод с запятой требует type="text".
      await rateInput.setValue('7,5')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(rateInput.element.value).toBe('')
      expect(tenantTaxProfilesApi.create).not.toHaveBeenCalled()
      expect(toast.error).toHaveBeenCalledWith(
        'Ставка вводится в процентах и должна быть от 0 до 100'
      )
    })

    it('rejects a rate above 100 without calling the API', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      await dialog.find('input[type="number"]').setValue('150')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantTaxProfilesApi.create).not.toHaveBeenCalled()
      expect(toast.error).toHaveBeenCalledWith(
        'Ставка вводится в процентах и должна быть от 0 до 100'
      )
    })

    it('rejects an empty rate', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantTaxProfilesApi.create).not.toHaveBeenCalled()
    })

    it('reports success and reloads the list', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      await dialog.find('input[type="number"]').setValue('6')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.success).toHaveBeenCalledWith('Ставка добавлена')
      expect(tenantTaxProfilesApi.getAll).toHaveBeenCalledTimes(2)
    })

    it('reports the conflict the backend returns for a date that is not later than the latest version', async () => {
      // Решение о дате принимает бэкенд: 200 с conflict=true, а не клиентская проверка.
      vi.mocked(tenantTaxProfilesApi.create).mockResolvedValue({ id: '', conflict: true })

      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dialog = wrapper.find('[data-stub="dialog"]')
      await dialog.find('input[type="number"]').setValue('6')
      await dialog.find('input[type="date"]').setValue('2025-06-01')
      await findDialogButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.error).toHaveBeenCalledWith(
        'Дата начала должна быть позже последней существующей версии'
      )
      expect(toast.success).not.toHaveBeenCalled()
      expect(tenantTaxProfilesApi.getAll).toHaveBeenCalledTimes(1)
    })
  })

  describe('date restriction', () => {
    it('sets the minimum selectable date from the backend', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW], { nextValidFrom: '2026-01-02' }),
      )

      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dateInput = wrapper.find('[data-stub="dialog"]').find('input[type="date"]')

      expect(dateInput.attributes('min')).toBe('2026-01-02')
      expect(wrapper.find('[data-stub="dialog"]').text()).toContain('Доступны даты начиная с')
    })

    it('does not suggest a minimum date when there are no versions yet', async () => {
      const wrapper = await mountCard()

      await openCreateDialog(wrapper)

      const dateInput = wrapper.find('[data-stub="dialog"]').find('input[type="date"]')

      expect(dateInput.attributes('min')).toBe('')
    })
  })

  describe('deleting a version', () => {
    it('offers deleting only the version the backend reports as deletable', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED, PROFILE_OLD], {
          activeId: PROFILE_OLD.id,
          latestId: PROFILE_SCHEDULED.id,
          deletableId: PROFILE_SCHEDULED.id,
        }),
      )

      const wrapper = await mountCard()
      const rows = wrapper.findAll('li')

      expect(rows[0].findAll('button')).toHaveLength(1)
      expect(rows[1].findAll('button')).toHaveLength(0)
    })

    it('hides the delete action when the backend reports nothing deletable', async () => {
      // Последняя версия уже вступила в силу — удалять её нельзя, и решает это бэкенд.
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_NEW], { activeId: PROFILE_NEW.id, latestId: PROFILE_NEW.id }),
      )

      const wrapper = await mountCard()

      expect(wrapper.findAll('li')[0].findAll('button')).toHaveLength(0)
    })

    it('requires confirmation before deleting', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED], {
          latestId: PROFILE_SCHEDULED.id,
          deletableId: PROFILE_SCHEDULED.id,
        }),
      )

      const wrapper = await mountCard()

      await wrapper.findAll('li')[0].find('button').trigger('click')
      await nextTick()

      expect(wrapper.find('[data-stub="alert-dialog"]').exists()).toBe(true)
      expect(tenantTaxProfilesApi.remove).not.toHaveBeenCalled()
    })

    it('removes the version after confirmation and reloads', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED], {
          latestId: PROFILE_SCHEDULED.id,
          deletableId: PROFILE_SCHEDULED.id,
        }),
      )

      const wrapper = await mountCard()

      await wrapper.findAll('li')[0].find('button').trigger('click')
      await nextTick()

      await findConfirmButton(wrapper)!.trigger('click')
      await flushPromises()

      expect(tenantTaxProfilesApi.remove).toHaveBeenCalledWith(PROFILE_SCHEDULED.id)
      expect(toast.success).toHaveBeenCalledWith('Ставка удалена')
      expect(tenantTaxProfilesApi.getAll).toHaveBeenCalledTimes(2)
    })

    it('reports the backend refusal to delete a non-latest version', async () => {
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED], {
          latestId: PROFILE_SCHEDULED.id,
          deletableId: PROFILE_SCHEDULED.id,
        }),
      )
      vi.mocked(tenantTaxProfilesApi.remove).mockRejectedValue(new Error('not latest'))

      const wrapper = await mountCard()

      await wrapper.findAll('li')[0].find('button').trigger('click')
      await nextTick()

      await findConfirmButton(wrapper)!.trigger('click')
      await flushPromises()

      expect(toast.success).not.toHaveBeenCalled()
    })

    it('reports the backend refusal when the version has already become effective', async () => {
      // Гонка: диалог открыт, пока ставка ещё не наступила, но к моменту подтверждения
      // дата уже настала — бэкенд отказывает, фронтенд не должен считать это успехом.
      vi.mocked(tenantTaxProfilesApi.getAll).mockResolvedValue(
        profilesResponse([PROFILE_SCHEDULED], {
          latestId: PROFILE_SCHEDULED.id,
          deletableId: PROFILE_SCHEDULED.id,
        }),
      )
      vi.mocked(tenantTaxProfilesApi.remove).mockRejectedValue(new Error('already effective'))

      const wrapper = await mountCard()

      await wrapper.findAll('li')[0].find('button').trigger('click')
      await nextTick()

      await findConfirmButton(wrapper)!.trigger('click')
      await flushPromises()

      expect(toast.success).not.toHaveBeenCalled()
      expect(tenantTaxProfilesApi.getAll).toHaveBeenCalledTimes(1)
    })
  })
})

