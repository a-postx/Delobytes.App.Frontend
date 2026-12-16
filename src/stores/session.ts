import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { defineStore } from 'pinia'
import { meApi } from '@/services/api'
import { extractErrorMessage } from '@/services/api/errors'
import { Permission, roleHasPermission } from '@/utils/permissions'
import type { CurrentUser } from '@/types'

export type CurrentUserPatch = Partial<Pick<CurrentUser, 'tenantName' | 'timeZone'>>

export const useSessionStore = defineStore('session', () => {
  const currentUser: Ref<CurrentUser | null> = ref(null)
  const loading: Ref<boolean> = ref(false)
  const error: Ref<string | null> = ref(null)

  const persistCurrentUser = (user: CurrentUser | null): void => {
    if (typeof window === 'undefined') {
      return
    }

    if (user === null) {
      window.localStorage.removeItem('currentUser')
    } else {
      window.localStorage.setItem('currentUser', JSON.stringify(user))
    }
  }

  /**
   * Запрос, который уже выполняется. Экран и сайдбар просят пользователя одновременно при
   * монтировании, поэтому второй запрос повторил бы первый. `requestSeq` отделяет ответ,
   * устаревший после clearCurrentUser: выйти из аккаунта можно, пока запрос ещё в полёте.
   */
  let inFlight: Promise<void> | null = null
  let requestSeq = 0

  async function loadCurrentUser(sequence: number): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const user: CurrentUser = await meApi.getCurrentUser()

      if (sequence !== requestSeq) {
        return
      }

      currentUser.value = user
      persistCurrentUser(user)
    } catch (e: unknown) {
      if (sequence !== requestSeq) {
        return
      }

      currentUser.value = null
      persistCurrentUser(null)
      error.value = extractErrorMessage(e, 'Не удалось загрузить данные пользователя.')
    } finally {
      if (sequence === requestSeq) {
        loading.value = false
      }
    }
  }

  const fetchCurrentUser = async (): Promise<void> => {
    if (inFlight !== null) {
      await inFlight
      return
    }

    requestSeq += 1
    const sequence: number = requestSeq

    inFlight = loadCurrentUser(sequence).finally(() => {
      if (sequence === requestSeq) {
        inFlight = null
      }
    })

    await inFlight
  }

  const clearCurrentUser = (): void => {
    // Ответ запроса, начатого до выхода, не должен вернуть пользователя обратно.
    requestSeq += 1
    inFlight = null
    currentUser.value = null
    error.value = null
    loading.value = false
    persistCurrentUser(null)
  }

  const patchCurrentUser = (patch: CurrentUserPatch): void => {
    if (currentUser.value === null) {
      return
    }

    const nextUser: CurrentUser = { ...currentUser.value, ...patch }
    currentUser.value = nextUser
    persistCurrentUser(nextUser)
  }

  const role: ComputedRef<string> = computed(() => currentUser.value?.role ?? '')
  const canWrite: ComputedRef<boolean> = computed(() =>
    roleHasPermission(role.value, Permission.ManageProducts),
  )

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
})