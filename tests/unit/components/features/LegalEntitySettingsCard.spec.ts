import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises, VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, nextTick, ref } from 'vue'
import LegalEntitySettingsCard from '@/components/features/LegalEntitySettingsCard.vue'
import { tenantLegalEntityApi } from '@/services/api/endpoints/tenantLegalEntity'
import type {
  GetTenantLegalEntityResponse,
  UpdateTenantLegalEntityRequest,
} from '@/services/api/endpoints/tenantLegalEntity'
import { usePermissions } from '@/composables/usePermissions'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { toast } from 'vue-sonner'
import type { CurrentUser } from '@/types'

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: vi.fn(),
}))

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: vi.fn(),
}))

vi.mock('@/services/api/endpoints/tenantLegalEntity', () => ({
  tenantLegalEntityApi: {
    get: vi.fn(),
    update: vi.fn(),
  },
}))

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const CardStub = defineComponent({ template: '<div><slot /></div>' })

const InputStub = defineComponent({
  props: {
    modelValue: { type: [String, Number], default: '' },
    disabled: Boolean,
    readonly: Boolean,
    id: String,
  },
  emits: ['update:modelValue'],
  template: '<input :id="id" :value="modelValue" :disabled="disabled" :readonly="readonly" @input="$emit(\'update:modelValue\', $event.target.value)" />',
})

const ButtonStub = defineComponent({
  props: { disabled: Boolean },
  emits: ['click'],
  template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
})

const LabelStub = defineComponent({ template: '<label><slot /></label>' })
const SpinnerStub = defineComponent({ template: '<span data-stub="spinner" />' })

const globalStubs = {
  Card: CardStub,
  CardHeader: CardStub,
  CardTitle: CardStub,
  CardDescription: CardStub,
  CardContent: CardStub,
  CardFooter: CardStub,
  Input: InputStub,
  Label: LabelStub,
  Button: ButtonStub,
  Spinner: SpinnerStub,
}

const currentUser = ref<CurrentUser | null>(null)

const buildUser = (currency: string): CurrentUser => ({
  userId: 'user-1',
  displayName: 'Тест',
  email: 'test@example.com',
  tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd',
  tenantName: 'Пространство',
  currency,
  timeZone: 'Europe/Moscow',
  role: 'Administrator',
  tenants: [],
})

const mockCanEdit = (canEdit: boolean): void => {
  vi.mocked(usePermissions).mockReturnValue({
    canEditTenantSettings: computed(() => canEdit),
  } as unknown as ReturnType<typeof usePermissions>)
}

const buildResponse = (
  overrides: Partial<GetTenantLegalEntityResponse> = {},
): GetTenantLegalEntityResponse => ({
  tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd',
  legalName: 'ООО «Ромашка»',
  inn: '7712345671',
  kpp: '770101001',
  ogrn: '1027700132195',
  ogrnip: null,
  legalAddress: 'Москва',
  ...overrides,
})

const expectedPayload = (): UpdateTenantLegalEntityRequest => ({
  legalName: 'ООО «Ромашка»',
  inn: '7712345671',
  kpp: '770101001',
  ogrn: '1027700132195',
  ogrnip: null,
  legalAddress: 'Москва',
})

const mountCard = async (): Promise<VueWrapper<InstanceType<typeof LegalEntitySettingsCard>>> => {
  const wrapper = mount(LegalEntitySettingsCard, { global: { stubs: globalStubs } })
  await flushPromises()
  await nextTick()
  return wrapper as VueWrapper<InstanceType<typeof LegalEntitySettingsCard>>
}

const findButton = (wrapper: VueWrapper, text: string) =>
  wrapper.findAll('button').find((button) => button.text() === text)

describe('LegalEntitySettingsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCanEdit(true)
    currentUser.value = buildUser('RUB')

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser,
    } as unknown as ReturnType<typeof useCurrentUser>)

    vi.mocked(tenantLegalEntityApi.get).mockResolvedValue(buildResponse())
    vi.mocked(tenantLegalEntityApi.update).mockResolvedValue({
      tenantId: 'd40fc941-b390-4d6d-b346-8aff2c2716bd',
      ...expectedPayload(),
    })
  })

  describe('rendering', () => {
    it('renders the card title and description', async () => {
      const wrapper = await mountCard()

      expect(wrapper.text()).toContain('Реквизиты юрлица')
      expect(wrapper.text()).toContain('Реквизиты организации или ИП для выставления счёта')
    })

    it('places INN before the legal name', async () => {
      const wrapper = await mountCard()
      const labels: string[] = wrapper.findAll('label').map((label) => label.text())

      expect(labels.indexOf('ИНН *')).toBeLessThan(labels.indexOf('Юридическое наименование *'))
    })

    it('does not offer tax regime controls', async () => {
      const wrapper = await mountCard()
      const text: string = wrapper.text()

      expect(text).not.toContain('Система налогообложения')
      expect(text).not.toContain('Ставка налога')
      expect(text).not.toContain('Режим НДС')
    })

    it('renders only invoice requisites without bank and contact fields', async () => {
      const wrapper = await mountCard()
      const removedIds: string[] = [
        'legal-name-short',
        'actual-address',
        'director-name',
        'phone',
        'email',
        'bank-name',
        'bank-account',
        'bik',
        'correspondent-account',
      ]

      removedIds.forEach((id) => {
        expect(wrapper.find(`#${id}`).exists()).toBe(false)
      })
    })

    it('renders organization requisites for a 10-digit INN', async () => {
      const wrapper = await mountCard()

      expect(wrapper.find('#kpp').exists()).toBe(true)
      expect(wrapper.find('#ogrn').exists()).toBe(true)
      expect(wrapper.find('#ogrnip').exists()).toBe(false)
      expect(wrapper.find('#legal-address').exists()).toBe(true)
    })

    it('hides KPP and OGRN and shows OGRNIP for a 12-digit INN', async () => {
      vi.mocked(tenantLegalEntityApi.get).mockResolvedValue(buildResponse({
        legalName: 'ИП Иванов И.И.',
        inn: '771234567859',
        kpp: null,
        ogrn: null,
        ogrnip: '304500116000157',
      }))

      const wrapper = await mountCard()

      expect(wrapper.find('#kpp').exists()).toBe(false)
      expect(wrapper.find('#ogrn').exists()).toBe(false)
      expect(wrapper.find('#ogrnip').exists()).toBe(true)
    })
  })

  describe('currency', () => {
    it('shows the tenant currency as a read-only line', async () => {
      const wrapper = await mountCard()

      expect(wrapper.find('#currency').text()).toBe('RUB (₽)')
    })

    it('reflects a currency different from RUB', async () => {
      currentUser.value = buildUser('KZT')

      const wrapper = await mountCard()

      expect(wrapper.find('#currency').text()).toBe('KZT (KZT)')
    })

    it('falls back to RUB while the current user is not loaded', async () => {
      currentUser.value = null

      const wrapper = await mountCard()

      expect(wrapper.find('#currency').text()).toBe('RUB (₽)')
    })
  })

  describe('loading saved settings', () => {
    it('requests the settings once on mount', async () => {
      await mountCard()

      expect(tenantLegalEntityApi.get).toHaveBeenCalledTimes(1)
    })

    it('fills the requisites inputs', async () => {
      const wrapper = await mountCard()

      expect((wrapper.find('#legal-name').element as HTMLInputElement).value).toBe('ООО «Ромашка»')
      expect((wrapper.find('#inn').element as HTMLInputElement).value).toBe('7712345671')
      expect((wrapper.find('#kpp').element as HTMLInputElement).value).toBe('770101001')
      expect((wrapper.find('#ogrn').element as HTMLInputElement).value).toBe('1027700132195')
      expect((wrapper.find('#legal-address').element as HTMLInputElement).value).toBe('Москва')
    })
  })

  describe('permissions', () => {
    it('disables every input for a non-administrator', async () => {
      mockCanEdit(false)

      const wrapper = await mountCard()

      wrapper.findAll('input').forEach((input) => {
        expect(input.attributes('disabled')).toBeDefined()
        expect(input.attributes('readonly')).toBeDefined()
      })
    })

    it('hides the save button for a non-administrator', async () => {
      mockCanEdit(false)

      const wrapper = await mountCard()

      expect(findButton(wrapper, 'Сохранить')).toBeUndefined()
      expect(wrapper.text()).toContain('Только администраторы могут изменять')
    })

    it('shows the save button for an administrator', async () => {
      const wrapper = await mountCard()

      expect(findButton(wrapper, 'Сохранить')).toBeDefined()
    })

    it('keeps the save button disabled until the form changes', async () => {
      const wrapper = await mountCard()

      expect(findButton(wrapper, 'Сохранить')!.attributes('disabled')).toBeDefined()

      await wrapper.find('#legal-name').setValue('ООО «Ромашка плюс»')

      expect(findButton(wrapper, 'Сохранить')!.attributes('disabled')).toBeUndefined()
    })
  })

  describe('validation', () => {
    it('requires a legal address before saving', async () => {
      const wrapper = await mountCard()

      await wrapper.find('#legal-address').setValue('')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.error).toHaveBeenCalledWith('Укажите юридический адрес')
      expect(tenantLegalEntityApi.update).not.toHaveBeenCalled()
    })

    it('requires KPP and OGRN for an organization', async () => {
      const wrapper = await mountCard()

      await wrapper.find('#kpp').setValue('')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.error).toHaveBeenCalledWith('КПП должен состоять из 9 цифр')
      expect(tenantLegalEntityApi.update).not.toHaveBeenCalled()
    })

    it('requires OGRNIP for an individual entrepreneur', async () => {
      vi.mocked(tenantLegalEntityApi.get).mockResolvedValue(buildResponse({
        legalName: 'ИП Иванов И.И.',
        inn: '771234567859',
        kpp: null,
        ogrn: null,
        ogrnip: null,
      }))

      const wrapper = await mountCard()

      await wrapper.find('#legal-name').setValue('ИП Иванов И.И. плюс')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.error).toHaveBeenCalledWith('ОГРНИП должен состоять из 15 цифр')
      expect(tenantLegalEntityApi.update).not.toHaveBeenCalled()
    })
  })

  describe('saving', () => {
    it('sends all legal entity fields', async () => {
      const wrapper = await mountCard()

      await wrapper.find('#legal-name').setValue('  ООО «Ромашка плюс»  ')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantLegalEntityApi.update).toHaveBeenCalledWith({
        ...expectedPayload(),
        legalName: 'ООО «Ромашка плюс»',
      })
    })

    it('sends only invoice requisites and nulls organization fields for an entrepreneur', async () => {
      vi.mocked(tenantLegalEntityApi.get).mockResolvedValue(buildResponse({
        legalName: 'ИП Иванов И.И.',
        inn: '771234567859',
        kpp: null,
        ogrn: null,
        ogrnip: '304500116000157',
      }))

      const wrapper = await mountCard()

      await wrapper.find('#legal-name').setValue('ИП Иванов И.И. плюс')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(tenantLegalEntityApi.update).toHaveBeenCalledWith({
        ...expectedPayload(),
        legalName: 'ИП Иванов И.И. плюс',
        inn: '771234567859',
        kpp: null,
        ogrn: null,
        ogrnip: '304500116000157',
      })
    })

    it('reports success through a toast', async () => {
      const wrapper = await mountCard()

      await wrapper.find('#legal-name').setValue('ООО «Ромашка плюс»')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.success).toHaveBeenCalledWith('Настройки юридического лица сохранены')
    })

    it('surfaces the API error message', async () => {
      vi.mocked(tenantLegalEntityApi.update).mockRejectedValue({
        response: { data: { message: 'ИНН уже используется' } },
      })

      const wrapper = await mountCard()

      await wrapper.find('#legal-name').setValue('ООО «Ромашка плюс»')
      await findButton(wrapper, 'Сохранить')!.trigger('click')
      await flushPromises()

      expect(toast.error).toHaveBeenCalledWith('ИНН уже используется')
    })

    it('does not send anything for a non-administrator', async () => {
      mockCanEdit(false)

      const wrapper = await mountCard()

      await findButton(wrapper, 'Сохранить')?.trigger('click')

      expect(tenantLegalEntityApi.update).not.toHaveBeenCalled()
    })
  })
})
