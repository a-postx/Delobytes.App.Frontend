<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Check, Search, X } from 'lucide-vue-next'
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxViewport,
} from 'reka-ui'
import { Button } from '@/components/ui/button'
import { suppliersApi } from '@/services/api'
import type { SupplierItem } from '@/services/api'

interface Props {
  /** id выбранного поставщика или пустая строка, пока он не выбран. */
  modelValue: string
  /** Название выбранного поставщика: диалог знает его из строки, даже без загруженной выдачи. */
  selectedName?: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  selectedName: '',
  disabled: false,
})

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
  (event: 'select', supplier: SupplierItem): void
}>()

/**
 * Справочник поставщиков листается страницами на сервере: полный список в память не грузится.
 * Поиск уходит на сервер после паузы, прокрутка дозагружает следующую страницу.
 */
const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300
const SCROLL_THRESHOLD_PX = 48

const results = ref<SupplierItem[]>([])
const searchTerm = ref<string>('')
const open = ref<boolean>(false)
const isLoading = ref<boolean>(false)
const isLoadingMore = ref<boolean>(false)
const hasMore = ref<boolean>(false)
const hasLoadedOnce = ref<boolean>(false)
const loadFailed = ref<boolean>(false)

let page = 1
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
let latestRequestId = 0

const hasSelection = computed<boolean>(() => props.modelValue !== '')

const emptyCatalog = computed<boolean>(
  () => hasLoadedOnce.value && results.value.length === 0 && searchTerm.value === '',
)

/**
 * Подпись выбранного поставщика берётся из диалога, а не из текущей выдачи: выбранная строка
 * могла не попасть в загруженную страницу. Иначе reka-ui подставил бы в поле идентификатор.
 */
const comboboxDisplayValue = (): string => props.selectedName

const loadPage = async (targetPage: number, term: string, append: boolean): Promise<void> => {
  const requestId = ++latestRequestId
  if (append) {
    isLoadingMore.value = true
  } else {
    isLoading.value = true
  }
  loadFailed.value = false

  try {
    const response = await suppliersApi.getAll({
      isActive: true,
      search: term.trim() || undefined,
      page: targetPage,
      pageSize: PAGE_SIZE,
      sortBy: 'name',
      sortDir: 'asc',
    })
    if (requestId !== latestRequestId) {
      return
    }

    results.value = append ? [...results.value, ...response.items] : response.items
    page = targetPage
    const total = response.totalCount ?? response.items.length
    hasMore.value = page * PAGE_SIZE < total
    hasLoadedOnce.value = true
  } catch {
    if (requestId === latestRequestId) {
      loadFailed.value = true
    }
  } finally {
    if (requestId === latestRequestId) {
      isLoading.value = false
      isLoadingMore.value = false
    }
  }
}

const handleOpenChange = (value: boolean): void => {
  open.value = value
  if (value && results.value.length === 0 && !isLoading.value) {
    void loadPage(1, searchTerm.value, false)
  }
  if (!value) {
    resetSearchTerm()
  }
}

/**
 * Сервер ищет только по тому, что пользователь ввёл сам.
 *
 * reka-ui при выборе строки сбрасывает свой searchTerm в текст выбранного элемента и сообщает
 * об этом через `update:model-value`. Если кормить этим значением поиск, после выбора уходил бы
 * лишний запрос `search=<полное имя>` — хотя нужный поставщик уже найден и лежит в списке.
 * Поэтому запрос запускает нативное событие ввода: программная подстановка его не порождает.
 */
const handleNativeInput = (event: Event): void => {
  const target = event.target as HTMLInputElement | null
  searchTerm.value = target?.value ?? ''
}

const handleSelect = (supplier: SupplierItem): void => {
  emit('update:modelValue', supplier.id)
  emit('select', supplier)
  resetSearchTerm()
}

const clearSelection = (): void => {
  emit('update:modelValue', '')
}

const handleScroll = (event: Event): void => {
  if (!hasMore.value || isLoading.value || isLoadingMore.value) {
    return
  }

  const viewport = event.target as HTMLElement
  const distanceToBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
  if (distanceToBottom <= SCROLL_THRESHOLD_PX) {
    void loadPage(page + 1, searchTerm.value, true)
  }
}

const retry = (): void => {
  void loadPage(1, searchTerm.value, false)
}

const cancelPendingSearch = (): void => {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
}

const resetSearchTerm = (): void => {
  cancelPendingSearch()
  searchTerm.value = ''
}

watch(searchTerm, (value: string) => {
  cancelPendingSearch()

  // Закрытый попап не ищет: значение меняет сам reka при выборе строки, и списку оно уже не нужно.
  if (!open.value) {
    return
  }

  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    if (!open.value) {
      return
    }
    void loadPage(1, value, false)
  }, SEARCH_DEBOUNCE_MS)
})

onUnmounted(() => {
  cancelPendingSearch()
})

const optionClass = 'flex items-center gap-3 px-3 py-2 text-sm rounded-md cursor-pointer select-none outline-none data-[highlighted]:bg-muted data-[state=checked]:bg-muted'
</script>

<template>
  <ComboboxRoot
    :model-value="modelValue"
    :open="open"
    :ignore-filter="true"
    :open-on-focus="true"
    :reset-search-term-on-select="true"
    :disabled="disabled"
    @update:open="handleOpenChange"
  >
    <ComboboxAnchor
      class="relative flex min-h-[36px] w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-transparent shadow-sm focus-within:ring-1 focus-within:ring-ring"
      :class="disabled ? 'opacity-60' : ''"
    >
      <!-- Карточка выбранного поставщика: одна строка, чтобы поле не раздувало диалог -->
      <template v-if="hasSelection">
        <div class="flex min-w-0 flex-1 items-center px-3 py-1.5">
          <span class="truncate text-sm font-medium leading-tight">
            {{ selectedName || 'Поставщик выбран' }}
          </span>
        </div>
        <button
          v-if="!disabled"
          type="button"
          class="mr-2 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Очистить выбор"
          aria-label="Очистить выбор"
          @click.stop="clearSelection"
        >
          <X class="size-3.5" />
        </button>
        <ComboboxInput
          :model-value="searchTerm"
          :display-value="comboboxDisplayValue"
          :disabled="disabled"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @input="handleNativeInput"
        />
      </template>

      <!-- Поиск, пока поставщик не выбран -->
      <template v-else>
        <Search class="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
        <ComboboxInput
          :model-value="searchTerm"
          :display-value="comboboxDisplayValue"
          :disabled="disabled"
          placeholder="Поиск поставщика по названию или ИНН"
          class="h-9 w-full bg-transparent pl-9 pr-3 text-sm outline-none placeholder:opacity-50 disabled:cursor-not-allowed"
          @input="handleNativeInput"
        />
      </template>
    </ComboboxAnchor>

    <ComboboxPortal>
      <ComboboxContent
        position="popper"
        side="bottom"
        :side-offset="4"
        class="z-[120] w-[var(--reka-combobox-trigger-width)] min-w-[280px] rounded-md border border-border bg-popover p-1 shadow-lg"
      >
        <ComboboxViewport
          class="max-h-[280px]"
          @scroll="handleScroll"
        >
          <div
            v-if="isLoading"
            class="flex flex-col gap-2 p-2"
          >
            <div
              v-for="n in 3"
              :key="n"
              class="h-10 w-full animate-pulse rounded-md bg-muted"
            />
          </div>

          <div
            v-else-if="loadFailed"
            class="flex flex-col items-start gap-2 p-3"
          >
            <p class="text-xs text-destructive">
              Не удалось загрузить поставщиков
            </p>
            <Button
              variant="outline"
              size="sm"
              @click="retry"
            >
              Повторить
            </Button>
          </div>

          <template v-else>
            <ComboboxItem
              v-for="supplier in results"
              :key="supplier.id"
              :value="supplier.id"
              :text-value="supplier.name"
              :class="optionClass"
              @select="handleSelect(supplier)"
            >
              <span class="min-w-0 flex-1 truncate text-sm">{{ supplier.name }}</span>
              <span class="shrink-0 text-xs text-muted-foreground tabular-nums">
                ИНН {{ supplier.inn }}
              </span>
              <Check
                v-if="supplier.id === modelValue"
                class="size-4 shrink-0 text-primary"
              />
            </ComboboxItem>

            <ComboboxEmpty
              v-if="!emptyCatalog"
              class="px-3 py-4 text-center text-sm text-muted-foreground"
            >
              Ничего не найдено
            </ComboboxEmpty>

            <p
              v-if="emptyCatalog"
              class="px-3 py-4 text-center text-xs text-muted-foreground"
            >
              В справочнике нет активных поставщиков.
              <RouterLink
                to="/catalogs/suppliers"
                class="text-primary hover:underline"
              >
                Перейти в контрагенты
              </RouterLink>
            </p>
            <p
              v-else-if="isLoadingMore"
              class="py-2 text-center text-xs text-muted-foreground"
            >
              Загрузка…
            </p>
            <p
              v-else-if="hasMore"
              class="py-2 text-center text-xs text-muted-foreground"
            >
              Прокрутите вниз для загрузки
            </p>
          </template>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>
