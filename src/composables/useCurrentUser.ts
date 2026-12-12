import { ref, computed } from 'vue'
import type { Ref, ComputedRef } from 'vue'
import { meApi } from '@/services/api'
import type { CurrentUser } from '@/types'

// Singleton state — shared across all useCurrentUser() calls in the same app instance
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
    localStorage.setItem('currentUser', JSON.stringify(user))
  } catch (e: unknown) {
    if (sequence !== requestSeq) {
      return
    }

    currentUser.value = null
    localStorage.removeItem('currentUser')
    const apiError = e as { response?: { data?: { message?: string } } }
    error.value = apiError?.response?.data?.message ?? 'Не удалось загрузить данные пользователя.'
  } finally {
    if (sequence === requestSeq) {
      loading.value = false
    }
  }
}

export function useCurrentUser() {
  const role: ComputedRef<string> = computed(() => currentUser.value?.role ?? '')

  const canWrite: ComputedRef<boolean> = computed(() => {
    const r = role.value
    return r === 'Administrator' || r === 'Manager'
  })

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
    localStorage.removeItem('currentUser')
  }

  return { currentUser, loading, error, role, canWrite, fetchCurrentUser, clearCurrentUser }
}
