<script setup lang="ts">
import { agentContractVersion } from '~/agent/contract'
import VideoTrimTimeline from '~/components/video/VideoTrimTimeline.vue'
import { audioFormats, bitrates } from '~/processing/audio-trimmer/audio'
import { formatBinaryBytes } from '~/processing/image-compression/image'
import { formatTime, previewPosition, retainedSegments } from '~/processing/video-trimmer/range'

definePageMeta({ layout: 'default', key: 'audio-trimmer' })
const { t, messages } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const tool = useLocalizedTool('audio-trimmer')
const category = useCategoryCopy('audio-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
const ui = computed(() => messages.value.pages.audioTrim)
const trim = computed(() => messages.value.pages.trimmer)
const {
  file, source, url, limit, state, revision, execution, executedRevision, busy, error, agentError, issue,
  start, end, range, options, plan, current, peaks, drawing, select, submit, download, cancel, reset,
} = useAudioTrimmer()
const accept = '.mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a'
const replace = useTemplateRef<HTMLInputElement>('replace')
const player = useTemplateRef<HTMLAudioElement>('player')
const output = useTemplateRef<HTMLAudioElement>('output')
const position = ref(0)
const zoom = ref(1)
const viewport = useTemplateRef<HTMLElement>('viewport')
watch(zoom, () => {
  const el = viewport.value
  if (el && source.value) el.scrollLeft = el.scrollWidth * range.value.start / source.value.duration - el.clientWidth / 4
}, { flush: 'post' })
const previewing = ref(false)
const loop = ref(false)
const playbackError = ref(false)
const parts = computed(() => retainedSegments(range.value, source.value?.duration ?? 0, options.action))
const binding = computed(() => {
  if (!current.value) return {}
  const { settings, duration, size, revision, id } = current.value
  return {
    'data-agent-input-revision': revision, 'data-agent-execution-id': id, 'data-agent-outcome': 'trimmed',
    'data-agent-applied-start-ms': settings.range.start, 'data-agent-applied-end-ms': settings.range.end,
    'data-agent-applied-action': settings.action, 'data-agent-applied-format': settings.format,
    'data-agent-applied-gain': settings.gain, 'data-agent-applied-fade-in': String(settings.fadeIn),
    'data-agent-applied-fade-out': String(settings.fadeOut), 'data-agent-output-duration-ms': duration,
    'data-agent-output-bytes': size, 'data-agent-applied-bitrate': settings.format === 'wav' ? undefined : settings.bitrate,
  }
})
const wave = computed(() => {
  if (!peaks.value?.length) return ''
  const values = peaks.value
  const bars = Math.min(512 * zoom.value, values.length)
  return Array.from({ length: bars }, (_, i) => {
    const peak = Math.max(...values.slice(Math.floor(i * values.length / bars), Math.floor((i + 1) * values.length / bars)))
    const y = Math.max(0.6, Math.sqrt(peak) * 42)
    return `M${(i + 0.5) * 1024 * zoom.value / bars} ${45 - y}v${y * 2}`
  }).join('')
})
let frame = 0
let generation = 0
function stop() {
  generation++
  previewing.value = false
  player.value?.pause()
  cancelAnimationFrame(frame)
}
function seek(ms: number) {
  stop()
  if (player.value) player.value.currentTime = ms / 1000
}
function tick() {
  const audio = player.value
  if (!audio || !previewing.value) return
  if (audio.paused && !audio.ended) { stop(); return }
  position.value = Math.round(audio.currentTime * 1000)
  const next = previewPosition(position.value, parts.value)
  if (next.stop || audio.ended) {
    stop()
    if (loop.value) void preview()
    return
  }
  if (next.seek !== undefined) audio.currentTime = next.seek / 1000
  frame = requestAnimationFrame(tick)
}
async function preview() {
  if (previewing.value) { stop(); return }
  if (!player.value || !parts.value.length || issue.value) return
  output.value?.pause()
  seek(parts.value[0]!.start)
  const id = generation
  previewing.value = true
  try {
    await player.value.play()
    if (generation === id) tick()
  }
  catch { if (generation === id) { stop(); playbackError.value = true } }
}
function change(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  input.value = ''
  if (chosen) select(chosen)
}
watch([revision, start, end, () => options.action, busy], stop, { flush: 'sync' })
watch(revision, () => { position.value = 0; zoom.value = 1; playbackError.value = false; loop.value = false })
onBeforeUnmount(stop)
</script>

<template>
  <ToolsTransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/audio-tools">
    <div
      class="audio-tool" data-agent-tool="audio-trimmer" :data-agent-version="agentContractVersion" :data-agent-mode="mode"
      :data-agent-state="state" :data-agent-error="agentError" :data-agent-byte-limit="limit" :data-agent-stage="busy ? state : undefined"
      :data-agent-input-revision="revision" :data-agent-input-type="source && audioFormats[source.format]" :data-agent-duration-ms="source?.duration"
      :data-agent-execution-id="execution" :data-agent-execution-revision="executedRevision"
      :data-agent-effective-start-ms="plan && range.start" :data-agent-effective-end-ms="plan && range.end"
      :data-agent-effective-action="source && options.action" :data-agent-effective-format="source && options.format"
      :data-agent-effective-bitrate="source && options.format !== 'wav' ? options.bitrate : undefined"
      :data-agent-effective-gain="source && options.gain" :data-agent-effective-fade-in="source && String(options.fadeIn)"
      :data-agent-effective-fade-out="source && String(options.fadeOut)" v-bind="binding"
    >
      <div v-if="!file" class="entrance">
        <FilePicker :accept="accept" :max-file-size="limit" :agent-ids="{ input: 'source-file', trigger: 'choose-file' }" :primary-text="ui.select" @select="select($event[0])" @invalid="select($event.code === 'size' ? $event.files[0] : undefined)" />
        <p>MP3 · WAV · M4A (AAC) · {{ t('pages.audioTrim.limit', { size: formatBinaryBytes(limit) }) }}</p>
      </div>
      <div v-else class="row">
        <div class="identity">
          <strong translate="no" :title="file.name">{{ file.name }}</strong>
          <p>{{ formatBinaryBytes(file.size) }} <template v-if="source">· {{ source.format.toUpperCase() }} · {{ source.rate }} Hz · {{ formatTime(source.duration) }}</template></p>
        </div>
        <UButton color="neutral" variant="outline" icon="i-lucide-arrow-left-right" @click="replace?.click()">{{ t('common.replace') }}</UButton>
        <input ref="replace" class="sr-only" tabindex="-1" aria-hidden="true" type="file" :accept="accept" data-agent-id="replace-input" @change="change">
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" data-agent-id="reset" @click="reset">{{ t('common.clear') }}</UButton>
      </div>
      <template v-if="source">
        <audio ref="player" :key="revision" :src="url" controls preload="metadata" :aria-label="tool.name" @play="output?.pause()" @timeupdate="position = Math.round(player!.currentTime * 1000)" @error="playbackError = true" />
        <div v-if="!isAgentMode" class="zoom">
          <label>{{ ui.zoom }}<select v-model="zoom" data-zoom><option v-for="z in [1, 2, 4, 8]" :key="z" :value="z">{{ z }}×</option></select></label>
        </div>
        <div ref="viewport" class="viewport">
          <VideoTrimTimeline v-model="range" :style="{ width: (zoom * 100) + '%' }" :duration="source.duration" :label="ui.timeline" :current="position" :action="options.action" :fixed="false" :disabled="busy" @seek="seek">
            <svg v-if="wave" class="wave" :viewBox="`0 0 ${1024 * zoom} 90`" preserveAspectRatio="none" aria-hidden="true"><path :d="wave" stroke="currentColor" stroke-width="1.4" /></svg>
          </VideoTrimTimeline>
        </div>
        <p v-if="!isAgentMode && !wave && !busy" role="status">{{ drawing ? ui.drawing : ui.noWave }}</p>
        <fieldset class="panel" :disabled="busy">
          <div class="row">
            <label>{{ trim.start }}<input v-model="start" type="text" maxlength="12" data-agent-id="start" spellcheck="false" :aria-invalid="issue === 'range'"></label>
            <label>{{ trim.end }}<input v-model="end" type="text" maxlength="12" data-agent-id="end" spellcheck="false" :aria-invalid="issue === 'range'"></label>
            <label><input v-model="options.action" type="radio" name="action" value="keep" data-agent-id="action-keep">{{ trim.keep }}</label>
            <label><input v-model="options.action" type="radio" name="action" value="remove" data-agent-id="action-remove">{{ trim.remove }}</label>
          </div>
          <div class="row">
            <UButton color="neutral" variant="outline" :disabled="!!issue || busy || playbackError" :icon="previewing ? 'i-lucide-square' : 'i-lucide-play'" data-agent-id="preview" @click="preview">{{ previewing ? trim.stopPreview : ui.preview }}</UButton>
            <label><input v-model="loop" type="checkbox">{{ ui.loop }}</label>
            <p v-if="plan">{{ trim.output }} · {{ formatTime(plan.duration) }}</p>
          </div>
          <div class="row settings">
            <label>{{ trim.outputFormat }}<select v-model="options.format" data-agent-id="format"><option v-for="(_, f) in audioFormats" :key="f" :value="f">{{ f.toUpperCase() }}</option></select></label>
            <label v-if="options.format !== 'wav'">{{ ui.bitrate }}<select v-model="options.bitrate" data-agent-id="bitrate"><option v-for="b in bitrates" :key="b" :value="b">{{ b }} kbps</option></select></label>
            <label>{{ ui.gain }} {{ options.gain }}%<input v-model.number="options.gain" type="range" min="0" max="200" data-agent-id="gain"></label>
            <label><input v-model="options.fadeIn" type="checkbox" data-agent-id="fade-in">{{ ui.fadeIn }}</label>
            <label><input v-model="options.fadeOut" type="checkbox" data-agent-id="fade-out">{{ ui.fadeOut }}</label>
          </div>
          <div class="row">
            <UButton icon="i-lucide-scissors" :disabled="busy || !!issue" data-agent-id="submit" @click="submit">{{ ui.export }}</UButton>
            <p>{{ ui.effects }}</p>
          </div>
        </fieldset>
      </template>
      <div v-if="busy" class="row">
        <p role="status">{{ source ? ui.exporting : ui.reading }}</p>
        <UButton color="neutral" variant="outline" data-agent-id="cancel" @click="cancel">{{ t('common.cancel') }}</UButton>
      </div>
      <p v-if="state === 'cancelled'" role="status">{{ trim.cancelled }}</p>
      <UButton v-if="file && !source && !busy" color="neutral" variant="outline" class="justify-self-start" @click="select(file)">{{ t('common.tryAgain') }}</UButton>
      <p v-if="error || issue || playbackError" role="alert">{{ error === 'size' ? t('pages.audioTrim.size', { size: formatBinaryBytes(limit) }) : ui[error || issue || 'playback'] }}</p>
      <section v-if="current" class="panel" data-agent-id="result" v-bind="binding">
        <div class="row">
          <strong role="status">{{ ui.result }} · {{ current.settings.format.toUpperCase() }}</strong>
          <p>{{ formatTime(current.duration) }} · {{ formatBinaryBytes(current.size) }}</p>
          <UButton color="neutral" icon="i-lucide-download" data-agent-id="download" v-bind="binding" @click="download">{{ t('common.download') }}</UButton>
        </div>
        <audio ref="output" :src="current.url" :aria-label="ui.result" controls preload="metadata" @play="stop" />
      </section>
    </div>
    <ToolsFacts v-if="!isAgentMode" id="audio-trimmer" />
    <ToolsGuide v-if="!isAgentMode" id="audio-trimmer" />
  </ToolsTransformToolPage>
</template>

<style scoped>
.audio-tool, .panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; }
.entrance { width: 100%; max-width: 960px; margin-inline: auto; text-align: center; }
.entrance p { margin-top: 12px; }
.row, label { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 18px; min-width: 0; font-size: 13px; }
.identity { min-width: 0; flex: 1 1 240px; }
.identity strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel { padding: clamp(12px, 3vw, 24px); background: white; border: 1px solid var(--color-outline-variant); border-radius: 16px; }
label { gap: 8px; min-height: 40px; cursor: pointer; }
.settings { padding-top: 16px; border-top: 1px solid var(--color-outline-variant); }
select, input[type="text"] { padding: 8px 10px; height: 42px; border-radius: 8px; border: 1px solid var(--color-outline-variant); background: white; font-variant-numeric: tabular-nums; }
input[type="text"] { width: 136px; }
input { accent-color: var(--color-primary); }
audio { display: block; width: 100%; min-width: 0; }
.zoom { display: flex; justify-content: flex-end; }
.viewport { min-width: 0; overflow-x: auto; container-type: inline-size; }
.viewport :deep(.timeline-hint), .viewport :deep(.timeline-footer), .viewport :deep(.timeline-move) { position: sticky; left: 24px; max-width: calc(100cqw - 50px); }
.wave { position: absolute; inset: 5px 0; pointer-events: none; width: 100%; height: 86px; color: var(--color-primary); }
.audio-tool :deep(.timeline-rail), .audio-tool :deep(.timeline-window) { top: 4px; height: 88px; }
.audio-tool :deep(.timeline-playhead) { top: 3px; height: 90px; }
.audio-tool p[role="alert"] { color: var(--color-error); }
@media (max-width: 639px) {
  .panel label { width: 100%; justify-content: space-between; min-height: 44px; }
  label:has(input[type="checkbox"], input[type="radio"]) { justify-content: flex-start; }
  select, input[type="text"] { font-size: 16px; width: 148px; }
  .audio-tool :deep(button:not(.timeline-handle)) { min-height: 44px; max-width: 100%; white-space: normal; }
}
</style>
