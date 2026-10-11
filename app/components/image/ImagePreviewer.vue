<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, unref, watch, type ComputedRef } from 'vue'
import type { PreviewImage } from './types'

const props = withDefaults(defineProps<{
  items: PreviewImage[]
  closeOnBackdrop?: boolean
  loop?: boolean
}>(), { closeOnBackdrop: true, loop: false })
const open = defineModel<boolean>('open', { default: false })
const index = defineModel<number>('index', { default: 0 })
const emit = defineEmits<{
  close: []
  change: [item: PreviewImage, index: number]
}>()
defineSlots<{
  actions?: (props: { item: PreviewImage, index: number }) => unknown
}>()

const closeButton = ref<HTMLButtonElement | null>(null)
const activeIndex = computed(() => Math.max(0, Math.min(
  Number.isFinite(index.value) ? Math.trunc(index.value) : 0,
  props.items.length - 1,
)))
const item = computed(() => props.items[activeIndex.value])
const visible = computed(() => open.value && !!item.value)
const hasPrevious = computed(() => props.loop || activeIndex.value > 0)
const hasNext = computed(() => props.loop || activeIndex.value < props.items.length - 1)
let mounted = false
let previousFocus: HTMLElement | null = null

function close() { open.value = false }
function closeFromBackdrop() { if (props.closeOnBackdrop) close() }

function navigate(direction: -1 | 1) {
  if (!visible.value || props.items.length < 2) return
  const next = activeIndex.value + direction
  if (props.loop) index.value = (next + props.items.length) % props.items.length
  else if (next >= 0 && next < props.items.length) index.value = next
}

function onKeydown(event: KeyboardEvent) {
  if (!visible.value || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  // Allow business actions to contain inputs with their own arrow-key behavior.
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  event.stopPropagation()
  navigate(event.key === 'ArrowLeft' ? -1 : 1)
}

function enterFocus(event: Event) {
  event.preventDefault()
  closeButton.value?.focus({ preventScroll: true })
}

function restoreFocus(event: Event) {
  // Called by Reka after the leave animation; ignore an interrupted close.
  event.preventDefault()
  if (visible.value) return
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  previousFocus = null
}

const previewFallback = { title: 'Image preview', close: 'Close preview', previous: 'Previous image', next: 'Next image' }
const injectedCopy = inject<ComputedRef<{ preview?: Partial<typeof previewFallback> }> | null>('webify-copy', null)
const previewCopy = computed(() => ({ ...previewFallback, ...unref(injectedCopy)?.preview }))
const dialogContent = computed(() => ({
  'aria-label': previewCopy.value.title,
  'aria-modal': true,
  onOpenAutoFocus: enterFocus,
  onCloseAutoFocus: restoreFocus,
}))

function syncKeyboard(isVisible: boolean, wasVisible = false) {
  document.removeEventListener('keydown', onKeydown, true)
  if (!isVisible) return
  if (!wasVisible) {
    const active = document.activeElement
    // A reopen during the leave animation retains the original trigger.
    if (active instanceof HTMLElement && !active.closest('.image-previewer')) previousFocus = active
  }
  document.addEventListener('keydown', onKeydown, true)
}

watch([index, () => props.items.length, open], () => {
  if (index.value !== activeIndex.value) index.value = activeIndex.value
  if (open.value && !props.items.length) close()
}, { flush: 'sync', immediate: true })
watch(open, (isOpen, wasOpen) => { if (!isOpen && wasOpen) emit('close') }, { flush: 'sync' })
watch([visible, activeIndex, item], ([isVisible, current, activeItem], previous) => {
  if (isVisible && activeItem && (!previous?.[0] || current !== previous[1] || activeItem !== previous[2])) emit('change', activeItem, current)
}, { flush: 'post', immediate: true })
watch(visible, (isVisible, wasVisible) => {
  if (mounted) syncKeyboard(isVisible, wasVisible)
}, { flush: 'sync' })
onMounted(() => { mounted = true; syncKeyboard(visible.value) })
onBeforeUnmount(() => {
  mounted = false
  document.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <UModal
    :open="visible"
    :title="previewCopy.title"
    :fullscreen="true"
    :transition="false"
    :close="false"
    :content="dialogContent"
    :ui="{ overlay: 'webify-overlay-backdrop webify-overlay-preview', content: 'image-previewer divide-y-0' }"
    @update:open="value => { if (!value) close() }"
  >
    <template #content>
      <div class="image-previewer-stage" @click.self="closeFromBackdrop">
        <div v-if="item" class="image-previewer-image" @click.self="closeFromBackdrop">
          <ImageLoader :src="item.src" :alt="item.alt || ''" fit="contain" @click.self="closeFromBackdrop" />
        </div>
      </div>
      <div class="image-previewer-toolbar" @click.stop>
        <div v-if="item && $slots.actions" class="image-previewer-actions">
          <slot name="actions" :item="item" :index="activeIndex" />
        </div>
        <button ref="closeButton" type="button" class="image-previewer-control" :aria-label="previewCopy.close" @click.stop="close">
          <UIcon name="i-lucide-x" aria-hidden="true" />
        </button>
      </div>
      <template v-if="items.length > 1">
        <button type="button" class="image-previewer-control image-previewer-previous" :aria-label="previewCopy.previous" :disabled="!hasPrevious" @click.stop="navigate(-1)">
          <UIcon name="i-lucide-chevron-left" aria-hidden="true" />
        </button>
        <button type="button" class="image-previewer-control image-previewer-next" :aria-label="previewCopy.next" :disabled="!hasNext" @click.stop="navigate(1)">
          <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
        </button>
      </template>
      <div v-if="item?.label || item?.meta" class="image-previewer-info" role="status" aria-live="polite" aria-atomic="true" @click.stop>
        <span v-if="item.label">{{ item.label }}</span>
        <span v-if="item.label && item.meta" aria-hidden="true">·</span>
        <span v-if="item.meta">{{ item.meta }}</span>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
/* UModal supplies the portal, dialog semantics, focus trap and shared scroll lock. */
:global(.image-previewer) {
  z-index: calc(var(--z-image-preview) + 1);
  overflow: hidden;
  background: transparent;
  color: #f1f5f9;
  font-family: Geist, Inter, ui-sans-serif, system-ui, sans-serif;
  isolation: isolate;
}
:global(.image-previewer[data-state='open']) { animation: image-previewer-in 260ms var(--webify-overlay-ease) both; }
:global(.image-previewer[data-state='closed']) { animation: image-previewer-out 260ms ease-in both; pointer-events: none; }
.image-previewer-stage { position: absolute; inset: 0; display: grid; place-items: center; }
.image-previewer-image { width: min(92vw, calc(100vw - 144px)); height: min(90dvh, calc(100dvh - 112px)); }
.image-previewer-image :deep(.image-loader) { --color-background: var(--color-media-background); --color-secondary: #cbd5e1; --color-on-surface-variant: #cbd5e1; place-items: center; background: transparent; }
.image-previewer-image :deep(.image-loader::before) { display: none; }
.image-previewer-image :deep(.image-loader-image) { position: relative; inset: auto; grid-area: 1 / 1; width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 8px; box-shadow: 0 12px 40px rgb(0 0 0 / 16%); }
.image-previewer-toolbar { position: absolute; top: max(20px, env(safe-area-inset-top)); right: max(24px, env(safe-area-inset-right)); display: flex; align-items: center; gap: 8px; }
.image-previewer-actions { display: flex; align-items: center; gap: 8px; }
.image-previewer-control, .image-previewer-actions :deep(a), .image-previewer-actions :deep(button) { display: grid; place-items: center; flex-shrink: 0; width: 40px; height: 40px; border: 1px solid rgb(255 255 255 / 18%); border-radius: 12px; background: rgb(21 25 31 / 64%); color: #f1f5f9; box-shadow: inset 0 1px 0 rgb(255 255 255 / 7%), 0 2px 8px rgb(0 0 0 / 8%); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); cursor: pointer; transition: background-color 180ms ease, opacity 180ms ease; }
.image-previewer-control > *, .image-previewer-actions :deep(.iconify) { width: 19px; height: 19px; }
.image-previewer-control:hover:not(:disabled), .image-previewer-actions :deep(a:hover), .image-previewer-actions :deep(button:hover) { background: rgb(21 25 31 / 84%); }
.image-previewer-control:focus-visible, .image-previewer-actions :deep(:focus-visible) { outline: 2px solid #e2e8f0; outline-offset: 4px; }
.image-previewer-control:disabled { opacity: .3; cursor: default; }
.image-previewer-previous, .image-previewer-next { position: absolute; top: calc(50% - 22px); width: 44px; height: 44px; }
.image-previewer-previous { left: max(20px, env(safe-area-inset-left)); }
.image-previewer-next { right: max(20px, env(safe-area-inset-right)); }
.image-previewer-info { position: absolute; bottom: max(20px, env(safe-area-inset-bottom)); left: 50%; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 144px); padding: 7px 12px; border: 1px solid rgb(255 255 255 / 12%); border-radius: 10px; background: rgb(21 25 31 / 72%); color: #f1f5f9; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; transform: translateX(-50%); }
.image-previewer-info span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@keyframes image-previewer-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes image-previewer-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(10px) scale(.98); } }
@media (max-width: 639px) {
  .image-previewer-image { width: 94vw; height: min(84dvh, calc(100dvh - 152px)); }
  .image-previewer-toolbar { top: max(14px, env(safe-area-inset-top)); right: max(14px, env(safe-area-inset-right)); }
  .image-previewer-control, .image-previewer-actions :deep(a), .image-previewer-actions :deep(button) { width: 44px; height: 44px; }
  .image-previewer-previous, .image-previewer-next { top: auto; bottom: max(16px, env(safe-area-inset-bottom)); }
  .image-previewer-previous { left: max(12px, env(safe-area-inset-left)); }
  .image-previewer-next { right: max(12px, env(safe-area-inset-right)); }
  .image-previewer-info { bottom: max(21px, calc(env(safe-area-inset-bottom) + 5px)); max-width: calc(100vw - 136px); }
}
@media (prefers-reduced-motion: reduce) {
  :global(.image-previewer[data-state='open']) { animation: webify-overlay-fade-in 120ms ease-out both; }
  :global(.image-previewer[data-state='closed']) { animation: webify-overlay-fade-out 120ms ease-out both; }
  .image-previewer-control, .image-previewer-actions :deep(a), .image-previewer-actions :deep(button) { transition: none; }
}
</style>
