import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import TenantSettingsView from '@/views/TenantSettingsView.vue'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { tenantApi } from '@/services/api'

vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: vi.fn(),
}))

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual<typeof import('@/services/api')>()

  return {
    ...actual,
    tenantApi: {
      updateTenantName: vi.fn(),
    },
  }
})

vi.mock('vue-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

/** Первая карточка страницы — «Главное», её кнопка идёт первой в DOM. */
const findSaveButton = (wrapper: VueWrapper) =>
  wrapper.findAll('button').find((button) => button.text() === 'Сохранить')

describe('TenantSettingsView', () => {
  const mockFetchCurrentUser = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders page title and description', () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { value: null },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    
    expect(wrapper.text()).toContain('Настройки пространства')
  })

  it('displays create tenant card when user is Administrator', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'admin@test.com',
          displayName: 'Admin User',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'Administrator',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()
    
    expect(wrapper.text()).toContain('Новое')
    expect(wrapper.text()).toContain('Вы можете создать дополнительное')
  })

  it('hides create tenant card when user is Manager', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'manager@test.com',
          displayName: 'Manager User',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'Manager',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()
    
    expect(wrapper.text()).not.toContain('Новое')
  })

  it('hides create tenant card when user is ReadOnly', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'readonly@test.com',
          displayName: 'ReadOnly User',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'ReadOnly',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()
    
    expect(wrapper.text()).not.toContain('Новое')
  })

  it('displays tenant ID in readonly input', async () => {
    const tenantId = '550e8400-e29b-41d4-a716-446655440000'
    
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'user@test.com',
          displayName: 'User',
          tenantId: tenantId,
          tenantName: 'Company A',
          role: 'Manager',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()
    
    const tenantIdInput = wrapper.find('#tenant-id')
    expect(tenantIdInput.attributes('readonly')).toBeDefined()
    expect(tenantIdInput.element.value).toBe(tenantId)
  })

  it('fetches current user on mount when not loaded', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { value: null },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    mount(TenantSettingsView)
    await nextTick()
    
    expect(mockFetchCurrentUser).toHaveBeenCalled()
  })

  it('does not fetch current user on mount when already loaded', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'user@test.com',
          displayName: 'User',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'Manager',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    mount(TenantSettingsView)
    await nextTick()
    
    expect(mockFetchCurrentUser).not.toHaveBeenCalled()
  })

  it('saves the tenant name with the header button', async () => {
    const mockUpdateTenantName = vi.mocked(tenantApi.updateTenantName)
    const mockPatchCurrentUser = vi.fn()
    mockUpdateTenantName.mockResolvedValue({
      tenantId: 'tenant-1',
      name: 'Updated Company',
    })

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'admin@test.com',
          displayName: 'Admin',
          tenantId: 'tenant-1',
          tenantName: 'Original Company',
          role: 'Administrator',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: mockPatchCurrentUser,
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()

    await wrapper.find('#tenant-name').setValue('Updated Company')
    await flushPromises()

    const saveButton = findSaveButton(wrapper)
    expect(saveButton!.attributes('disabled')).toBeUndefined()

    await saveButton!.trigger('click')
    await flushPromises()

    expect(mockUpdateTenantName).toHaveBeenCalledWith('Updated Company')
    expect(mockPatchCurrentUser).toHaveBeenCalledWith({ tenantName: 'Updated Company' })
  })

  it('keeps the save button disabled while the name is unchanged', async () => {
    const mockUpdateTenantName = vi.mocked(tenantApi.updateTenantName)

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'admin@test.com',
          displayName: 'Admin',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'Administrator',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()

    expect(findSaveButton(wrapper)!.attributes('disabled')).toBeDefined()
    expect(mockUpdateTenantName).not.toHaveBeenCalled()
  })

  it('keeps the save button disabled for an empty name', async () => {
    const mockUpdateTenantName = vi.mocked(tenantApi.updateTenantName)

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: {
        value: {
          userId: '123',
          email: 'admin@test.com',
          displayName: 'Admin',
          tenantId: 'tenant-1',
          tenantName: 'Company A',
          role: 'Administrator',
          tenants: [],
        },
      },
      loading: { value: false },
      error: { value: null },
      fetchCurrentUser: mockFetchCurrentUser,
      clearCurrentUser: vi.fn(),
      patchCurrentUser: vi.fn(),
    } as any)

    const wrapper = mount(TenantSettingsView)
    await nextTick()

    await wrapper.find('#tenant-name').setValue('   ')
    await nextTick()

    expect(findSaveButton(wrapper)!.attributes('disabled')).toBeDefined()
    expect(mockUpdateTenantName).not.toHaveBeenCalled()
  })
})
