<script setup lang="ts">
import { formatTime, moveWindow, type TimeRange, type TrimAction } from '~/processing/video-trimmer/range'

const props = defineProps<{ duration: number, current: number, action: TrimAction, fixed: boolean, disabled: boolean, label?: string }>()
const range = defineModel<TimeRange>({ required: true })
const emit = defineEmits<{ seek: [time: number] }>()
const { t } = useI18n()
const track = useTemplateRef<HTMLElement>('track')
let drag: { id: number, element: HTMLElement, kind: 'start' | 'end' | 'window', x: number, width: number, range: TimeRange } | undefined
const left = computed(() => range.value.start / props.duration * 100)
const right = computed(() => range.value.end / props.duration * 100)
const length = computed(() => range.value.end - range.value.start)

function update(kind: 'start' | 'end' | 'window', value: number, original = range.value) {
  if (props.disabled) return
  if (kind === 'window' || props.fixed) {
    range.value = moveWindow(original, kind === 'end' ? value - (original.end - original.start) : value, props.duration)
  }
  else if (kind === 'start') range.value = { start: Math.round(Math.max(0, Math.min(original.end - 1, value))), end: original.end }
  else range.value = { start: original.start, end: Math.round(Math.max(original.start + 1, Math.min(props.duration, value))) }
}
function begin(event: PointerEvent, kind: 'start' | 'end' | 'window') {
  if (props.disabled || !track.value || (event.pointerType === 'mouse' && event.button !== 0)) return
  event.preventDefault()
  const element = event.currentTarget as HTMLElement
  element.focus({ preventScroll: true })
  element.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, element, kind, x: event.clientX, width: track.value.getBoundingClientRect().width, range: { ...range.value } }
}
function move(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id || props.disabled) return
  const delta = Math.round((event.clientX - drag.x) / Math.max(1, drag.width) * props.duration)
  const origin = drag.kind === 'end' ? drag.range.end : drag.range.start
  update(drag.kind, origin + delta, drag.range)
}
function end() {
  if (drag?.element.hasPointerCapture(drag.id)) drag.element.releasePointerCapture(drag.id)
  drag = undefined
}
function keyboard(event: KeyboardEvent, kind: 'start' | 'end' | 'window') {
  if (props.disabled) return
  const key = event.key
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) return
  event.preventDefault()
  const current = kind === 'end' ? range.value.end : range.value.start
  const step = event.shiftKey || key.startsWith('Page') ? 1000 : 100
  const direction = ['ArrowRight', 'ArrowUp', 'PageUp'].includes(key) ? 1 : -1
  const value = key === 'Home' ? (kind === 'end' ? (props.fixed ? length.value : range.value.start + 1) : 0)
    : key === 'End' ? (kind === 'start' && props.fixed || kind === 'window' ? props.duration - length.value : kind === 'start' ? range.value.end - 1 : props.duration)
      : current + step * direction
  update(kind, value)
}
function seek(event: PointerEvent) {
  if (props.disabled || !track.value) return
  const rect = track.value.getBoundingClientRect()
  emit('seek', Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * props.duration))
}
watch(() => props.disabled, end)
onBeforeUnmount(end)
</script>

<template>
  <div class="trim-timeline" :class="{ removing: action === 'remove', disabled }" :aria-label="label ?? t('pages.trimmer.timeline')">
    <div class="timeline-labels"><span>{{ formatTime(0) }}</span><span>{{ formatTime(duration) }}</span></div>
    <div ref="track" class="timeline-track" data-timeline @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end">
      <div class="timeline-rail" @pointerdown="seek">
        <i v-for="tick in 9" :key="tick" aria-hidden="true" :style="{ left: `${tick * 10}%` }" />
      </div>
      <div class="timeline-window" :style="{ left: `${left}%`, width: `${right - left}%` }" aria-hidden="true" @pointerdown="begin($event, 'window')" />
      <slot />
      <span class="timeline-playhead" :style="{ left: `${Math.min(100, Math.max(0, current / duration * 100))}%` }" aria-hidden="true" />
      <button
        type="button" class="timeline-handle start" role="slider" :disabled="disabled"
        :aria-label="t('pages.trimmer.startHandle')" :aria-valuemin="0" :aria-valuemax="fixed ? duration - length : range.end - 1"
        :aria-valuenow="range.start" :aria-valuetext="formatTime(range.start)" :style="{ left: `${left}%` }"
        @pointerdown="begin($event, 'start')" @keydown="keyboard($event, 'start')"
      ><span aria-hidden="true">│</span></button>
      <button
        type="button" class="timeline-handle end" role="slider" :disabled="disabled"
        :aria-label="t('pages.trimmer.endHandle')" :aria-valuemin="fixed ? length : range.start + 1" :aria-valuemax="duration"
        :aria-valuenow="range.end" :aria-valuetext="formatTime(range.end)" :style="{ left: `${right}%` }"
        @pointerdown="begin($event, 'end')" @keydown="keyboard($event, 'end')"
      ><span aria-hidden="true">│</span></button>
    </div>
    <div class="timeline-footer">
      <span class="timeline-legend"><UIcon :name="action === 'remove' ? 'i-lucide-scissors' : 'i-lucide-check'" aria-hidden="true" />{{ t(action === 'remove' ? 'pages.trimmer.deleted' : 'pages.trimmer.retained') }}</span>
      <span>{{ t('pages.trimmer.playhead') }} · {{ formatTime(current) }}</span>
    </div>
    <button
      type="button" class="timeline-move" role="slider" :disabled="disabled" :aria-label="t('pages.trimmer.moveWindow')"
      :aria-valuemin="0" :aria-valuemax="duration - length" :aria-valuenow="range.start" :aria-valuetext="`${formatTime(range.start)} – ${formatTime(range.end)}`"
      @pointerdown="begin($event, 'window')" @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @keydown="keyboard($event, 'window')"
    ><UIcon name="i-lucide-grip-horizontal" aria-hidden="true" />{{ t('pages.trimmer.moveWindow') }}</button>
    <p class="timeline-hint">{{ t('pages.trimmer.timelineHint') }}</p>
  </div>
</template>

<style scoped>
.trim-timeline { --selection: var(--color-primary); min-width: 0; padding: 18px 24px 16px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: white; }
.trim-timeline.removing { --selection: var(--color-error); }
.timeline-labels, .timeline-footer { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px 14px; color: var(--color-secondary); font-size: 11px; line-height: 18px; font-variant-numeric: tabular-nums; }
.timeline-track { position: relative; height: 96px; margin: 4px 0; user-select: none; touch-action: none; }
.timeline-rail { position: absolute; top: 26px; height: 44px; width: 100%; border-radius: 6px; background: var(--color-surface-container-high); cursor: pointer; }
.removing .timeline-rail { background: var(--color-primary-fixed); }
.timeline-rail i { position: absolute; top: 12px; width: 1px; height: 20px; background: var(--color-outline); opacity: .3; }
.timeline-window { position: absolute; top: 26px; height: 44px; min-width: 1px; border: 2px solid var(--selection); background: color-mix(in srgb, var(--selection) 18%, white); cursor: grab; touch-action: none; }
.removing .timeline-window { background: repeating-linear-gradient(135deg, #fff3f3, #fff3f3 6px, #f7dede 6px, #f7dede 12px); }
.timeline-handle { position: absolute; top: 0; width: 44px; height: 44px; padding: 0; border: 0; transform: translateX(-50%); color: var(--selection); background: transparent; cursor: ew-resize; touch-action: none; z-index: 2; }
.timeline-handle.end { top: 52px; }
.timeline-handle span { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 38px; border: 1px solid var(--selection); border-radius: 5px; background: white; font-size: 18px; font-weight: 700; box-shadow: 0 1px 4px rgb(21 21 25 / 10%); }
.timeline-playhead { position: absolute; top: 22px; width: 2px; height: 52px; background: var(--color-on-surface); pointer-events: none; z-index: 1; }
.timeline-playhead::before { content: ''; position: absolute; top: -3px; left: -3px; width: 8px; height: 8px; background: inherit; border-radius: 50%; }
.timeline-legend { display: inline-flex; align-items: center; gap: 5px; color: var(--selection); }
.timeline-legend .iconify { width: 14px; height: 14px; }
.timeline-move { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 44px; margin-top: 12px; padding: 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-low); color: var(--color-secondary); font: inherit; font-size: 12px; cursor: grab; touch-action: none; }
.timeline-move .iconify { width: 18px; height: 18px; flex-shrink: 0; }
.timeline-handle:focus-visible, .timeline-move:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.timeline-hint { margin: 8px 0 0; color: var(--color-secondary); font-size: 11px; line-height: 1.6; }
.disabled { opacity: .6; }
.disabled .timeline-window, .disabled .timeline-rail, button:disabled { cursor: default; }
@media (max-width: 639px) { .trim-timeline { padding-inline: 24px; } .timeline-footer { flex-direction: column; } }
</style>
