<script setup lang="ts">
import type { UploadedPrintImage } from '~/composables/useSmartPrint'
import type { PrintImageQuality } from '~/utils/smart-print-quality'

const props = defineProps<{ images: readonly UploadedPrintImage[], qualities: Readonly<Record<string, PrintImageQuality>> }>()
const emit = defineEmits<{
  remove: [id: string]
  rotate: [id: string]
  move: [id: string, direction: -1 | 1]
  reorder: [id: string, targetId: string, edge: 'before' | 'after']
}>()
const { t, messages } = useI18n()
const copy = computed(() => messages.value.pages.smartPrint)
const hintId = useId()
const dragId = ref<string | null>(null)
const dropTarget = ref<{ id: string, edge: 'before' | 'after' } | null>(null)
const announcement = ref('')
const dragType = 'application/x-webify-smart-print'

function resetDrag() { dragId.value = null; dropTarget.value = null }
function startDrag(event: DragEvent, id: string) {
  if (!event.dataTransfer) { event.preventDefault(); return }
  dragId.value = id
  event.dataTransfer.effectAllowed = 'move'
  // Transfer identity only, never the file, filename or preview URL.
  event.dataTransfer.setData(dragType, id)
}
function ownDrag(event: DragEvent) {
  return dragId.value !== null && props.images.some(image => image.id === dragId.value)
    && Array.from(event.dataTransfer?.types ?? []).includes(dragType)
    && !Array.from(event.dataTransfer?.types ?? []).includes('Files')
}
function dragOver(event: DragEvent, id: string) {
  if (!ownDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  dropTarget.value = { id, edge: event.clientY < rect.y + rect.height / 2 ? 'before' : 'after' }
}
function drop(event: DragEvent, targetId: string) {
  if (!ownDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  if (dropTarget.value?.id === targetId && event.dataTransfer?.getData(dragType) === dragId.value) {
    emit('reorder', dragId.value!, targetId, dropTarget.value.edge)
    void announce(dragId.value!)
  }
  resetDrag()
}
function leave(event: DragEvent) {
  const row = event.currentTarget as HTMLElement
  if (!(event.relatedTarget instanceof Node) || !row.contains(event.relatedTarget)) dropTarget.value = null
}
async function announce(id: string) {
  await nextTick()
  const index = props.images.findIndex(image => image.id === id)
  const image = props.images[index]
  if (image) announcement.value = t('pages.smartPrint.moved', { name: image.name, position: index + 1, total: props.images.length })
}
async function move(event: MouseEvent, id: string, direction: -1 | 1) {
  const button = event.currentTarget as HTMLButtonElement
  const restoreFocus = document.activeElement === button
  emit('move', id, direction)
  await announce(id)
  // Moving keyed DOM nodes can blur the focused control. At a boundary its
  // disabled arrow also cannot keep focus, so offer the reverse move instead.
  if (restoreFocus && button.isConnected) {
    const target = button.disabled
      ? button.closest('li')?.querySelector<HTMLButtonElement>(direction === -1 ? '.smart-print-down' : '.smart-print-up')
      : button
    target?.focus()
  }
}
watch(() => props.images, () => { if (dragId.value && !props.images.some(image => image.id === dragId.value)) resetDrag() })
</script>

<template>
  <div class="smart-print-image-list">
    <p :id="hintId" class="smart-print-sort-hint">{{ copy.sortHint }}</p>
    <ol data-agent-id="file-list" class="smart-print-list" :aria-label="copy.uploaded">
      <li
        v-for="(image, index) in images" :key="image.id"
        :data-agent-id="`file-${image.serial}`" :data-agent-position="index + 1"
        :data-agent-input-width="image.widthPx" :data-agent-input-height="image.heightPx" :data-agent-input-type="image.mimeType"
        :data-agent-rotation="image.rotation" :data-agent-quality="qualities[image.id]?.level"
        :data-image-id="image.id" :data-rotation="image.rotation" class="smart-print-image" :class="{ 'is-dragging': dragId === image.id, 'drop-before': dropTarget?.id === image.id && dropTarget.edge === 'before' && dragId !== image.id, 'drop-after': dropTarget?.id === image.id && dropTarget.edge === 'after' && dragId !== image.id }" @dragover="dragOver($event, image.id)" @dragleave="leave" @drop="drop($event, image.id)">
        <button type="button" class="smart-print-action smart-print-drag" draggable="true" :aria-label="t('pages.smartPrint.dragImage', { name: image.name })" :title="t('pages.smartPrint.dragImage', { name: image.name })" :aria-describedby="hintId" @dragstart.stop="startDrag($event, image.id)" @dragend.stop="resetDrag"><UIcon name="i-lucide-grip-vertical" aria-hidden="true" /></button>
        <div class="smart-print-thumbnail" @dragstart.prevent><ImageLoader :src="image.previewUrl" :alt="t('pages.smartPrint.thumbnail', { name: image.name })" :style="{ transform: `rotate(${image.rotation}deg)` }" fit="contain" loading="lazy" /></div>
        <div class="smart-print-file"><strong :data-agent-id="`name-${image.serial}`" :title="image.name">{{ image.name }}</strong><span data-image-dimensions>{{ image.widthPx }} × {{ image.heightPx }} px</span><span v-if="qualities[image.id]" class="smart-print-quality" :class="`quality-${qualities[image.id]!.level}`" :data-image-dpi="qualities[image.id]!.dpi" :data-quality-level="qualities[image.id]!.level">{{ copy.qualityLevels[qualities[image.id]!.level] }} · {{ t('pages.smartPrint.dpiValue', { dpi: qualities[image.id]!.displayDpi }) }}</span></div>
        <div class="smart-print-image-actions">
          <button type="button" :data-agent-id="`move-up-${image.serial}`" class="smart-print-action smart-print-up" :disabled="index === 0" :aria-label="t('pages.smartPrint.moveUp', { name: image.name })" :title="t('pages.smartPrint.moveUp', { name: image.name })" @click="move($event, image.id, -1)"><UIcon name="i-lucide-arrow-up" aria-hidden="true" /></button>
          <button type="button" :data-agent-id="`move-down-${image.serial}`" class="smart-print-action smart-print-down" :disabled="index === images.length - 1" :aria-label="t('pages.smartPrint.moveDown', { name: image.name })" :title="t('pages.smartPrint.moveDown', { name: image.name })" @click="move($event, image.id, 1)"><UIcon name="i-lucide-arrow-down" aria-hidden="true" /></button>
          <button type="button" :data-agent-id="`rotate-${image.serial}`" class="smart-print-action smart-print-rotate" :aria-label="t('pages.smartPrint.rotateImage', { name: image.name })" :title="t('pages.smartPrint.rotateImage', { name: image.name })" @click="emit('rotate', image.id)"><UIcon name="i-lucide-rotate-cw" aria-hidden="true" /></button>
          <button type="button" :data-agent-id="`remove-${image.serial}`" class="smart-print-action smart-print-remove" :aria-label="t('pages.smartPrint.remove', { name: image.name })" :title="t('pages.smartPrint.remove', { name: image.name })" @click="emit('remove', image.id)"><UIcon name="i-lucide-x" aria-hidden="true" /></button>
        </div>
      </li>
    </ol>
    <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
  </div>
</template>

<style scoped>
.smart-print-sort-hint { margin-bottom: 12px !important; font-size: 11px !important; }
.smart-print-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
.smart-print-image { position: relative; display: grid; grid-template-columns: 36px 48px minmax(0, 1fr); align-items: center; gap: 6px 8px; min-width: 0; padding: 10px; border: 1px solid var(--color-outline-variant); border-radius: 13px; background: #fff; }
.smart-print-image.is-dragging { opacity: .5; }
.smart-print-image.drop-before::before, .smart-print-image.drop-after::after { content: ''; position: absolute; left: 0; right: 0; height: 3px; border-radius: 2px; background: var(--color-primary-container); pointer-events: none; }
.smart-print-image.drop-before::before { top: -7px; }.smart-print-image.drop-after::after { bottom: -7px; }
.smart-print-thumbnail { width: 48px; height: 48px; overflow: hidden; background: #f7f8fa; border-radius: 6px; }.smart-print-thumbnail :deep(.image-loader) { height: 100%; }
.smart-print-file { min-width: 0; }.smart-print-file strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; }.smart-print-file > span { display: block; margin-top: 5px; color: var(--color-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.smart-print-file .smart-print-quality { white-space: normal; overflow-wrap: anywhere; }.smart-print-file .quality-veryLow { color: var(--color-error); }
.smart-print-image-actions { grid-column: 2 / -1; display: flex; justify-content: flex-end; gap: 4px; }
.smart-print-action { display: grid; place-items: center; flex: 0 0 44px; width: 44px; height: 44px; border: 0; border-radius: 8px; color: var(--color-secondary); background: transparent; cursor: pointer; }
.smart-print-action:hover:not(:disabled) { background: var(--color-surface-container-low); }.smart-print-action:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 1px; }.smart-print-action:disabled { opacity: .35; cursor: default; }.smart-print-action .iconify { width: 16px; height: 16px; }
.smart-print-drag { width: 36px; cursor: grab; }.smart-print-drag:active { cursor: grabbing; }
</style>
