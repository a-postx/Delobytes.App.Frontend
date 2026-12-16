import { createApp } from 'vue'
import type { App as VueApp } from 'vue'
import { createPinia } from 'pinia'
import { toast } from 'vue-sonner'
import App from './App.vue'
import router from './router'
import './assets/styles/main.css'

const UNEXPECTED_ERROR_MESSAGE = 'Произошла непредвиденная ошибка. Попробуйте обновить страницу.'
const UNEXPECTED_ERROR_TOAST_ID = 'unexpected-error'

const reportUnexpectedError = (source: string, error: unknown): void => {
  console.error(`[app] ${source}:`, error)
  // Один и тот же id обновляет существующий тост вместо стека при серии ошибок.
  toast.error(UNEXPECTED_ERROR_MESSAGE, { id: UNEXPECTED_ERROR_TOAST_ID })
}

const app: VueApp = createApp(App)
const pinia = createPinia()

app.use(pinia)

/**
 * Последний рубеж: ошибки вне дерева компонентов не должны оставлять пользователя
 * без объяснения — показываем уведомление, не давая тостам спамить при серии сбоев.
 */
app.config.errorHandler = (error: unknown, _instance, info: string): void => {
  reportUnexpectedError(`Необработанная ошибка (${info})`, error)
}

window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent): void => {
  reportUnexpectedError('Необработанный reject', event.reason)
})

app.use(router)
app.mount('#app')

/**
 * Страховка для развёрнутого приложения: после выката новой версии хэши ассетов
 * меняются, и переход на лениво загруженный маршрут пытается скачать чанк,
 * которого больше нет. Единственный рабочий выход — перезагрузить страницу.
 */
router.onError((error: Error): void => {
  const isChunkLoadError: boolean =
    /dynamically imported module|Importing a module script failed|Loading chunk \d+ failed/i.test(
      error.message,
    )

  if (isChunkLoadError) {
    console.error('[router] Не удалось загрузить чанк, перезагружаем страницу:', error.message)
    window.location.reload()
  }
})
