<script setup lang="ts">
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { ChevronLeft, ChevronRight, Plus, X, ZoomIn, ImageOff, Images } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { MAX_PRODUCT_PHOTOS, PHOTO_ACCEPT_ATTRIBUTE } from '@/utils/productPhotos'
import type { ProductPhoto } from '@/types/products'

interface Props {
  photos: ProductPhoto[]
  maxVisibleTiles?: number
  editable?: boolean
  busy?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxVisibleTiles: 5,
  editable: false,
  busy: false,
})

const emit = defineEmits<{
  'files-selected': [files: File[]]
  'remove': [groupId: string]
  'reorder': [groupIds: string[]]
}>()

const fileInputEl = ref<HTMLInputElement | null>(null)

const lightboxOpen = ref<boolean>(false)
const activeIndex = ref<number>(0)
const loadErrors = ref<Set<string>>(new Set())
const lightboxEl = ref<HTMLElement | null>(null)
const thumbnailStripEl = ref<HTMLElement | null>(null)

const dragStartGroupId = ref<string | null>(null)
const dragTargetGroupId = ref<string | null>(null)
const dragGhost = ref<{ photo: ProductPhoto; x: number; y: number; width: number; height: number } | null>(null)

const sortedPhotos = computed<ProductPhoto[]>(() =>
  props.photos
    .filter(p => p.sizeVariant === 'large')
    .sort((a, b) => a.displayOrder - b.displayOrder)
)

const thumbnailByGroupId = computed<Map<string, ProductPhoto>>(() => {
  const thumbnails = new Map<string, ProductPhoto>()

  for (const photo of props.photos) {
    if (photo.sizeVariant === 'thumbnail') {
      thumbnails.set(photo.groupId, photo)
    }
  }

  return thumbnails
})

const thumbnailPhoto = (photo: ProductPhoto): ProductPhoto =>
  thumbnailByGroupId.value.get(photo.groupId) ?? photo

const originalGroupIds = computed<string[]>(() => sortedPhotos.value.map(photo => photo.groupId))

const largePhotos = computed<ProductPhoto[]>(() => {
  const list = [...sortedPhotos.value]
  const draggedId = dragStartGroupId.value
  const targetId = dragTargetGroupId.value

  if (!draggedId || !targetId || draggedId === targetId) {
    return list
  }

  const from = list.findIndex(photo => photo.groupId === draggedId)
  const to = list.findIndex(photo => photo.groupId === targetId)

  if (from < 0 || to < 0 || from === to) {
    return list
  }

  const [dragged] = list.splice(from, 1)
  list.splice(to, 0, dragged)

  return list
})

const dragGhostStyle = computed<Record<string, string>>(() => {
  if (!dragGhost.value) {
    return {} as Record<string, string>
  }

  return {
    left: `${dragGhost.value.x}px`,
    top: `${dragGhost.value.y}px`,
    width: `${dragGhost.value.width}px`,
    height: `${dragGhost.value.height}px`,
  }
})

const mainPhoto = computed<ProductPhoto | null>(() => largePhotos.value[0] ?? null)

const visibleRestPhotos = computed<ProductPhoto[]>(() => {
  const rest = largePhotos.value.slice(1)

  if (props.editable) {
    return rest
  }

  return rest.slice(0, props.maxVisibleTiles)
})

const remainingCount = computed<number>(() => {
  if (props.editable) {
    return 0
  }

  const rest = largePhotos.value.slice(1)
  return Math.max(0, rest.length - props.maxVisibleTiles)
})

const openLightbox = (index: number): void => {
  activeIndex.value = index
  lightboxOpen.value = true
  void nextTick(() => {
    lightboxEl.value?.focus()
    scrollThumbnailIntoView(index)
  })
}

const closeLightbox = (): void => {
  lightboxOpen.value = false
}

const prev = (): void => {
  activeIndex.value = (activeIndex.value - 1 + largePhotos.value.length) % largePhotos.value.length
  void nextTick(() => scrollThumbnailIntoView(activeIndex.value))
}

const next = (): void => {
  activeIndex.value = (activeIndex.value + 1) % largePhotos.value.length
  void nextTick(() => scrollThumbnailIntoView(activeIndex.value))
}

const scrollThumbnailIntoView = (index: number): void => {
  if (!thumbnailStripEl.value) {
    return
  }

  const thumbButton: HTMLElement | null = thumbnailStripEl.value.querySelector(
    `[data-thumb-index="${index}"]`
  )

  if (thumbButton) {
    thumbButton.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }
}

const onLightboxKeydown = (e: KeyboardEvent): void => {
  if (e.key === 'ArrowLeft') { e.preventDefault(); prev() }
  if (e.key === 'ArrowRight') { e.preventDefault(); next() }
  if (e.key === 'Escape') { e.preventDefault(); closeLightbox() }
}

let isScrollLocked: boolean = false
let prevBodyOverflow: string = ''
let prevBodyPaddingRight: string = ''

const lockScroll = (): void => {
  if (isScrollLocked) {
    return
  }

  const scrollbarWidth: number = window.innerWidth - document.documentElement.clientWidth
  prevBodyOverflow = document.body.style.overflow
  prevBodyPaddingRight = document.body.style.paddingRight
  document.body.style.overflow = 'hidden'

  if (scrollbarWidth > 0) {
    document.body.style.paddingRight = `${scrollbarWidth}px`
  }

  isScrollLocked = true
}

const unlockScroll = (): void => {
  if (!isScrollLocked) {
    return
  }

  document.body.style.overflow = prevBodyOverflow
  document.body.style.paddingRight = prevBodyPaddingRight
  isScrollLocked = false
}

watch(lightboxOpen, (isOpen: boolean): void => {
  if (isOpen) {
    lockScroll()
  } else {
    unlockScroll()
  }
})

onBeforeUnmount(unlockScroll)

const handleImageError = (photoId: string): void => {
  loadErrors.value = new Set([...loadErrors.value, photoId])
}

const photoGroupIds = computed<string[]>(() => largePhotos.value.map(photo => photo.groupId))

const canAddMore = computed<boolean>(() =>
  photoGroupIds.value.length < MAX_PRODUCT_PHOTOS && !props.busy
)

const openFilePicker = (): void => {
  if (!canAddMore.value) {
    return
  }

  fileInputEl.value?.click()
}

const handleFileChange = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])

  if (files.length > 0) {
    emit('files-selected', files)
  }

  input.value = ''
}

interface DragSlot {
  groupId: string
  left: number
  top: number
  right: number
  bottom: number
}

interface PendingDrag {
  photo: ProductPhoto
  pointerId: number
  startX: number
  startY: number
  width: number
  height: number
  slots: DragSlot[]
}

let pendingDrag: PendingDrag | null = null
let suppressClick = false
let previousBodyUserSelect = ''
let bodyUserSelectChanged = false

const captureDragSlots = (root: Element | null): DragSlot[] =>
  Array.from((root ?? document).querySelectorAll<HTMLElement>('[data-photo-group-id]'))
    .map(element => {
      const rect = element.getBoundingClientRect()
      return {
        groupId: element.dataset.photoGroupId ?? '',
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      }
    })
    .filter(slot => slot.groupId.length > 0)

const findNearestSlot = (x: number, y: number, slots: DragSlot[]): DragSlot | null => {
  let nearest: DragSlot | null = null
  let nearestDistance = Number.POSITIVE_INFINITY

  for (const slot of slots) {
    const dx = x < slot.left ? slot.left - x : (x > slot.right ? x - slot.right : 0)
    const dy = y < slot.top ? slot.top - y : (y > slot.bottom ? y - slot.bottom : 0)
    const distance = dx * dx + dy * dy

    if (distance < nearestDistance) {
      nearest = slot
      nearestDistance = distance
    }
  }

  return nearest
}

const clearDragListeners = (): void => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerCancel)
}

const clearDragState = (): void => {
  pendingDrag = null
  dragStartGroupId.value = null
  dragTargetGroupId.value = null
  dragGhost.value = null

  if (bodyUserSelectChanged) {
    document.body.style.userSelect = previousBodyUserSelect
    bodyUserSelectChanged = false
  }

  clearDragListeners()
}

const onPhotoPointerDown = (event: PointerEvent, photo: ProductPhoto): void => {
  if (!props.editable || props.busy || event.button !== 0 || photoGroupIds.value.length <= 1) {
    return
  }

  const target = event.target as HTMLElement | null

  if (target?.closest('[data-photo-no-drag]')) {
    return
  }

  const shell = event.currentTarget as HTMLElement | null
  const gallery = shell?.closest('.photo-gallery') ?? null
  const photoEl = shell?.querySelector<HTMLElement>('.photo-main, .photo-tile')
  const shellRect = shell?.getBoundingClientRect()
  const photoRect = photoEl?.getBoundingClientRect()
  const usePhotoRect = (photoRect?.width ?? 0) > 0 && (photoRect?.height ?? 0) > 0

  pendingDrag = {
    photo,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    width: usePhotoRect ? photoRect!.width : (shellRect?.width ?? 0),
    height: usePhotoRect ? photoRect!.height : (shellRect?.height ?? 0),
    slots: captureDragSlots(gallery),
  }

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerCancel)
}

const onPointerMove = (event: PointerEvent): void => {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) {
    return
  }

  if (!dragStartGroupId.value) {
    const dx = event.clientX - pendingDrag.startX
    const dy = event.clientY - pendingDrag.startY

    if (Math.sqrt(dx * dx + dy * dy) < 5) {
      return
    }

    previousBodyUserSelect = document.body.style.userSelect
    bodyUserSelectChanged = true
    document.body.style.userSelect = 'none'
    dragStartGroupId.value = pendingDrag.photo.groupId
    dragTargetGroupId.value = pendingDrag.photo.groupId
    dragGhost.value = {
      photo: pendingDrag.photo,
      x: event.clientX,
      y: event.clientY,
      width: pendingDrag.width,
      height: pendingDrag.height,
    }
  }

  event.preventDefault()

  if (dragGhost.value) {
    dragGhost.value = {
      ...dragGhost.value,
      x: event.clientX,
      y: event.clientY,
    }
  }

  const targetSlot = findNearestSlot(event.clientX, event.clientY, pendingDrag.slots)

  if (targetSlot) {
    dragTargetGroupId.value = targetSlot.groupId
  }
}

const onPointerUp = (event: PointerEvent): void => {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) {
    return
  }

  const wasDragging = dragStartGroupId.value !== null
  const finalIds = largePhotos.value.map(photo => photo.groupId)
  const initialIds = originalGroupIds.value

  clearDragState()

  if (wasDragging) {
    suppressClick = true
    window.setTimeout(() => {
      suppressClick = false
    }, 0)
  }

  if (wasDragging && finalIds.join('|') !== initialIds.join('|')) {
    emit('reorder', finalIds)
  }
}

const onPointerCancel = (event: PointerEvent): void => {
  if (!pendingDrag || event.pointerId !== pendingDrag.pointerId) {
    return
  }

  clearDragState()
}

const openPhotoAt = (index: number): void => {
  if (suppressClick) {
    return
  }

  openLightbox(index)
}

onBeforeUnmount(clearDragState)
</script>

<template>
  <div
    v-if="largePhotos.length > 0"
    class="photo-gallery"
  >
    <div
      v-if="mainPhoto"
      class="photo-main-shell"
      :class="{
        'photo-item--draggable': editable && !busy,
        'photo-item--dragging': dragStartGroupId === mainPhoto.groupId,
      }"
      :data-photo-group-id="mainPhoto.groupId"
      @pointerdown="onPhotoPointerDown($event, mainPhoto)"
    >
      <button
        class="photo-main"
        type="button"
        aria-label="Просмотр главного фото"
        @click.stop="openPhotoAt(0)"
      >
        <div
          v-if="loadErrors.has(mainPhoto.id)"
          class="photo-error"
        >
          <ImageOff class="size-6 text-muted-foreground" />
        </div>
        <template v-else>
          <img
            :src="mainPhoto.url"
            :alt="`Фото ${mainPhoto.displayOrder}`"
            class="photo-img"
            loading="eager"
            draggable="false"
            @error="handleImageError(mainPhoto.id)"
          >
          <div
            class="photo-overlay"
            aria-hidden="true"
          >
            <ZoomIn class="size-5" />
          </div>
        </template>
      </button>

      <div
        v-if="editable"
        class="photo-edit-controls photo-edit-controls--main"
        data-photo-no-drag
      >
        <button
          class="photo-edit-btn"
          type="button"
          aria-label="Удалить фото"
          :disabled="busy"
          @click.stop="emit('remove', mainPhoto.groupId)"
        >
          <X class="size-3" />
        </button>
      </div>
    </div>

    <div
      v-if="visibleRestPhotos.length > 0 || remainingCount > 0"
      class="photo-grid"
    >
      <div
        v-for="(photo, idx) in visibleRestPhotos"
        :key="photo.groupId"
        class="photo-tile-shell"
        :class="{
          'photo-item--draggable': editable && !busy,
          'photo-item--dragging': dragStartGroupId === photo.groupId,
        }"
        :data-photo-group-id="photo.groupId"
        @pointerdown="onPhotoPointerDown($event, photo)"
      >
        <button
          class="photo-tile"
          type="button"
          :aria-label="`Просмотр фото ${photo.displayOrder}`"
          @click.stop="openPhotoAt(idx + 1)"
        >
          <div
            v-if="loadErrors.has(photo.id)"
            class="photo-error"
          >
            <ImageOff class="size-4 text-muted-foreground" />
          </div>
          <template v-else>
            <img
              :src="thumbnailPhoto(photo).url"
              :width="thumbnailPhoto(photo).width"
              :height="thumbnailPhoto(photo).height"
              :alt="`Фото ${photo.displayOrder}`"
              class="photo-img"
              loading="lazy"
              draggable="false"
              @error="handleImageError(photo.id)"
            >
            <div
              class="photo-overlay"
              aria-hidden="true"
            >
              <ZoomIn class="size-3" />
            </div>
          </template>
        </button>

        <div
          v-if="editable"
          class="photo-edit-controls"
          data-photo-no-drag
        >
          <button
            class="photo-edit-btn photo-edit-btn--danger"
            type="button"
            aria-label="Удалить фото"
            :disabled="busy"
            @click.stop="emit('remove', photo.groupId)"
          >
            <X class="size-3" />
          </button>
        </div>
      </div>

      <button
        v-if="remainingCount > 0"
        class="photo-tile photo-tile--more"
        type="button"
        :aria-label="`Показать все фото (ещё ${remainingCount})`"
        @click.stop="openLightbox(maxVisibleTiles + 1)"
      >
        <div class="photo-more-overlay">
          <Images class="size-5 mb-1" />
          <span class="text-lg font-semibold">+{{ remainingCount }}</span>
        </div>
      </button>
    </div>

    <div
      v-if="editable"
      class="photo-add-row"
    >
      <input
        ref="fileInputEl"
        type="file"
        :accept="PHOTO_ACCEPT_ATTRIBUTE"
        multiple
        class="photo-file-input"
        aria-label="Выбрать фотографии"
        @change="handleFileChange"
      >
      <Button
        variant="outline"
        size="sm"
        class="w-full gap-2"
        :disabled="!canAddMore"
        @click="openFilePicker"
      >
        <Plus class="size-4" />
        Добавить фото
      </Button>
    </div>

    <Teleport to="body">
      <div
        v-if="lightboxOpen"
        ref="lightboxEl"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="`Фото ${largePhotos[activeIndex]?.displayOrder ?? ''}`"
        tabindex="0"
        @click.stop="closeLightbox"
        @keydown="onLightboxKeydown"
      >
        <button
          class="lightbox-close"
          type="button"
          aria-label="Закрыть"
          @click.stop="closeLightbox"
        >
          <X class="size-5" />
        </button>

        <button
          v-if="largePhotos.length > 1"
          class="lightbox-nav lightbox-nav--prev"
          type="button"
          aria-label="Предыдущее фото"
          @click.stop="prev"
        >
          <ChevronLeft class="size-6" />
        </button>

        <div class="lightbox-content">
          <div
            class="lightbox-img-wrap"
            @click.stop
          >
            <img
              :src="largePhotos[activeIndex]?.url"
              :alt="`Фото ${largePhotos[activeIndex]?.displayOrder}`"
              class="lightbox-img"
            >
          </div>

          <div
            v-if="largePhotos.length > 1"
            ref="thumbnailStripEl"
            class="lightbox-thumbnails"
          >
            <button
              v-for="(photo, idx) in largePhotos"
              :key="photo.id"
              :data-thumb-index="idx"
              class="lightbox-thumb"
              :class="{ 'lightbox-thumb--active': idx === activeIndex }"
              type="button"
              :aria-label="`Перейти к фото ${photo.displayOrder}`"
              :aria-current="idx === activeIndex ? 'true' : undefined"
              @click.stop="openLightbox(idx)"
            >
              <img
                :src="thumbnailPhoto(photo).url"
                :width="thumbnailPhoto(photo).width"
                :height="thumbnailPhoto(photo).height"
                :alt="`Миниатюра ${photo.displayOrder}`"
                class="lightbox-thumb-img"
              >
            </button>
          </div>
        </div>

        <button
          v-if="largePhotos.length > 1"
          class="lightbox-nav lightbox-nav--next"
          type="button"
          aria-label="Следующее фото"
          @click.stop="next"
        >
          <ChevronRight class="size-6" />
        </button>

        <div
          v-if="largePhotos.length > 1"
          class="lightbox-counter"
          aria-live="polite"
        >
          {{ activeIndex + 1 }} / {{ largePhotos.length }}
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="dragGhost"
        class="photo-drag-ghost"
        :style="dragGhostStyle"
        aria-hidden="true"
      >
        <img
          :src="thumbnailPhoto(dragGhost.photo).url"
          :alt="dragGhost.photo.displayOrder ? `Фото ${dragGhost.photo.displayOrder}` : ''"
          class="photo-drag-ghost-img"
          draggable="false"
        >
      </div>
    </Teleport>
  </div>

  <div
    v-else
    class="photo-empty"
  >
    <ImageOff class="size-5 text-muted-foreground" />
    <span class="text-sm text-muted-foreground">Фотографии не загружены</span>
    <template v-if="editable">
      <input
        ref="fileInputEl"
        type="file"
        :accept="PHOTO_ACCEPT_ATTRIBUTE"
        multiple
        class="photo-file-input"
        aria-label="Выбрать фотографии"
        @change="handleFileChange"
      >
      <Button
        variant="outline"
        size="sm"
        class="gap-2"
        :disabled="!canAddMore"
        @click="openFilePicker"
      >
        <Plus class="size-4" />
        Добавить фото
      </Button>
    </template>
  </div>
</template>

<style scoped>
.photo-gallery {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.photo-main-shell,
.photo-tile-shell {
  position: relative;
  user-select: none;
}

.photo-item--draggable {
  cursor: grab;
  touch-action: none;
}

.photo-item--draggable .photo-main,
.photo-item--draggable .photo-tile {
  cursor: grab;
}

.photo-item--draggable:active,
.photo-item--draggable:active .photo-main,
.photo-item--draggable:active .photo-tile {
  cursor: grabbing;
}

.photo-item--draggable .photo-img {
  -webkit-user-drag: none;
}

.photo-item--dragging .photo-main,
.photo-item--dragging .photo-tile {
  opacity: 0.35;
  transform: none;
}

.photo-main-shell .photo-main,
.photo-tile-shell .photo-tile {
  width: 100%;
}

.photo-drag-ghost {
  position: fixed;
  z-index: 10000;
  pointer-events: none;
  overflow: hidden;
  border-radius: calc(var(--radius) * 1.25);
  background: hsl(var(--muted));
  box-shadow: 0 16px 36px hsl(0 0% 0% / 0.28);
  transform: translate(-50%, -50%) rotate(1.5deg);
  opacity: 0.95;
}

.photo-drag-ghost-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.photo-edit-controls {
  position: absolute;
  top: 4px;
  right: 4px;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  z-index: 2;
}

.photo-edit-btn {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 1px solid hsl(var(--border));
  background: hsl(var(--background) / 0.9);
  color: hsl(var(--foreground));
  cursor: pointer;
  padding: 0;
}

.photo-edit-btn:hover:not(:disabled) {
  background: hsl(var(--muted));
}

.photo-edit-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.photo-edit-btn--danger:hover:not(:disabled) {
  color: hsl(var(--destructive));
}

.photo-add-row {
  margin-top: 2px;
}

.photo-file-input {
  display: none;
}

.photo-main {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid hsl(var(--border));
  background: hsl(var(--muted));
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 120ms ease;
}

.photo-main:hover {
  border-color: hsl(var(--primary));
}

.photo-main:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 2px;
}

.photo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.photo-tile {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: calc(var(--radius) * 0.75);
  overflow: hidden;
  border: 1px solid hsl(var(--border));
  background: hsl(var(--muted));
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 120ms ease, transform 120ms ease;
}

.photo-tile:hover {
  border-color: hsl(var(--primary));
  transform: scale(1.03);
}

.photo-tile:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 2px;
}

.photo-tile:active {
  transform: scale(0.97);
}

.photo-tile--more {
  background: hsl(var(--muted) / 0.6);
  backdrop-filter: blur(8px);
}

.photo-more-overlay {
  position: absolute;
  inset: 0;
  background: hsl(var(--foreground) / 0.75);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: hsl(var(--background));
  user-select: none;
}

.photo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.photo-overlay {
  position: absolute;
  inset: 0;
  background: hsl(var(--foreground) / 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  opacity: 0;
  transition: opacity 120ms ease;
}

.photo-main:hover .photo-overlay,
.photo-tile:hover .photo-overlay {
  opacity: 1;
}

.photo-error {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.photo-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px 16px;
  border: 1px dashed hsl(var(--border));
  border-radius: var(--radius);
  background: hsl(var(--muted) / 0.4);
}

.lightbox {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: hsl(0 0% 0% / 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  outline: none;
  overscroll-behavior: contain;
}

.lightbox-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  max-width: calc(100vw - 128px);
  max-height: calc(100vh - 96px);
}

.lightbox-img-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
}

.lightbox-img {
  max-width: 100%;
  max-height: calc(100vh - 200px);
  object-fit: contain;
  border-radius: var(--radius);
  user-select: none;
}

.lightbox-thumbnails {
  display: flex;
  gap: 8px;
  padding: 8px;
  background: hsl(0 0% 0% / 0.5);
  border-radius: var(--radius);
  overflow-x: auto;
  max-width: 100%;
  scrollbar-width: thin;
  scrollbar-color: hsl(0 0% 40%) transparent;
}

.lightbox-thumbnails::-webkit-scrollbar {
  height: 6px;
}

.lightbox-thumbnails::-webkit-scrollbar-track {
  background: transparent;
}

.lightbox-thumbnails::-webkit-scrollbar-thumb {
  background: hsl(0 0% 40%);
  border-radius: 3px;
}

.lightbox-thumb {
  position: relative;
  width: 64px;
  height: 80px;
  flex-shrink: 0;
  border-radius: calc(var(--radius) * 0.5);
  overflow: hidden;
  border: 2px solid transparent;
  background: hsl(0 0% 20%);
  cursor: pointer;
  padding: 0;
  transition: border-color 120ms ease, transform 120ms ease;
}

.lightbox-thumb:hover {
  border-color: hsl(0 0% 60%);
  transform: scale(1.05);
}

.lightbox-thumb--active {
  border-color: hsl(var(--primary));
}

.lightbox-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.lightbox-close {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 10;
  width: 40px;
  height: 40px;
  border-radius: calc(var(--radius) * 0.75);
  background: hsl(0 0% 0% / 0.6);
  border: 1px solid hsl(0 0% 100% / 0.2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 120ms ease;
  padding: 0;
}

.lightbox-close:hover {
  background: hsl(0 0% 0% / 0.8);
}

.lightbox-close:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 2px;
}

.lightbox-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 10;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: hsl(0 0% 0% / 0.6);
  border: 1px solid hsl(0 0% 100% / 0.2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 120ms ease;
  padding: 0;
}

.lightbox-nav:hover {
  background: hsl(0 0% 0% / 0.8);
}

.lightbox-nav:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 2px;
}

.lightbox-nav--prev {
  left: 16px;
}

.lightbox-nav--next {
  right: 16px;
}

.lightbox-counter {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 16px;
  background: hsl(0 0% 0% / 0.6);
  border: 1px solid hsl(0 0% 100% / 0.2);
  border-radius: calc(var(--radius) * 1.5);
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  user-select: none;
}

@media (max-width: 768px) {
  .lightbox-content {
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 48px);
  }

  .lightbox-img {
    max-height: calc(100vh - 160px);
  }

  .lightbox-nav {
    width: 40px;
    height: 40px;
  }

  .lightbox-nav--prev {
    left: 8px;
  }

  .lightbox-nav--next {
    right: 8px;
  }

  .lightbox-close {
    top: 8px;
    right: 8px;
  }

  .lightbox-counter {
    bottom: 8px;
  }

  .lightbox-thumb {
    width: 56px;
    height: 70px;
  }
}
</style>
