<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, unref, useId, watch, type ComputedRef } from 'vue'

type PickerCopy = {
  dropToOpen: string
  dropFile: string
  dropFiles: string
  chooseFile: string
  chooseFiles: string
  orChoose: string
  ready: string
  readyNamed: string
  filesSelected: { one: string, other: string }
  filesSelectedReady: { one: string, other: string }
  staysOnDevice: string
  unsupportedType: string
  tooLarge: string
  tooMany: string
}

const pickerFallback: PickerCopy = {
  dropToOpen: 'Drop to open',
  dropFile: 'Drop your file here',
  dropFiles: 'Drop your files here',
  chooseFile: 'Choose a file from your device',
  chooseFiles: 'Choose files from your device',
  orChoose: 'or choose from your device',
  ready: 'Ready',
  readyNamed: '{name}. Ready',
  filesSelected: { one: '{count} file selected', other: '{count} files selected' },
  filesSelectedReady: { one: '{count} file selected. Ready', other: '{count} files selected. Ready' },
  staysOnDevice: 'Stays on your device',
  unsupportedType: 'Unsupported file type',
  tooLarge: 'This file is too large',
  tooMany: 'Too many files',
}

function fillCopy(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match)
}

const props = withDefaults(defineProps<{
  agentIds?: { input: string, trigger: string }
  accept?: string
  multiple?: boolean
  disabled?: boolean
  maxFiles?: number
  /** Maximum size of each file, in bytes. */
  maxFileSize?: number
  localOnly?: boolean
  /** Paste is handled only while focus is inside this picker. */
  paste?: boolean
  /** Tool-specific idle copy; drag and accepted messages remain automatic. */
  primaryText?: string
  /** Replaces the idle secondary line. Drag and accepted messages stay shared. */
  secondaryText?: string
  /** Optional format line between the secondary copy and the trust line. */
  detailText?: string
  /** Replaces the local-only trust line when this tool needs its own wording. */
  trustText?: string
}>(), { agentIds: undefined, accept: '', multiple: false, disabled: false, maxFiles: undefined, maxFileSize: undefined, localOnly: true, paste: false, primaryText: undefined, secondaryText: undefined, detailText: undefined, trustText: undefined })

const emit = defineEmits<{
  select: [files: File[]]
  invalid: [error: { code: 'type' | 'size' | 'count', message: string, files: File[] }]
}>()
defineSlots<{
  trigger?: (props: { choose: () => void, agentId?: string }) => unknown
}>()

const injectedCopy = inject<ComputedRef<{ filePicker?: Partial<PickerCopy> }> | null>('webify-copy', null)
const copy = computed(() => ({ ...pickerFallback, ...unref(injectedCopy)?.filePicker }))
const id = useId()
const input = ref<HTMLInputElement | null>(null)
const dragDepth = ref(0)
const error = ref('')
const accepted = ref('')
const announcement = ref('')
let acceptedTimer: ReturnType<typeof setTimeout> | undefined
const state = computed(() => props.disabled ? 'disabled' : dragDepth.value > 0 ? 'drag-active' : error.value ? 'invalid' : accepted.value ? 'accepted' : 'idle')
const primary = computed(() => state.value === 'drag-active' ? copy.value.dropToOpen : state.value === 'accepted' ? accepted.value : props.primaryText ?? (props.multiple ? copy.value.dropFiles : copy.value.dropFile))

function choose() {
  if (!props.disabled) input.value?.click()
}

function receive(files: File[]) {
  if (props.disabled || !files.length) return
  clearTimeout(acceptedTimer)
  accepted.value = ''
  error.value = ''
  const limit = props.multiple ? props.maxFiles : Math.min(1, props.maxFiles ?? 1)
  const types = props.accept.toLowerCase().split(',').map(value => value.trim()).filter(Boolean)
  let code: 'type' | 'size' | 'count' | undefined
  if (limit != null && files.length > limit) code = 'count'
  else if (types.length && files.some(file => !types.some(type => {
    if (type.startsWith('.')) return file.name.toLowerCase().endsWith(type)
    if (type.endsWith('/*')) return file.type.toLowerCase().startsWith(type.slice(0, -1))
    return file.type.toLowerCase() === type
  }))) code = 'type'
  else if (props.maxFileSize != null && files.some(file => file.size > props.maxFileSize!)) code = 'size'

  // Validate the entire selection consistently for choose, drop and paste.
  if (code) {
    error.value = { type: copy.value.unsupportedType, size: copy.value.tooLarge, count: copy.value.tooMany }[code]
    announcement.value = error.value
    emit('invalid', { code, message: error.value, files })
    return
  }

  const form = files.length === 1 ? 'one' : 'other'
  accepted.value = files.length === 1 ? files[0]!.name : fillCopy(copy.value.filesSelected[form], { count: files.length })
  announcement.value = files.length === 1 ? fillCopy(copy.value.readyNamed, { name: files[0]!.name }) : fillCopy(copy.value.filesSelectedReady[form], { count: files.length })
  acceptedTimer = setTimeout(() => { accepted.value = '' }, 300)
  // No delayed hand-off: the parent can replace/unmount this picker immediately.
  emit('select', files)
}

function onChange(event: Event) {
  const element = event.target as HTMLInputElement
  const files = Array.from(element.files ?? [])
  element.value = ''
  receive(files)
}

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(event: DragEvent) {
  if (!props.disabled && hasFiles(event)) dragDepth.value++
}

function onDragOver(event: DragEvent) {
  if (event.dataTransfer) event.dataTransfer.dropEffect = props.disabled || !hasFiles(event) ? 'none' : 'copy'
}

function onDragLeave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
}

function onDrop(event: DragEvent) {
  dragDepth.value = 0
  receive(Array.from(event.dataTransfer?.files ?? []))
}

function onPaste(event: ClipboardEvent) {
  if (!props.paste || props.disabled || event.defaultPrevented) return
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  event.stopPropagation()
  receive(files)
}

watch(() => props.disabled, (disabled) => {
  if (!disabled) return
  dragDepth.value = 0
  accepted.value = ''
  clearTimeout(acceptedTimer)
})
onBeforeUnmount(() => clearTimeout(acceptedTimer))
</script>

<template>
  <div
    class="file-picker"
    :data-state="state"
    @dragenter.prevent.stop="onDragEnter"
    @dragover.prevent.stop="onDragOver"
    @dragleave.prevent.stop="onDragLeave"
    @drop.prevent.stop="onDrop"
    @paste="onPaste"
  >
    <input ref="input" class="file-picker-input" type="file" tabindex="-1" aria-hidden="true" :data-agent-id="agentIds?.input" :accept="accept" :multiple="multiple" :disabled="disabled" @change="onChange">
    <slot v-if="$slots.trigger" name="trigger" :choose="choose" :agent-id="agentIds?.trigger" />
    <button
      v-else
      type="button"
      class="file-picker-well"
      :data-agent-id="agentIds?.trigger"
      :disabled="disabled"
      :aria-label="multiple ? copy.chooseFiles : copy.chooseFile"
      :aria-describedby="[localOnly ? `${id}-trust` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined"
      @click="choose"
    >
      <span class="file-picker-tile" aria-hidden="true">
        <UIcon :name="state === 'accepted' ? 'i-lucide-check' : 'i-lucide-file-plus-2'" />
      </span>
      <span class="file-picker-primary">{{ primary }}</span>
      <span class="file-picker-secondary">{{ state === 'accepted' ? copy.ready : (secondaryText || copy.orChoose) }}</span>
      <span v-if="detailText && state !== 'accepted'" class="file-picker-detail">{{ detailText }}</span>
      <span v-if="localOnly" :id="`${id}-trust`" class="file-picker-trust">
        <UIcon name="i-lucide-shield-check" aria-hidden="true" />
        {{ trustText || copy.staysOnDevice }}
      </span>
      <span v-if="error" :id="`${id}-error`" class="file-picker-error">{{ error }}</span>
    </button>
    <span v-if="!$slots.trigger" class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</span>
  </div>
</template>

<style scoped>
.file-picker { min-width: 0; width: 100%; }
.file-picker-input { display: none; }
.file-picker-well {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-width: 0;
  padding: 36px 24px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 24px;
  background: var(--color-surface-container-lowest);
  box-shadow: inset 0 1px 0 white, 0 4px 16px rgb(15 23 42 / 3%);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  color: var(--color-on-surface);
  font: inherit;
  text-align: center;
  overflow-wrap: anywhere;
  transition: background 220ms ease, border-color 220ms ease, box-shadow 220ms ease;
}
.file-picker-well:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 4px; }
.file-picker-tile { display: grid; place-items: center; width: 56px; height: 56px; margin-bottom: 18px; border: 1px solid rgb(255 255 255 / 90%); border-radius: 16px; background: var(--color-primary-fixed); color: var(--color-primary-container); box-shadow: none; transition: transform 220ms cubic-bezier(.2, .8, .2, 1); }
.file-picker-tile > * { width: 26px; height: 26px; }
.file-picker-primary { max-width: 100%; font-size: 16px; font-weight: 500; line-height: 24px; }
.file-picker-secondary { margin-top: 4px; color: var(--color-secondary); font-size: 13px; line-height: 20px; transition: color 220ms ease; }
.file-picker-detail { margin-top: 8px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.file-picker-trust { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 22px; color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.file-picker-trust > * { width: 14px; height: 14px; flex-shrink: 0; }
.file-picker-error { margin-top: 12px; color: var(--color-error); font-size: 13px; line-height: 20px; }

@media (hover: hover) and (pointer: fine) {
  .file-picker[data-state='idle'] .file-picker-well:hover { background: rgb(255 255 255 / 92%); border-color: var(--color-outline-variant); }
  .file-picker[data-state='idle'] .file-picker-well:hover .file-picker-tile { transform: scale(1.02); }
  .file-picker[data-state='idle'] .file-picker-well:hover .file-picker-secondary { color: var(--color-primary); }
}
.file-picker[data-state='drag-active'] .file-picker-well { background: rgb(255 255 255 / 96%); border-color: color-mix(in srgb, var(--color-primary-container) 48%, white); box-shadow: inset 0 1px 0 white, 0 0 0 3px color-mix(in srgb, var(--color-primary) 10%, transparent), 0 6px 24px rgb(21 21 25 / 5%); }
.file-picker[data-state='drag-active'] .file-picker-tile { transform: scale(1.05); }
.file-picker[data-state='invalid'] .file-picker-well { border-color: color-mix(in srgb, var(--color-error) 30%, white); background: color-mix(in srgb, var(--color-error) 2%, white); }
.file-picker[data-state='disabled'] { opacity: .65; }
.file-picker-well:disabled { cursor: default; }

@media (max-width: 639px) {
  .file-picker-well { padding: 28px 16px; border-radius: 20px; backdrop-filter: none; -webkit-backdrop-filter: none; }
  .file-picker[data-state='drag-active'] .file-picker-well { box-shadow: inset 0 1px 0 white, 0 0 0 2px color-mix(in srgb, var(--color-primary) 10%, transparent); }
}
@media (prefers-reduced-motion: reduce) {
  .file-picker-well, .file-picker-tile, .file-picker-secondary { transition: none; }
  .file-picker .file-picker-well .file-picker-tile { transform: none; }
}
@media (prefers-reduced-transparency: reduce) {
  .file-picker-well { background: var(--color-background); backdrop-filter: none; -webkit-backdrop-filter: none; }
}
</style>
