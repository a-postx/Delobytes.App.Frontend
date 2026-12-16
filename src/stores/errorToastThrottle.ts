import { defineStore } from 'pinia'
import type { ApiError } from '@/types/errors'

/**
 * Предохранитель от шторма уведомлений.
 *
 * Пока задача импорта активна, опрос идёт каждые несколько секунд; без этого ключа недоступный
 * бэкенд давал бы новый toast на каждой итерации. Сбой с тем же кодом, статусом и текстом
 * показывается не чаще раза в минуту.
 */
const ERROR_TOAST_COOLDOWN_MS = 60_000

export const useErrorToastThrottleStore = defineStore('error-toast-throttle', () => {
  const shown = new Map<string, number>()

  function shouldShow(error: ApiError): boolean {
    const key: string = `${error.code}|${error.status}|${error.message}`
    const now: number = Date.now()
    const shownAt: number | undefined = shown.get(key)

    if (shownAt !== undefined && now - shownAt < ERROR_TOAST_COOLDOWN_MS) {
      return false
    }

    for (const [existingKey, timestamp] of shown) {
      if (now - timestamp >= ERROR_TOAST_COOLDOWN_MS) {
        shown.delete(existingKey)
      }
    }

    shown.set(key, now)
    return true
  }

  function reset(): void {
    shown.clear()
  }

  return {
    shouldShow,
    reset,
  }
})