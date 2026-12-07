import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('@/services/api', () => ({ integrationsApi: { connectChannel: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
import { integrationsApi } from '@/services/api'
import { toast } from 'vue-sonner'
import CreateConnectionDialog from '@/components/features/CreateConnectionDialog.vue'

const connectApi = integrationsApi.connectChannel as ReturnType<typeof vi.fn>
const toastError = toast.error as ReturnType<typeof vi.fn>
const toastSuccess = toast.success as ReturnType<typeof vi.fn>

const globalStubs = {
  DialogRoot: { name: 'DialogRoot', props: ['open'], emits: ['update:open'], template: '<div><slot /></div>' },
  DialogPortal: { template: '<div><slot /></div>' },
  DialogOverlay: { template: '<div />' },
  DialogContent: { template: '<div><slot /></div>' },
  DialogTitle: { template: '<h2><slot /></h2>' },
  DialogDescription: { template: '<p><slot /></p>' },
  DialogClose: { emits: ['click'], template: '<button type="button" @click="$emit(\'click\')"><slot /></button>' },
  Spinner: { template: '<span class="spinner" />' },
  Button: { props: ['disabled', 'variant', 'type'], emits: ['click'], template: '<button :type="type || \'button\'" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' },
  Input: { props: ['id', 'modelValue', 'type', 'disabled', 'minlength', 'required', 'placeholder'], emits: ['update:modelValue'], template: '<input :id="id" :type="type" :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
  Label: { props: ['for'], template: '<label :for="$props.for"><slot /></label>' },
}

function factory(props: Record<string, unknown> = {}) {
  return mount(CreateConnectionDialog, {
    props: {
      templateCode: 'wildberries',
      templateDisplayName: 'Wildberries',
      modelValue: true,
      ...props,
    },
    global: { stubs: globalStubs },
  })
}

describe('CreateConnectionDialog — карточка каталога вместо канала', () => {
  beforeEach(() => vi.clearAllMocks())

  it('показывает название маркетплейса и поле API-ключа', () => {
    const wrapper = factory()

    expect(wrapper.text()).toContain('Wildberries')
    expect(wrapper.find('#conn-api-key').exists()).toBe(true)
  })

  it('не требует заранее созданного канала', () => {
    const wrapper = factory({ templateCode: 'ozon', templateDisplayName: 'Ozon' })

    expect(wrapper.text()).toContain('Ozon')
    expect(wrapper.find('#conn-seller-id').exists()).toBe(true)
  })

  it('показывает Client ID и API-секрет только для Ozon', () => {
    const wildberries = factory()
    expect(wildberries.find('#conn-seller-id').exists()).toBe(false)
    expect(wildberries.find('#conn-api-secret').exists()).toBe(false)

    const ozon = factory({ templateCode: 'ozon', templateDisplayName: 'Ozon' })
    expect(ozon.find('#conn-seller-id').exists()).toBe(true)
    expect(ozon.find('#conn-api-secret').exists()).toBe(true)
  })

  it('предупреждает об истечении токена вместо обещания мгновенного подключения', () => {
    const wrapper = factory()

    expect(wrapper.text()).toContain('Если позже токен устареет, потребуется обновить подключение.')
    expect(wrapper.text()).not.toContain('Ключ проверяется сразу')
  })
})

describe('CreateConnectionDialog — клиентская валидация', () => {
  beforeEach(() => vi.clearAllMocks())

  it('не отправляет пустой или слишком короткий API-ключ', async () => {
    const wrapper = factory()

    await wrapper.find('form').trigger('submit')
    await wrapper.find('#conn-api-key').setValue('short')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toastError).toHaveBeenCalled()
    expect(connectApi).not.toHaveBeenCalled()
  })

  it('требует Client ID для Ozon', async () => {
    const wrapper = factory({ templateCode: 'ozon', templateDisplayName: 'Ozon' })

    await wrapper.find('#conn-api-key').setValue('validApiKey123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Client ID'))
    expect(connectApi).not.toHaveBeenCalled()
  })
})

describe('CreateConnectionDialog — отправка', () => {
  beforeEach(() => vi.clearAllMocks())

  it('отправляет только код шаблона и ключ для Wildberries', async () => {
    connectApi.mockResolvedValue({ connectionId: 'conn-1', channelId: 'channel-1', state: 'Provisioning' })
    const wrapper = factory()

    await wrapper.find('#conn-api-key').setValue('validApiKey123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(connectApi).toHaveBeenCalledWith('wildberries', { apiKey: 'validApiKey123456' })
    expect(wrapper.emitted('connected')).toEqual([['wildberries']])
    expect(toastSuccess).toHaveBeenCalledWith('Ключ принят, подключаем канал')
  })

  it('добавляет sellerId и secret для Ozon', async () => {
    connectApi.mockResolvedValue({ connectionId: 'conn-1', channelId: 'channel-1', state: 'Provisioning' })
    const wrapper = factory({ templateCode: 'ozon', templateDisplayName: 'Ozon' })

    await wrapper.find('#conn-api-key').setValue('validApiKey123456')
    await wrapper.find('#conn-seller-id').setValue('98765')
    await wrapper.find('#conn-api-secret').setValue('secretValue123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(connectApi).toHaveBeenCalledWith('ozon', {
      apiKey: 'validApiKey123456',
      apiSecret: 'secretValue123',
      settings: { sellerId: '98765' },
    })
  })

  it('показывает серверную причину отказа под полем ключа', async () => {
    connectApi.mockRejectedValue({ message: 'Неверный ключ Wildberries' })
    const wrapper = factory()

    await wrapper.find('#conn-api-key').setValue('validApiKey123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Неверный ключ Wildberries')
    expect(wrapper.emitted('connected')).toBeUndefined()
  })

  it('показывает тост при сетевой ошибке', async () => {
    connectApi.mockRejectedValue(new Error('Network Error'))
    const wrapper = factory()

    await wrapper.find('#conn-api-key').setValue('validApiKey123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith('Сетевая ошибка, попробуйте позже')
  })
})

describe('CreateConnectionDialog — обновление ключа известного кабинета', () => {
  beforeEach(() => vi.clearAllMocks())

  it('не спрашивает Client ID повторно и показывает сохранённый кабинет', () => {
    const wrapper = factory({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
      existingClientId: '123456',
    })

    expect(wrapper.text()).toContain('Client ID 123456')
    expect(wrapper.find('#conn-seller-id').exists()).toBe(false)
    expect(wrapper.text()).toContain('Обновить ключ')
  })

  it('отправляет только новый ключ, оставляя кабинет на бэкенде', async () => {
    connectApi.mockResolvedValue({ connectionId: 'conn-1', channelId: 'channel-1', state: 'Provisioning' })
    const wrapper = factory({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
      existingClientId: '123456',
    })

    await wrapper.find('#conn-api-key').setValue('freshApiKey12345')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(connectApi).toHaveBeenCalledWith('ozon', { apiKey: 'freshApiKey12345' })
    expect(toastSuccess).toHaveBeenCalledWith('Ключ принят, подключение обновляется')
  })

  it('«Другой кабинет» раскрывает поле и отправляет его вместе с ключом', async () => {
    connectApi.mockResolvedValue({ connectionId: 'conn-1', channelId: 'channel-1', state: 'Provisioning' })
    const wrapper = factory({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
      existingClientId: '123456',
    })

    const switchCabinet = wrapper.findAll('button').find(button => button.text() === 'Другой кабинет')
    expect(switchCabinet).toBeTruthy()
    await switchCabinet!.trigger('click')

    expect(wrapper.find('#conn-seller-id').exists()).toBe(true)

    await wrapper.find('#conn-seller-id').setValue('654321')
    await wrapper.find('#conn-api-key').setValue('freshApiKey12345')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(connectApi).toHaveBeenCalledWith('ozon', {
      apiKey: 'freshApiKey12345',
      settings: { sellerId: '654321' },
    })
  })

  it('не отправляет раскрытый, но пустой Client ID', async () => {
    const wrapper = factory({
      templateCode: 'ozon',
      templateDisplayName: 'Ozon',
      existingClientId: '123456',
    })

    const switchCabinet = wrapper.findAll('button').find(button => button.text() === 'Другой кабинет')
    await switchCabinet!.trigger('click')

    await wrapper.find('#conn-seller-id').setValue('')
    await wrapper.find('#conn-api-key').setValue('freshApiKey12345')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Client ID'))
    expect(connectApi).not.toHaveBeenCalled()
  })
})
