import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { defineStore } from 'pinia'
import { meApi } from '@/services/api'
import { extractErrorMessage } from '@/services/api/errors'
import type { CurrentUser } from '@/types'

export const useSessionStore = defineStore('session', () => {
  const currentUser: Ref<CurrentUser | null> = ref(null)
  const loading: Ref<boolean> = ref(false)
  const error: Ref<string | null> = ref(null)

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
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('currentUser', JSON.stringify(user))
      }
    } catch (e: unknown) {
      if (sequence !== requestSeq) {
        return
      }

      currentUser.value = null
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('currentUser')
      }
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
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('currentUser')
    }
  }

  const role: ComputedRef<string> = computed(() => currentUser.value?.role ?? '')
  const canWrite: ComputedRef<boolean> = computed(() => {
    const currentRole: string = role.value
    return currentRole === 'Administrator' || currentRole === 'Manager'
  })

  return {
    currentUser,
    loading,
    error,
    role,
    canWrite,
    fetchCurrentUser,
    clearCurrentUser,
  }
})