<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { Pencil } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    title: string
    disabled?: boolean
    // lg — заголовок карточки, sm — второстепенная строка внутри неё.
    size?: 'lg' | 'sm'
  }>(),
  {
    size: 'lg',
  },
)

const emit = defineEmits<{
  save: [newTitle: string]
}>()

const isEditing = ref<boolean>(false)
const editValue = ref<string>(props.title)
const inputRef = ref<HTMLInputElement | null>(null)

const textClass = computed<string>(() =>
  props.size === 'sm' ? 'text-sm font-semibold' : 'text-lg font-semibold',
)

const inputClass = computed<string>(() =>
  props.size === 'sm' ? 'text-sm font-semibold' : 'text-xl font-semibold',
)

watch(() => props.title, (newTitle) => {
  if (!isEditing.value) {
    editValue.value = newTitle
  }
})

const startEdit = async (): Promise<void> => {
  if (props.disabled) {
    return
  }
  isEditing.value = true
  editValue.value = props.title
  await nextTick()
  inputRef.value?.focus()
  inputRef.value?.select()
}

const save = (): void => {
  const trimmed = editValue.value.trim()
  if (trimmed.length === 0) {
    cancel()
    return
  }
  if (trimmed !== props.title) {
    emit('save', trimmed)
  }
  isEditing.value = false
}

const cancel = (): void => {
  editValue.value = props.title
  isEditing.value = false
}

const handleKeydown = (e: KeyboardEvent): void => {
  if (e.key === 'Enter') {
    e.preventDefault()
    save()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancel()
  }
}
</script>

<template>
  <div
    v-if="isEditing"
    class="relative min-w-0"
  >
    <input
      ref="inputRef"
      v-model="editValue"
      type="text"
      :class="['w-full bg-transparent outline-none border-b border-input focus:border-ring', inputClass]"
      @blur="save"
      @keydown="handleKeydown"
    >
  </div>
  <button
    v-else
    type="button"
    class="group flex min-w-0 items-center gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    :class="{ 'opacity-50 cursor-not-allowed': props.disabled }"
    :disabled="props.disabled"
    :title="props.disabled ? undefined : 'Переименовать подключение'"
    @click="startEdit"
  >
    <span
      class="truncate"
      :class="textClass"
    >{{ props.title }}</span>
    <Pencil
      v-if="!props.disabled"
      class="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    />
  </button>
</template>
