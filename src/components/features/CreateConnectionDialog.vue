<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { integrationsApi } from '@/services/api'
import { toast } from 'vue-sonner'

const props = defineProps<{
  modelValue: boolean
  // Карточка каталога — это маркетплейс: канал создаётся на бэкенде при первом подключении,
  // поэтому диалог больше не требует заранее созданного channelId.
  templateCode: string
  templateDisplayName: string
  // Сохранённый Client ID подключения: его наличие означает сценарий «обновить ключ», где
  // кабинет уже известен и второй раз спрашивать его не нужно.
  existingClientId?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'connected': [templateCode: string]
}>()

const apiKey = ref<string>('')
const sellerId = ref<string>('')
const apiSecret = ref<string>('')
const apiKeyError = ref<string>('')
const isSubmitting = ref<boolean>(false)
const isClientIdEditable = ref<boolean>(false)

const isUpdate = computed<boolean>(() => Boolean(props.existingClientId))

// Кабинет известен и не менялся: полей меньше, пользователь вводит только ключ.
const showsClientIdSummary = computed<boolean>(() =>
  props.templateCode === 'ozon' && isUpdate.value && !isClientIdEditable.value,
)

const showsClientIdInput = computed<boolean>(() =>
  props.templateCode === 'ozon' && !showsClientIdSummary.value,
)

const editClientId = (): void => {
  isClientIdEditable.value = true
}

const resetState = (): void => {
  apiKey.value = ''
  sellerId.value = ''
  apiSecret.value = ''
  apiKeyError.value = ''
  isSubmitting.value = false
  isClientIdEditable.value = false
}

const handleOpenChange = (open: boolean): void => {
  emit('update:modelValue', open)
  if (!open) {
    resetState()
  }
}

// Сценарий «обновить ключ» открывается уже с известным кабинетом: подставляем сохранённый
// Client ID, чтобы пользователь видел, к какому кабинету привяжется новый ключ.
watch(
  () => props.modelValue,
  (open: boolean): void => {
    if (open && props.templateCode === 'ozon') {
      sellerId.value = props.existingClientId ?? ''
    }
  },
  { immediate: true },
)

const handleSubmit = async (): Promise<void> => {
  apiKeyError.value = ''

  const trimmedApiKey = apiKey.value.trim()
  if (trimmedApiKey.length === 0 || trimmedApiKey.length < 10) {
    toast.error('API-ключ обязателен и должен содержать не менее 10 символов')
    return
  }

  if (props.templateCode === 'ozon' && sellerId.value.trim().length === 0) {
    toast.error('Поле Client ID обязательно для заполнения')
    return
  }

  // Client ID отправляется, только когда пользователь его задаёт: в сценарии обновления
  // бэкенд подставляет сохранённый кабинет сам, и присланное второпях значение его не затрёт.
  const sendsClientId = props.templateCode === 'ozon' && showsClientIdInput.value

  isSubmitting.value = true

  try {
    await integrationsApi.connectChannel(props.templateCode, {
      apiKey: trimmedApiKey,
      ...(props.templateCode === 'ozon' && {
        apiSecret: apiSecret.value.trim() || undefined,
      }),
      ...(sendsClientId && {
        settings: { sellerId: sellerId.value.trim() },
      }),
    })

    // Канал создаётся асинхронно: страница сама дождётся состояния Connected.
    toast.success(isUpdate.value ? 'Ключ принят, подключение обновляется' : 'Ключ принят, подключаем канал')
    emit('connected', props.templateCode)
    handleOpenChange(false)
  } catch (error: unknown) {
    const typedError = error as { message?: string; response?: { status?: number } }

    // The service layer rejects with plain { message } objects; a real Error is a transport failure
    // and belongs in a toast, not under the field.
    if (!(error instanceof Error) && typedError.message) {
      apiKeyError.value = typedError.message
      return
    }

    toast.error('Сетевая ошибка, попробуйте позже')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <DialogRoot
    :open="props.modelValue"
    @update:open="handleOpenChange"
  >
    <DialogPortal>
      <DialogOverlay class="data-[state=open]:animate-overlayShow fixed inset-0 z-30 bg-black/80" />
      <DialogContent
        class="data-[state=open]:animate-contentShow bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[85vh] w-[90vw] max-w-[500px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]"
      >
        <DialogTitle class="text-foreground m-0 text-lg font-semibold">
          {{ isUpdate ? `Обновить ключ «${props.templateDisplayName}»` : `Подключить «${props.templateDisplayName}»` }}
        </DialogTitle>
        <DialogDescription class="text-muted-foreground mt-2 mb-4 text-sm leading-normal">
          <template v-if="isUpdate">
            Ключ заменится у текущего подключения: канал, товары и история останутся на месте.
          </template>
          <template v-else>
            Введите данные API {{ props.templateDisplayName }}. Если позже токен устареет, потребуется обновить подключение.
          </template>
        </DialogDescription>

        <form @submit.prevent="handleSubmit">
          <div class="space-y-4">
            <!-- Client ID (ozon only): в сценарии обновления кабинет известен -->
            <div
              v-if="props.templateCode === 'ozon'"
              class="space-y-2"
            >
              <div
                v-if="showsClientIdSummary"
                class="flex items-end justify-between gap-3"
              >
                <div class="flex flex-col gap-0.5">
                  <span class="text-xs text-muted-foreground">Кабинет</span>
                  <span class="text-sm font-medium">Client ID {{ props.existingClientId }}</span>
                </div>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  :disabled="isSubmitting"
                  @click="editClientId"
                >
                  Другой кабинет
                </Button>
              </div>

              <template v-else>
                <Label for="conn-seller-id">Client ID</Label>
                <Input
                  id="conn-seller-id"
                  v-model="sellerId"
                  type="text"
                  placeholder=""
                  :disabled="isSubmitting"
                  required
                />
                <p class="text-xs text-muted-foreground">
                  Укажите Client ID кабинета, для которого выпущен ключ.
                </p>
              </template>
            </div>

            <!-- API Key -->
            <div class="space-y-2">
              <Label for="conn-api-key">API-ключ</Label>
              <Input
                id="conn-api-key"
                v-model="apiKey"
                type="password"
                placeholder=""
                minlength="10"
                :disabled="isSubmitting"
                required
              />
              <p
                v-if="apiKeyError"
                class="text-sm text-destructive mt-1"
              >
                {{ apiKeyError }}
              </p>
            </div>

            <!-- API Secret (ozon only, optional) -->
            <div
              v-if="props.templateCode === 'ozon'"
              class="space-y-2"
            >
              <Label for="conn-api-secret">API-секрет <span class="text-muted-foreground">(необязательно)</span></Label>
              <Input
                id="conn-api-secret"
                v-model="apiSecret"
                type="password"
                placeholder=""
                :disabled="isSubmitting"
              />
            </div>

            <div class="flex justify-end gap-3 mt-6">
              <DialogClose as-child>
                <Button
                  type="button"
                  variant="outline"
                  :disabled="isSubmitting"
                >
                  Отмена
                </Button>
              </DialogClose>
              <Button
                type="submit"
                :disabled="isSubmitting"
              >
                <Spinner
                  v-if="isSubmitting"
                  size="sm"
                  class="mr-2"
                />
                {{ isSubmitting ? 'Проверяем ключ...' : (isUpdate ? 'Обновить ключ' : 'Подключить') }}
              </Button>
            </div>
          </div>
        </form>

        <DialogClose
          class="text-muted-foreground hover:text-foreground hover:bg-secondary absolute top-4 right-4 inline-flex h-6 w-6 appearance-none items-center justify-center rounded-xs focus:ring-ring focus:ring-2 focus:outline-none transition-colors"
          aria-label="Закрыть"
        >
          <X class="size-4" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
