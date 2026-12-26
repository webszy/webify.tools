<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import VideoSourcePreview from '~/components/video/VideoSourcePreview.vue'
import VideoTrimTimeline from '~/components/video/VideoTrimTimeline.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import { DURATION_PRESETS, fixedWindow, formatTime, moveWindow, parseTime, previewPosition, validRange, type SelectionMode, type TrimAction } from '~/processing/video-trimmer/range'

definePageMeta({ layout: 'default' })
const { t, messages } = useI18n()
const { mode: pageMode, isAgentMode } = useAgentMode()
const mounted = ref(false)
const tool = useLocalizedTool('video-trimmer')
const category = useCategoryCopy('video-tools')
const ui = computed(() => messages.value.pages.trimmer)
const content = computed(() => messages.value.tools['video-trimmer'].content)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const {
  file, source, capabilities, result, phase, stage, error, busy, byteLimit,
  range, selectionMode, fixedDuration, action, mode, duration, segments, expectedDuration,
  stale, validResult, inputRevision, execution, canTrim, select, cancel, reset, process, download, retry,
} = useVideoTrimmer()
const ACCEPT = 'video/mp4,video/webm,.mp4,.webm'
const sourcePlayer = useTemplateRef<InstanceType<typeof VideoSourcePreview>>('sourcePlayer')
const outputPlayer = useTemplateRef<InstanceType<typeof VideoSourcePreview>>('outputPlayer')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const currentTime = ref(0)
const previewing = ref(false)
const startDraft = ref('')
const endDraft = ref('')
const customDraft = ref('')
const preset = ref('5000')
const inputError = ref<'time' | 'length' | null>(null)
let previewFrame = 0
let previewGeneration = 0
const selectedDuration = computed(() => range.value.end - range.value.start)
const limitLabel = computed(() => formatImageBytes(byteLimit.value))
const outputFormat = computed(() => mode.value === 'precise' ? 'MP4' : source.value?.container.toUpperCase())
const canExport = computed(() => canTrim.value && !inputError.value && error.value !== 'unplayable')
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (inputError.value) return 'invalid_input'
  switch (error.value) {
    case null: case 'cancelled': return
    case 'unsupported': case 'encoder': return 'unsupported_format'
    case 'empty': case 'too-large': case 'range': case 'empty-output': return 'invalid_input'
    default: return source.value ? 'processing_failed' : 'input_read_failed'
  }
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (agentError.value) return 'error'
  if (busy.value) return source.value ? 'processing' : 'reading'
  if (validResult.value) return 'completed'
  if (stale.value) return 'stale'
  if (phase.value === 'cancelled') return 'cancelled'
  return source.value ? 'ready' : 'idle'
})
function appliedParameters(task: NonNullable<typeof execution.value>) {
  return {
    'data-agent-applied-mode': task.mode,
    'data-agent-applied-action': task.action,
    'data-agent-applied-start-ms': task.range.start,
    'data-agent-applied-end-ms': task.range.end,
  }
}
const applied = computed(() => execution.value?.inputRevision === inputRevision.value ? appliedParameters(execution.value) : {})
const outcome = computed(() => agentState.value === 'completed' ? 'trimmed' : undefined)
const resultBinding = computed(() => {
  const output = result.value
  if (!outcome.value || !output) return {}
  return {
    'data-agent-input-revision': output.task.inputRevision,
    'data-agent-execution-id': output.task.id,
    'data-agent-outcome': outcome.value,
    'data-agent-output-duration-ms': output.summary.durationMs,
    ...appliedParameters(output.task),
  }
})

function stopPreview() {
  previewGeneration++
  previewing.value = false
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(previewFrame)
  sourcePlayer.value?.getVideoElement()?.pause()
}
function updatePlayback() {
  const video = sourcePlayer.value?.getVideoElement()
  if (!video) return
  currentTime.value = Math.max(0, Math.min(duration.value, Math.round(video.currentTime * 1000)))
  if (!previewing.value) return
  const decision = previewPosition(currentTime.value, segments.value)
  if (decision.stop) {
    stopPreview()
    video.currentTime = (segments.value.at(-1)?.end ?? 0) / 1000
  }
  else if (decision.seek !== undefined) video.currentTime = decision.seek / 1000
}
function previewTick() {
  updatePlayback()
  if (previewing.value) previewFrame = requestAnimationFrame(previewTick)
}
async function previewTrim() {
  if (previewing.value) { stopPreview(); return }
  const video = sourcePlayer.value?.getVideoElement()
  if (!video || !segments.value.length || busy.value || inputError.value) return
  outputPlayer.value?.getVideoElement()?.pause()
  video.currentTime = segments.value[0]!.start / 1000
  previewing.value = true
  const id = ++previewGeneration
  try {
    await video.play()
    if (id !== previewGeneration) return
    previewTick()
  }
  catch { if (id === previewGeneration) stopPreview() }
}
function seek(time: number) {
  stopPreview()
  const video = sourcePlayer.value?.getVideoElement()
  if (video) video.currentTime = Math.min(duration.value, Math.max(0, time)) / 1000
}
function setTime(which: 'start' | 'end', text: string) {
  if (which === 'start') startDraft.value = text
  else endDraft.value = text
  const value = parseTime(text)
  if (value === undefined || value > duration.value) { inputError.value = 'time'; return }
  let next = { ...range.value, [which]: value }
  if (selectionMode.value === 'fixed') next = moveWindow(range.value, which === 'start' ? value : value - fixedDuration.value, duration.value)
  if (!validRange(next, duration.value)) { inputError.value = 'time'; return }
  inputError.value = null
  range.value = next
}
function setLength(text: string) {
  customDraft.value = text
  const value = parseTime(text)
  const next = value === undefined ? undefined : fixedWindow(range.value.start, value, duration.value)
  if (!next) { inputError.value = 'length'; return }
  inputError.value = null
  fixedDuration.value = value!
  range.value = next
}
function setSelectionMode(value: SelectionMode) {
  selectionMode.value = value
  inputError.value = null
  startDraft.value = formatTime(range.value.start)
  endDraft.value = formatTime(range.value.end)
  if (value === 'fixed') {
    range.value = fixedWindow(range.value.start, fixedDuration.value, duration.value) ?? range.value
    preset.value = DURATION_PRESETS.some(ms => ms === fixedDuration.value) ? String(fixedDuration.value) : 'custom'
    customDraft.value = formatTime(fixedDuration.value)
  }
}
function setPreset(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  preset.value = value
  if (value === 'custom') { customDraft.value = formatTime(fixedDuration.value); return }
  const length = Number(value)
  if (!DURATION_PRESETS.some(ms => ms === length)) return
  const next = fixedWindow(range.value.start, length, duration.value)
  if (next) { fixedDuration.value = length; range.value = next; inputError.value = null }
}
function setAction(value: TrimAction) {
  action.value = value
  if (value === 'remove') mode.value = 'precise'
}
function replace(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  input.value = ''
  if (chosen) { stopPreview(); void select(chosen) }
}
function selectFiles(files: File[]) { if (files[0]) { stopPreview(); void select(files[0]) } }
function invalidFile() { resetTool(); error.value = 'unsupported'; phase.value = 'error' }
function resetTool() { stopPreview(); outputPlayer.value?.getVideoElement()?.pause(); reset(); inputError.value = null; currentTime.value = 0 }
function startProcessing() { stopPreview(); outputPlayer.value?.getVideoElement()?.pause(); if (canExport.value) void process() }
watch(range, () => {
  startDraft.value = formatTime(range.value.start)
  endDraft.value = formatTime(range.value.end)
  inputError.value = selectionMode.value === 'fixed' && preset.value === 'custom' && parseTime(customDraft.value) !== fixedDuration.value ? 'length' : null
  stopPreview()
}, { immediate: true })
watch([action, mode], stopPreview)
watch(file, () => { stopPreview(); inputError.value = null; currentTime.value = 0 })
useAgentDocument(() => { mounted.value = false; resetTool() })
onMounted(() => { mounted.value = true })
onBeforeUnmount(() => { cancelAnimationFrame(previewFrame); previewGeneration++ })
</script>

<template>
  <ToolsTransformToolPage :title="ui.heading" :description="ui.subtitle" :category-name="category.name" category-path="/video-tools">
    <div
      class="trimmer-tool"
      :data-phase="phase"
      :data-busy="busy"
      data-agent-tool="video-trimmer"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="pageMode"
      :data-agent-state="agentState"
      :data-agent-error="agentError"
      :data-agent-byte-limit="byteLimit"
      :data-agent-input-revision="inputRevision"
      :data-agent-input-type="source ? 'video/' + source.container : undefined"
      :data-agent-duration-ms="source?.durationMs"
      :data-agent-execution-id="execution?.id ?? 0"
      :data-agent-execution-revision="execution?.inputRevision"
      :data-agent-effective-selection="source ? selectionMode : undefined"
      :data-agent-effective-action="source ? action : undefined"
      :data-agent-effective-mode="source ? mode : undefined"
      :data-agent-effective-start-ms="source ? range.start : undefined"
      :data-agent-effective-end-ms="source ? range.end : undefined"
      :data-agent-stage="busy ? stage : undefined"
      :data-agent-outcome="outcome"
      v-bind="applied"
    >
      <div v-if="!file" class="trimmer-entrance">
        <FilePicker :accept="ACCEPT" :agent-ids="{ input: 'source-file', trigger: 'choose-file' }" :disabled="busy" :primary-text="ui.select" @select="selectFiles" @invalid="invalidFile" />
        <p class="trimmer-note">{{ t('pages.trimmer.formats', { size: limitLabel }) }}</p>
        <p class="trimmer-note">{{ ui.privacy }}</p>
      </div>

      <section v-if="file" class="trimmer-source" aria-labelledby="trim-original-heading">
        <div class="trimmer-file-row">
          <div class="trimmer-file-title"><h2 id="trim-original-heading">{{ ui.original }}</h2><p translate="no" :title="file.name">{{ file.name }}</p></div>
          <div class="trimmer-file-actions">
            <UButton color="neutral" variant="outline" icon="i-lucide-arrow-left-right" :disabled="busy" data-action="replace" data-agent-id="replace" @click="replaceInput?.click()">{{ t('common.replace') }}</UButton>
            <UButton color="neutral" variant="ghost" icon="i-lucide-x" :disabled="busy" data-action="remove-file" @click="resetTool">{{ ui.removeFile }}</UButton>
          </div>
          <input ref="replaceInput" type="file" class="sr-only" tabindex="-1" aria-hidden="true" :accept="ACCEPT" :disabled="busy" data-action="replace-input" data-agent-id="replace-input" @change="replace">
        </div>
        <div v-if="source" class="trimmer-stage">
          <VideoSourcePreview ref="sourcePlayer" :file="file" :muted="false" :label="ui.original" @timeupdate="updatePlayback" @pause="stopPreview" @ended="stopPreview" @error="stopPreview(); error = 'unplayable'" @play="outputPlayer?.getVideoElement()?.pause()" />
        </div>
        <dl class="trimmer-metadata">
          <div><dt>{{ ui.fileSize }}</dt><dd>{{ formatImageBytes(file.size) }}</dd></div>
          <template v-if="source">
            <div><dt>{{ ui.duration }}</dt><dd data-value="source-duration" data-agent-id="duration">{{ formatTime(duration) }}</dd></div>
            <div><dt>{{ ui.resolution }}</dt><dd>{{ source.width }} × {{ source.height }}</dd></div>
            <div><dt>{{ ui.format }}</dt><dd>{{ source.container.toUpperCase() }}</dd></div>
          </template>
        </dl>
        <p v-if="file.size > byteLimit / 2" class="trimmer-notice">{{ ui.large }}</p>
      </section>

      <form v-if="source" class="trimmer-editor" @submit.prevent="startProcessing">
        <VideoTrimTimeline v-model="range" :duration="duration" :current="currentTime" :action="action" :fixed="selectionMode === 'fixed'" :disabled="busy" @seek="seek" />
        <fieldset class="trimmer-controls" :disabled="busy">
          <fieldset class="trimmer-options">
            <legend>{{ ui.selectionMode }}</legend>
            <div class="trimmer-choice-row">
              <label><input type="radio" name="selection-mode" value="free" :checked="selectionMode === 'free'" data-selection="free" data-agent-id="selection-free" @change="setSelectionMode('free')">{{ ui.free }}</label>
              <label><input type="radio" name="selection-mode" value="fixed" :checked="selectionMode === 'fixed'" data-selection="fixed" @change="setSelectionMode('fixed')">{{ ui.fixed }}</label>
            </div>
            <div v-if="selectionMode === 'fixed'" class="trimmer-fixed-row">
              <label for="trim-preset">{{ ui.fixedLength }}<select id="trim-preset" :value="preset" @change="setPreset"><option v-for="ms in DURATION_PRESETS" :key="ms" :value="String(ms)" :disabled="ms > duration">{{ t('pages.trimmer.preset', { seconds: ms / 1000 }) }}</option><option value="custom">{{ ui.custom }}</option></select></label>
              <label v-if="preset === 'custom'" for="trim-custom">{{ ui.customLength }}<input id="trim-custom" :value="customDraft" type="text" inputmode="text" maxlength="12" autocomplete="off" spellcheck="false" :aria-invalid="inputError === 'length'" aria-describedby="trim-time-hint trim-input-error" @input="setLength(($event.target as HTMLInputElement).value)"></label>
            </div>
          </fieldset>

          <div class="trimmer-times">
            <label for="trim-start">{{ ui.start }}<input id="trim-start" data-agent-id="start" :value="startDraft" type="text" inputmode="text" maxlength="12" autocomplete="off" spellcheck="false" :aria-invalid="inputError === 'time'" aria-describedby="trim-time-hint trim-input-error" @input="setTime('start', ($event.target as HTMLInputElement).value)"></label>
            <label for="trim-end">{{ ui.end }}<input id="trim-end" data-agent-id="end" :value="endDraft" type="text" inputmode="text" maxlength="12" autocomplete="off" spellcheck="false" :aria-invalid="inputError === 'time'" aria-describedby="trim-time-hint trim-input-error" @input="setTime('end', ($event.target as HTMLInputElement).value)"></label>
            <label>{{ ui.selected }}<output data-value="selected-duration">{{ formatTime(selectedDuration) }}</output></label>
          </div>
          <p id="trim-time-hint" class="trimmer-note">{{ ui.timeHint }}</p>
          <p v-if="inputError" id="trim-input-error" class="trimmer-error" role="alert">{{ inputError === 'time' ? ui.invalidTime : ui.invalidLength }}</p>

          <div class="trimmer-mode-grid">
            <fieldset class="trimmer-options">
              <legend>{{ ui.action }}</legend>
              <div class="trimmer-choice-row">
                <label><input type="radio" name="trim-action" :checked="action === 'keep'" value="keep" data-trim-action="keep" data-agent-id="action-keep" @change="setAction('keep')">{{ ui.keep }}</label>
                <label><input type="radio" name="trim-action" :checked="action === 'remove'" value="remove" data-trim-action="remove" @change="setAction('remove')">{{ ui.remove }}</label>
              </div>
            </fieldset>
            <fieldset class="trimmer-options">
              <legend>{{ ui.mode }}</legend>
              <div class="trimmer-choice-row">
                <label :class="{ unavailable: action === 'remove' }"><input v-model="mode" type="radio" name="trim-mode" value="fast" :disabled="action === 'remove'" aria-describedby="trim-mode-hint" data-mode="fast">{{ ui.fast }}</label>
                <label :class="{ unavailable: !capabilities?.precise }"><input v-model="mode" type="radio" name="trim-mode" value="precise" :disabled="!capabilities?.precise" aria-describedby="trim-mode-hint" data-mode="precise" data-agent-id="mode-precise">{{ ui.precise }}</label>
              </div>
            </fieldset>
          </div>
          <p id="trim-mode-hint" class="trimmer-note">{{ action === 'remove' ? ui.removeHint : mode === 'fast' ? ui.fastHint : ui.preciseHint }}</p>
          <p v-if="!capabilities?.precise" class="trimmer-notice">{{ ui.encoderHint }}</p>
          <p v-else-if="action === 'remove'" class="trimmer-note">{{ ui.preciseHint }}</p>
          <p class="trimmer-note">{{ ui.tracks }}</p>

          <div class="trimmer-summary"><span>{{ ui.output }} <strong data-value="expected-duration">{{ formatTime(expectedDuration) }}</strong></span><span>{{ ui.outputFormat }} <strong>{{ outputFormat }}</strong></span></div>
          <p v-if="!expectedDuration" class="trimmer-error" role="alert">{{ ui.emptyOutput }}</p>
          <div class="trimmer-actions">
            <UButton type="button" color="neutral" variant="outline" :icon="previewing ? 'i-lucide-pause' : 'i-lucide-play'" :disabled="!expectedDuration || !!inputError" data-action="preview" data-agent-id="preview" @click="previewTrim">{{ previewing ? ui.stopPreview : ui.preview }}</UButton>
            <UButton type="submit" color="neutral" icon="i-lucide-scissors" :disabled="!canExport" data-action="trim" data-agent-id="submit">{{ ui.trim }}</UButton>
          </div>
          <p class="trimmer-note">{{ ui.previewHint }}</p>
        </fieldset>
      </form>

      <section v-if="busy" class="trimmer-status trimmer-card" aria-live="polite" :aria-label="ui.progress">
        <p>{{ t(`pages.trimmer.${stage}`) }}</p>
        <progress :aria-label="ui.progress" />
        <UButton color="neutral" variant="outline" data-action="cancel" data-agent-id="cancel" @click="stopPreview(); cancel()">{{ t('common.cancel') }}</UButton>
      </section>
      <div v-if="error && !busy" class="trimmer-error-block" role="alert" :data-trim-error="error">
        <p class="trimmer-error">{{ t(`pages.trimmer.errors.${error}`, { size: limitLabel }) }}</p>
        <UButton v-if="file && !source" color="neutral" variant="outline" data-action="retry" @click="retry">{{ t('common.tryAgain') }}</UButton>
      </div>
      <p v-else-if="phase === 'cancelled'" class="trimmer-note" role="status">{{ ui.cancelled }}</p>
      <UButton v-if="file && !source && !busy && phase === 'cancelled'" color="neutral" variant="outline" data-action="retry" @click="retry">{{ t('common.tryAgain') }}</UButton>
      <p v-else-if="phase === 'ready'" class="trimmer-note" role="status">{{ ui.ready }}</p>

      <section v-if="result" class="trimmer-card trimmer-result" aria-labelledby="trim-result-heading" :data-stale="stale" :data-agent-id="outcome ? 'result' : undefined" v-bind="resultBinding">
        <div class="trimmer-file-row"><div class="trimmer-file-title"><h2 id="trim-result-heading">{{ ui.result }}</h2><p translate="no" :title="result.name">{{ result.name }}</p></div><span class="trimmer-complete" role="status">{{ ui.completed }}</span></div>
        <div class="trimmer-stage"><VideoSourcePreview ref="outputPlayer" :file="result.file" :muted="false" :label="ui.result" @play="stopPreview" @error="error = 'output'" /></div>
        <p class="trimmer-note">{{ ui.resultNote }}</p>
        <dl class="trimmer-metadata">
          <div><dt>{{ ui.actualDuration }}</dt><dd data-value="actual-duration">{{ formatTime(result.summary.durationMs) }}</dd></div>
          <div><dt>{{ ui.fileSize }}</dt><dd>{{ formatImageBytes(result.file.size) }}</dd></div>
          <div><dt>{{ ui.outputFormat }}</dt><dd>{{ result.summary.container.toUpperCase() }}</dd></div>
          <div><dt>{{ ui.resolution }}</dt><dd>{{ result.summary.width }} × {{ result.summary.height }}</dd></div>
        </dl>
        <div class="trimmer-source-ranges"><span>{{ ui.actualRange }}</span><span v-for="(segment, index) in result.segments" :key="index" translate="no">{{ formatTime(segment.start) }} – {{ formatTime(segment.end) }}</span></div>
        <p v-if="stale" class="trimmer-notice" role="status">{{ ui.stale }}</p>
        <p v-else-if="result.mode === 'fast'" class="trimmer-note">{{ ui.fastHint }}</p>
        <UButton color="neutral" icon="i-lucide-download" :disabled="!validResult" data-action="download" :data-agent-id="outcome ? 'download' : undefined" v-bind="resultBinding" @click="download">{{ ui.download }}</UButton>
      </section>
      <UButton v-if="file" class="trimmer-reset" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" data-action="reset" data-agent-id="reset" @click="resetTool">{{ ui.reset }}</UButton>
    </div>

    <div v-if="!isAgentMode" class="trimmer-content">
      <section><h2>{{ content.introTitle }}</h2><p>{{ content.introBody }}</p></section>
      <section><h2>{{ content.howTitle }}</h2><p>{{ content.howBody }}</p></section>
      <section><h2>{{ content.faqTitle }}</h2><div v-for="(item, id) in content.faq" :key="id"><h3>{{ item.question }}</h3><p>{{ item.answer }}</p></div></section>
    </div>
    <ToolsFacts v-if="!isAgentMode" id="video-trimmer" :omit="['how']" />
    <ToolsGuide v-if="!isAgentMode" id="video-trimmer" :related-title="ui.related" />
  </ToolsTransformToolPage>
</template>

<style scoped>
.trimmer-tool, .trimmer-entrance { width: 100%; min-width: 0; max-width: 960px; margin-inline: auto; }
.trimmer-source { margin-bottom: 20px; }
.trimmer-file-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; min-width: 0; }
.trimmer-file-title { flex: 1 1 220px; min-width: 0; }
.trimmer-tool h2 { margin: 0 0 4px; font-size: 15px; line-height: 22px; font-weight: 600; color: var(--color-on-surface); }
.trimmer-file-title p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trimmer-file-actions { display: flex; align-items: center; flex-wrap: wrap; flex: 0 0 auto; gap: 8px; max-width: 100%; }
.trimmer-stage { height: clamp(200px, 48vw, 430px); overflow: hidden; background: #111318; border: 1px solid var(--color-outline-variant); border-radius: 18px; }
.trimmer-metadata { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 14px 0; }
.trimmer-metadata div { min-width: 0; }
.trimmer-metadata dt { color: var(--color-secondary); font-size: 11px; line-height: 18px; }
.trimmer-metadata dd { margin: 2px 0 0; color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.trimmer-controls, .trimmer-card { min-width: 0; padding: 22px; margin: 18px 0 0; border: 1px solid var(--color-outline-variant); border-radius: 18px; background: white; box-shadow: 0 1px 4px rgb(21 21 25 / 3%); }
.trimmer-controls:disabled { opacity: .6; }
.trimmer-options { min-width: 0; margin: 0; padding: 0; border: 0; }
.trimmer-options legend { margin-bottom: 8px; font-size: 13px; font-weight: 600; line-height: 20px; }
.trimmer-choice-row { display: flex; flex-wrap: wrap; gap: 8px; }
.trimmer-choice-row label { display: flex; align-items: center; flex: 1 1 120px; min-width: 0; gap: 8px; min-height: 44px; padding: 10px 12px; border: 1px solid var(--color-outline-variant); border-radius: 9px; font-size: 13px; line-height: 20px; cursor: pointer; overflow-wrap: anywhere; }
.trimmer-choice-row label:has(input:checked) { border-color: var(--color-primary); background: var(--color-primary-fixed); }
.trimmer-choice-row label.unavailable { opacity: .5; cursor: default; }
.trimmer-choice-row input { flex-shrink: 0; width: 16px; height: 16px; margin: 0; accent-color: var(--color-primary); }
.trimmer-fixed-row, .trimmer-times { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 18px; }
.trimmer-fixed-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.trimmer-fixed-row label, .trimmer-times label { display: grid; min-width: 0; gap: 7px; color: var(--color-secondary); font-size: 12px; line-height: 20px; }
.trimmer-times input, .trimmer-times output, .trimmer-fixed-row input, .trimmer-fixed-row select { display: block; width: 100%; min-width: 0; min-height: 44px; padding: 10px 12px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; font-variant-numeric: tabular-nums; }
.trimmer-times output { background: var(--color-surface-container-low); }
.trimmer-tool input[aria-invalid="true"] { border-color: var(--color-error); }
.trimmer-mode-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 24px; }
.trimmer-tool .trimmer-note { margin-top: 10px; color: var(--color-secondary); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }
.trimmer-tool .trimmer-notice { margin-top: 12px; padding: 10px 12px; border-radius: 8px; color: var(--color-on-surface-variant); background: var(--color-surface-container); font-size: 12px; line-height: 1.6; }
.trimmer-tool .trimmer-error { margin: 10px 0; color: var(--color-error); font-size: 13px; line-height: 1.6; }
.trimmer-summary { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px 24px; margin-top: 20px; padding-block: 16px; border-top: 1px solid var(--color-outline-variant); color: var(--color-secondary); font-size: 12px; line-height: 20px; }
.trimmer-summary strong { display: block; color: var(--color-on-surface); font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums; }
.trimmer-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.trimmer-tool :deep(button:not(.timeline-handle):not(.timeline-move):not(.file-picker-well)) { min-height: 44px; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.trimmer-status { display: grid; justify-items: start; gap: 12px; }
.trimmer-status progress { width: 100%; height: 6px; accent-color: var(--color-primary); }
.trimmer-error-block { margin: 16px 0; }
.trimmer-result { display: grid; gap: 10px; }
.trimmer-result > :deep(button) { justify-self: start; }
.trimmer-result .trimmer-metadata { margin-block: 8px; }
.trimmer-complete { color: var(--color-primary); font-size: 12px; }
.trimmer-source-ranges { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--color-secondary); font-size: 11px; line-height: 18px; font-variant-numeric: tabular-nums; }
.trimmer-source-ranges > span:not(:first-child) { overflow-wrap: anywhere; }
.trimmer-reset { margin-top: 16px; }
.trimmer-content { min-width: 0; margin-top: 40px; overflow-wrap: anywhere; }
.trimmer-content section { margin-top: 28px; }
.trimmer-content h2 { margin: 0 0 10px; color: var(--color-on-surface); font-size: 18px; line-height: 1.5; font-weight: 600; }
.trimmer-content h3 { margin: 18px 0 7px; color: var(--color-on-surface-variant); font-size: 14px; line-height: 1.5; font-weight: 600; }
@media (max-width: 767px) { .trimmer-controls, .trimmer-card { padding: 16px; } .trimmer-mode-grid { grid-template-columns: minmax(0, 1fr); gap: 18px; } }
@media (max-width: 639px) { .trimmer-times, .trimmer-fixed-row { grid-template-columns: minmax(0, 1fr); } .trimmer-metadata { grid-template-columns: repeat(2, minmax(0, 1fr)); } .trimmer-file-title { flex-basis: 100%; } .trimmer-file-actions { flex-shrink: 1; } .trimmer-actions > :deep(button) { flex: 1 1 100%; justify-content: center; } .trimmer-result :deep(button) { width: 100%; justify-content: center; } }
</style>
