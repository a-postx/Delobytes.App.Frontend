import { storeToRefs } from 'pinia'
import type { ComputedRef, Ref } from 'vue'
import type { CurrentUser } from '@/types'
import { useSessionStore } from '@/stores/session'
import type { CurrentUserPatch } from '@/stores/session'
import { useOrdersStore } from '@/stores/orders'
import { useChannelsStore } from '@/stores/channels'
import { useErrorToastThrottleStore } from '@/stores/errorToastThrottle'

export function useCurrentUser(): {
  currentUser: Ref<CurrentUser | null>
  loading: Ref<boolean>
  error: Ref<string | null>
  role: ComputedRef<string>
  canWrite: ComputedRef<boolean>
  fetchCurrentUser: () => Promise<void>
  clearCurrentUser: () => void
  patchCurrentUser: (patch: CurrentUserPatch) => void
} {
  const session = useSessionStore()
  const { currentUser, loading, error, role, canWrite } = storeToRefs(session)

  const fetchCurrentUser = async (): Promise<void> => {
    const previousTenantId: string | undefined = currentUser.value?.tenantId
    await session.fetchCurrentUser()
    const nextTenantId: string | undefined = currentUser.value?.tenantId

    if (previousTenantId !== undefined && previousTenantId !== nextTenantId) {
      useOrdersStore().clearAll()
      useChannelsStore().clearChannelsCache()
      useErrorToastThrottleStore().reset()
    }
  }

  const clearCurrentUser = (): void => {
    session.clearCurrentUser()
    useOrdersStore().clearAll()
    useChannelsStore().clearChannelsCache()
    useErrorToastThrottleStore().reset()
  }

  const patchCurrentUser = (patch: CurrentUserPatch): void => {
    session.patchCurrentUser(patch)
  }

  return {
    currentUser,
    loading,
    error,
    role,
    canWrite,
    fetchCurrentUser,
    clearCurrentUser,
    patchCurrentUser,
  }
}