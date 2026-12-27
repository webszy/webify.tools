<script setup lang="ts">
import type { AgentErrorCode, AgentToolState } from '~/agent/contract'
import type { PreviewImage } from '~/components/image/types'
import ToolStory from '~/components/tools/ToolStory.vue'
import { ProcessingError } from '~/processing/errors'
import type { ProcessingProgress } from '~/processing/types'
import { VideoFrameExtractorProcessor } from '~/processing/video-frame-extractor/processor'
import { readVideoMetadata } from '~/processing/video-frame-extractor/video'
import { formatTimestamp, frameFilename, generateFrameTimestamps } from '~/processing/video-frame-extractor/timestamps'
import type { ExtractedVideoFrame, FrameSelection, VideoMetadata } from '~/processing/video-frame-extractor/types'
import { createZipArchive } from '~/utils/zip'

// All browser resources are created in user actions, never during SSR.
definePageMeta({ layout: 'default' })
const { t, tp, localePath } = useI18n()
const { isAgentMode } = useAgentMode()
const tool = useLocalizedTool('video-frame-extractor')
const category = useCategoryCopy('video-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/video-tools') },
    { name: tool.value.name, path: localePath('/video-tools/video-frame-extractor') },
  ])
}
const userMessage = useUserMessage()

const file = shallowRef<File | null>(null)
const metadata = shallowRef<VideoMetadata | null>(null)
const frames = shallowRef<(ExtractedVideoFrame & { url: string })[]>([])
const previewOpen = ref(false)
const previewIndex = ref(0)
const previewItems = computed<PreviewImage[]>(() => frames.value.map((frame, index) => ({
  id: frame.index,
  src: frame.url,
  alt: t('pages.frames.alt', { index: frame.index + 1, time: formatTimestamp(frame.timestamp) }),
  label: formatTimestamp(frame.timestamp),
  meta: `${index + 1} / ${frames.value.length}`,
})))
const previewFrame = computed(() => frames.value[previewIndex.value])

function openPreview(index: number, event: MouseEvent) {
  // WebKit does not focus buttons on pointer click; preserve the actual tile.
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewIndex.value = index
  previewOpen.value = true
}

const state = ref<'idle' | 'reading' | 'ready' | 'processing' | 'done' | 'stale' | 'cancelled' | 'error'>('idle')
const mode = ref<'interval' | 'count'>('count')
const frameCount = ref(10)
const intervalSeconds = ref(1)
const progress = ref<ProcessingProgress>({ value: 0 })
const error = ref('')
const downloading = ref(false)
const downloadError = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
let controller: AbortController | undefined
let downloadController: AbortController | undefined
let archiveUrl = ''
let archiveTimer: ReturnType<typeof setTimeout> | undefined
let generation = 0
const processing = computed(() => state.value === 'processing')
const selection = computed<FrameSelection>(() => mode.value === 'count'
  ? { mode: 'count', frameCount: Number(frameCount.value) }
  : { mode: 'interval', intervalSeconds: Number(intervalSeconds.value) })
watch(selection, () => {
  if (!frames.value.length && !processing.value) return
  generation++
  controller?.abort()
  controller = undefined
  clearFrames()
  state.value = 'stale'
}, { flush: 'sync' })
const plan = computed(() => {
  if (!metadata.value) return { timestamps: [], error: '' }
  try { return { timestamps: generateFrameTimestamps(metadata.value.duration, selection.value), error: '' } }
  catch (cause) { return { timestamps: [], error: cause instanceof Error ? cause.message : 'Check your settings.' } }
})
const trigger = ref<'auto' | 'manual'>('auto')
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (downloadError.value) return 'download_start_failed'
  if (state.value === 'error') return metadata.value ? 'processing_failed' : 'input_read_failed'
  if (plan.value.error) return 'invalid_input'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (agentError.value) return 'error'
  if (state.value === 'done') return frames.value.length ? 'completed' : 'ready'
  return state.value
})
const parameters = computed(() => ({
  mode: mode.value,
  'frame-count': selection.value.mode === 'count' ? selection.value.frameCount : undefined,
  'interval-seconds': selection.value.mode === 'interval' ? selection.value.intervalSeconds : undefined,
}))
const { revision, start, resultIdentity, samplingBinding } = useVideoSamplingContract(metadata, parameters, agentState, agentError, reset)
const resultBinding = computed(() => resultIdentity.value && {
  ...resultIdentity.value,
  'data-agent-applied-trigger': trigger.value,
  'data-agent-outcome': 'frames',
  'data-agent-output-count': frames.value.length,
  'data-agent-output-bytes': frames.value.reduce((total, frame) => total + frame.blob.size, 0),
})
const completed = computed(() => Math.round(progress.value.value * plan.value.timestamps.length))
const fileSize = computed(() => {
  const bytes = file.value?.size ?? 0
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
})

function clearFrames() {
  // Close before the result owner releases its URLs, including re-extract/reset.
  previewOpen.value = false
  previewIndex.value = 0
  downloadController?.abort()
  downloadController = undefined
  downloading.value = false
  downloadError.value = ''
  releaseArchive()
  for (const frame of frames.value) URL.revokeObjectURL(frame.url)
  frames.value = []
}

function guardFrame(event: MouseEvent, frame: ExtractedVideoFrame) {
  if (state.value !== 'done' || frames.value[frame.index] !== frame || (isAgentMode.value && !resultBinding.value)) {
    event.preventDefault()
  }
}

function releaseArchive() {
  clearTimeout(archiveTimer)
  if (archiveUrl) URL.revokeObjectURL(archiveUrl)
  archiveUrl = ''
}

async function downloadAll(event: MouseEvent) {
  const button = event.currentTarget
  const batch = frames.value
  if (state.value !== 'done' || downloading.value || !batch.length || !(button instanceof HTMLButtonElement) || !button.isConnected) return
  if (isAgentMode.value && !resultBinding.value) return
  const current = new AbortController()
  downloadController = current
  downloading.value = true
  downloadError.value = ''
  const sourceName = file.value?.name.replace(/\.[^.]+$/, '') || 'video'
  try {
    const archive = await createZipArchive(batch.map(frame => ({
      name: frameFilename(frame.index, frame.timestamp), blob: frame.blob,
    })), current.signal)
    if (current.signal.aborted || downloadController !== current || batch !== frames.value || state.value !== 'done') return
    if (isAgentMode.value && !resultBinding.value) return
    releaseArchive()
    archiveUrl = URL.createObjectURL(archive)
    const link = document.createElement('a')
    link.href = archiveUrl
    link.download = `${sourceName}-frames.zip`
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    // Give the native download time to consume the URL; replacement/unmount also cleans it.
    archiveTimer = setTimeout(releaseArchive, 60_000)
  }
  catch {
    if (downloadController === current) releaseArchive()
    if (!current.signal.aborted) downloadError.value = 'Unable to prepare the ZIP. Try again.'
  }
  finally {
    if (downloadController === current) {
      downloadController = undefined
      downloading.value = false
    }
  }
}

function reset() {
  revision.value++
  generation++
  controller?.abort()
  controller = undefined
  clearFrames()
  file.value = null
  metadata.value = null
  error.value = ''
  progress.value = { value: 0 }
  state.value = 'idle'
}

async function replaceVideo() {
  reset()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus()
}

function messageFor(cause: unknown) {
  if (cause instanceof ProcessingError && ['unsupported-format', 'invalid-input'].includes(cause.code)) return cause.message
  return 'Unable to extract frames from this video. Try again or choose another video.'
}

function invalidSelection() {
  reset()
  state.value = 'error'
}

async function selectVideo(files: File[]) {
  if (!files[0]) return
  reset()
  const token = generation
  const current = new AbortController()
  controller = current
  file.value = files[0]
  state.value = 'reading'
  try {
    const info = await readVideoMetadata(files[0], current.signal)
    if (token !== generation || current.signal.aborted) return
    metadata.value = info
    state.value = 'ready'
    mode.value = 'count'
    frameCount.value = 10
    await extract('auto')
  }
  catch (cause) {
    if (token !== generation) return
    error.value = messageFor(cause)
    file.value = null
    state.value = 'error'
  }
  finally { if (token === generation) controller = undefined }
}

async function extract(source: 'auto' | 'manual') {
  if (!file.value || !metadata.value || processing.value || plan.value.error) return
  start()
  trigger.value = source
  const token = ++generation
  const current = new AbortController()
  controller = current
  clearFrames()
  error.value = ''
  progress.value = { value: 0, message: 'Preparing video…' }
  state.value = 'processing'
  try {
    const result = await new VideoFrameExtractorProcessor().process({ file: file.value, ...selection.value }, {
      signal: current.signal,
      onProgress: value => { if (token === generation && !current.signal.aborted) progress.value = value },
    })
    if (token !== generation || current.signal.aborted) return
    const previews: (ExtractedVideoFrame & { url: string })[] = []
    try {
      for (const frame of result.frames) previews.push({ ...frame, url: URL.createObjectURL(frame.blob) })
    }
    catch (cause) { for (const preview of previews) URL.revokeObjectURL(preview.url); throw cause }
    frames.value = previews
    state.value = 'done'
  }
  catch (cause) {
    if (token !== generation) return
    if (cause instanceof ProcessingError && cause.code === 'cancelled') state.value = 'cancelled'
    else { error.value = messageFor(cause); state.value = 'error' }
  }
  finally { if (token === generation) controller = undefined }
}

function cancel() {
  if (!processing.value) return
  generation++
  controller?.abort()
  controller = undefined
  state.value = 'cancelled'
}
onBeforeUnmount(reset)
</script>

<template>
  <div
    class="frame-tool" data-agent-tool="video-frame-extractor" v-bind="{ ...samplingBinding, ...resultBinding }"
    :data-agent-input-type="metadata ? file?.type : undefined"
    :data-agent-planned-count="metadata ? plan.timestamps.length : undefined"
    :data-agent-stage="downloading ? 'archiving' : processing ? 'extracting' : undefined"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="frame-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/video-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="frame-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="frame-entrance">
      <FilePicker :agent-ids="{ input: 'source-file', trigger: 'choose-file' }" accept="video/*" :primary-text="t('pages.frames.drop')" :multiple="false" :local-only="true" @select="selectVideo" @invalid="invalidSelection" />
      <p class="frame-hint">{{ t('pages.frames.hint') }}</p>
    </div>

    <section v-else class="frame-workspace" :aria-label="t('pages.frames.workspace')">
      <div class="frame-media">
        <div class="frame-stage">
          <VideoSourcePreview :file="file" />
        </div>
        <div class="frame-source">
          <div class="frame-source-copy">
            <h2 :title="file.name">{{ file.name }}</h2>
            <p v-if="metadata">{{ formatTimestamp(metadata.duration) }} <span aria-hidden="true">·</span> {{ metadata.videoWidth }} × {{ metadata.videoHeight }} <span aria-hidden="true">·</span> {{ fileSize }}</p>
            <p v-else role="status">{{ t('common.readingVideo') }}</p>
          </div>
          <button type="button" class="frame-button frame-button-quiet" data-agent-id="replace" @click="replaceVideo">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceVideo') }}
          </button>
        </div>
      </div>

      <aside class="frame-inspector" aria-labelledby="frame-extraction-heading">
        <h2 id="frame-extraction-heading">{{ t('pages.frames.extraction') }}</h2>
        <form v-if="metadata" class="frame-controls" @submit.prevent="extract('manual')">
          <fieldset :disabled="processing">
            <legend class="sr-only">{{ t('pages.frames.mode') }}</legend>
            <div class="frame-segmented">
              <label data-agent-id="mode-interval" :class="{ selected: mode === 'interval' }">
                <input v-model="mode" class="sr-only" type="radio" name="extraction-mode" value="interval" data-agent-id="option-mode-interval">
                {{ t('pages.frames.interval') }}
              </label>
              <label data-agent-id="mode-count" :class="{ selected: mode === 'count' }">
                <input v-model="mode" class="sr-only" type="radio" name="extraction-mode" value="count" data-agent-id="option-mode-count">
                {{ t('pages.frames.frameCount') }}
              </label>
            </div>
            <div class="frame-setting">
              <template v-if="mode === 'interval'">
                <label for="frame-interval">{{ t('pages.frames.every') }}</label>
                <div class="frame-number"><input id="frame-interval" v-model.number="intervalSeconds" data-agent-id="interval" type="number" inputmode="decimal" min="0.1" step="0.1" required :aria-invalid="!!plan.error" :aria-describedby="plan.error ? 'frame-validation' : 'frame-plan'"><span>{{ t('pages.frames.seconds') }}</span></div>
              </template>
              <template v-else>
                <label for="frame-count">{{ t('pages.frames.frames') }}</label>
                <div class="frame-number"><input id="frame-count" v-model.number="frameCount" data-agent-id="count" type="number" min="1" max="100" step="1" required :aria-invalid="!!plan.error" :aria-describedby="plan.error ? 'frame-validation' : 'frame-plan'"></div>
              </template>
            </div>
            <p v-if="plan.error" id="frame-validation" class="frame-error" role="alert">{{ userMessage(plan.error) }}</p>
            <p v-else id="frame-plan" class="frame-plan">
              <span>{{ tp('common.frameCount', plan.timestamps.length) }}</span>
              <span>{{ t('pages.frames.jpegOriginal') }}</span>
            </p>
          </fieldset>
          <div class="frame-actions">
            <button type="submit" data-agent-id="submit" class="frame-button frame-button-primary" :disabled="processing || !!plan.error">
              <UIcon name="i-lucide-images" aria-hidden="true" />
              {{ processing ? t('pages.frames.extracting') : t('pages.frames.extract') }}
            </button>
            <div v-if="processing" class="frame-progress">
              <p role="status" aria-live="polite">{{ progress.message ? userMessage(progress.message) : t('errors.extractingFrame', { current: completed, total: plan.timestamps.length }) }}</p>
              <progress :value="progress.value" max="1" :aria-label="progress.message ? userMessage(progress.message) : t('pages.frames.extractingProgress')" />
              <button type="button" class="frame-button frame-button-quiet" data-agent-id="cancel" @click="cancel">{{ t('common.cancel') }}</button>
            </div>
            <span class="frame-local"><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('common.processedLocally') }}</span>
          </div>
        </form>
        <p v-else class="frame-inspector-status" role="status">{{ t('common.readingVideo') }}</p>
      </aside>
    </section>

    <p v-if="error" class="frame-error frame-notice" role="alert">{{ userMessage(error) }}</p>
    <p v-if="state === 'cancelled'" class="frame-notice" role="status">{{ t('pages.frames.cancelled') }}</p>
    <p v-if="state === 'stale'" class="frame-notice" role="status">{{ t('common.processAgain') }}</p>

    <section v-if="frames.length" :data-agent-id="resultBinding ? 'result' : undefined" v-bind="resultBinding" class="frame-results" aria-labelledby="frame-results-heading">
      <div class="frame-results-heading">
        <div class="frame-results-title">
          <h2 id="frame-results-heading">{{ t('pages.frames.results') }}</h2>
          <span>{{ tp('common.frameCount', frames.length) }}</span>
        </div>
        <div class="frame-results-actions">
          <button type="button" class="frame-button frame-button-quiet" :aria-label="t('pages.frames.clear')" @click="clearFrames">{{ t('common.clear') }}</button>
          <button type="button" class="frame-button frame-button-secondary" :disabled="downloading" :aria-busy="downloading" :data-agent-id="resultBinding ? 'download-zip' : undefined" v-bind="resultBinding" @click="downloadAll">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ downloading ? t('pages.frames.preparingZip') : t('pages.frames.downloadAll') }}
          </button>
        </div>
      </div>
      <p v-if="downloadError" class="frame-error frame-download-error" role="alert">{{ userMessage(downloadError) }}</p>
      <p class="sr-only" role="status">{{ t('pages.frames.ready', { count: frames.length }) }}</p>
      <div class="frame-grid">
        <article v-for="(frame, index) in frames" :key="frame.url" class="frame-card">
          <button type="button" class="frame-preview" :aria-label="t('pages.frames.preview', { index: frame.index + 1, time: formatTimestamp(frame.timestamp) })" @click="openPreview(index, $event)">
            <ImageLoader :src="frame.url" :alt="t('pages.frames.alt', { index: frame.index + 1, time: formatTimestamp(frame.timestamp) })" aspect-ratio="16 / 9" fit="contain" loading="lazy" />
          </button>
          <div class="frame-card-actions">
            <time class="frame-timestamp">{{ formatTimestamp(frame.timestamp) }}</time>
            <a
              :href="frame.url" :download="frameFilename(frame.index, frame.timestamp)" class="frame-download"
              :aria-label="t('pages.frames.download', { time: formatTimestamp(frame.timestamp) })" :title="t('pages.frames.download', { time: formatTimestamp(frame.timestamp) })"
              :data-agent-id="`download-${index + 1}`" :data-agent-position="index + 1" v-bind="resultBinding"
              :data-agent-timestamp-seconds="frame.timestamp" :data-agent-member-bytes="frame.blob.size"
              @click.stop="guardFrame($event, frame)"
            >
              <UIcon name="i-lucide-download" aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>
    </section>

    <ImagePreviewer v-model:open="previewOpen" v-model:index="previewIndex" :items="previewItems">
      <template #actions>
        <a v-if="previewFrame" :href="previewFrame.url" :download="frameFilename(previewFrame.index, previewFrame.timestamp)" :aria-label="t('pages.frames.download', { time: formatTimestamp(previewFrame.timestamp) })" :title="t('pages.frames.download', { time: formatTimestamp(previewFrame.timestamp) })" @click.stop="guardFrame($event, previewFrame)">
          <UIcon name="i-lucide-download" aria-hidden="true" />
        </a>
      </template>
    </ImagePreviewer>
    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <ToolsFacts v-if="!isAgentMode" id="video-frame-extractor" />
    <ToolsGuide v-if="!isAgentMode" id="video-frame-extractor" />
  </div>
</template>

<style scoped>
.frame-tool { max-width: 1080px; margin-inline: auto; }
.frame-breadcrumb { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--color-secondary); font-size: 12px; line-height: 18px; margin-bottom: 20px; }
.frame-breadcrumb a { transition: color 180ms ease; }
.frame-breadcrumb a:hover { color: var(--color-primary); }
.frame-breadcrumb > .iconify { width: 13px; height: 13px; }
.frame-tool .frame-heading h1 { font-size: 50px; font-weight: 700; line-height: 1.08; letter-spacing: -.035em; margin-bottom: 14px; }
.frame-heading { margin-bottom: 36px; }
.frame-tool p { margin: 0; color: var(--color-secondary); font-size: 14px; line-height: 1.6; }
.frame-tool .frame-heading p { font-size: 15px; }
.frame-entrance { max-width: 960px; margin-inline: auto; }
.frame-entrance :deep(.file-picker-well) { padding-block: 32px; }
.frame-tool .frame-hint { margin-top: 14px; font-size: 12px; }
.frame-entrance > .frame-hint { text-align: center; }

.frame-workspace { display: grid; grid-template-columns: minmax(0, 1fr) 344px; align-items: stretch; gap: 0 28px; }
.frame-media { display: contents; }
.frame-stage { grid-column: 1; grid-row: 1; position: relative; min-width: 0; min-height: 320px; overflow: hidden; border: 1px solid rgb(255 255 255 / 8%); border-radius: 22px; background: #15191f; box-shadow: 0 4px 16px rgb(15 23 42 / 6%); }
.frame-stage > :deep(video) { position: absolute; inset: 0; }
.frame-stage > :deep(video:focus-visible) { outline-offset: -4px; }
.frame-source { grid-column: 1; grid-row: 2; display: flex; align-items: center; gap: 16px; min-width: 0; padding: 14px 2px 0; }
.frame-source-copy { flex: 1; min-width: 0; }
.frame-tool .frame-source-copy h2 { margin: 0 0 4px; font-size: 14px; line-height: 20px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.frame-tool .frame-source-copy p { font-size: 12px; font-variant-numeric: tabular-nums; }
.frame-source-copy p span { margin-inline: 4px; }
.frame-source > button { flex-shrink: 0; }

.frame-inspector { grid-column: 2; grid-row: 1; min-width: 0; padding: 24px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 22px; background: rgb(255 255 255 / 92%); box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.frame-tool .frame-inspector > h2 { margin: 0 0 22px; font-size: 17px; line-height: 24px; font-weight: 600; letter-spacing: -.015em; }
.frame-controls fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.frame-segmented { display: flex; gap: 3px; padding: 4px; border: 1px solid rgb(15 23 42 / 3%); border-radius: 12px; background: color-mix(in srgb, var(--color-background) 65%, #e8eaf0); }
.frame-segmented label { position: relative; display: grid; place-items: center; flex: 1; min-width: 0; min-height: 36px; padding: 6px 8px; border-radius: 8px; text-align: center; font-size: 12px; font-weight: 500; color: var(--color-secondary); white-space: normal; overflow-wrap: anywhere; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, box-shadow 180ms ease; }
.frame-segmented label.selected { background: white; color: var(--color-primary); box-shadow: 0 1px 4px rgb(15 23 42 / 8%); }
.frame-segmented label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.frame-controls fieldset:disabled label { cursor: default; }
.frame-controls fieldset:disabled { opacity: .65; }
.frame-setting { margin-top: 24px; }
.frame-setting > label { display: block; margin-bottom: 8px; font-size: 13px; line-height: 20px; font-weight: 500; }
.frame-number { display: flex; align-items: center; gap: 12px; color: var(--color-secondary); font-size: 13px; }
.frame-number input { width: 100%; min-width: 0; min-height: 44px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 80%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font-size: 15px; line-height: 22px; font-variant-numeric: tabular-nums; }
.frame-number:has(span) input { width: 112px; }
.frame-number input[aria-invalid='true'] { border-color: var(--color-error); }
.frame-tool .frame-plan { display: flex; flex-direction: column; gap: 3px; margin-top: 20px; font-size: 12px; line-height: 19px; }
.frame-plan > span:first-child { color: var(--color-on-surface); font-size: 14px; font-weight: 500; }
.frame-actions { display: flex; flex-direction: column; gap: 12px; margin-top: 24px; }
.frame-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 10px 14px; border-radius: 10px; font-size: 13px; line-height: 20px; font-weight: 500; text-align: center; transition: background-color 180ms ease, color 180ms ease; }
.frame-button > * { width: 17px; height: 17px; flex-shrink: 0; }
.frame-button-primary { min-height: 46px; color: white; background: var(--color-primary-container); border: 1px solid transparent; }
.frame-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.frame-button-secondary { color: var(--color-on-surface-variant); background: white; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); }
.frame-button-secondary:hover:not(:disabled) { background: var(--color-surface-container-low); }
.frame-button-quiet { color: var(--color-secondary); border: 1px solid transparent; background: transparent; }
.frame-button-quiet:hover { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.frame-button:disabled { opacity: .6; cursor: default; }
.frame-local { display: inline-flex; align-items: center; justify-content: center; gap: 6px; color: var(--color-secondary); font-size: 11px; line-height: 18px; }
.frame-local > * { width: 14px; height: 14px; }
.frame-progress { text-align: center; }
.frame-progress progress { display: block; width: 100%; height: 5px; margin-top: 10px; border: 0; border-radius: 99px; overflow: hidden; appearance: none; background: var(--color-surface-container-low); accent-color: var(--color-primary-container); }
.frame-progress progress::-webkit-progress-bar { background: var(--color-surface-container-low); }
.frame-progress progress::-webkit-progress-value { background: var(--color-primary-container); border-radius: 99px; }
.frame-progress progress::-moz-progress-bar { background: var(--color-primary-container); }
.frame-tool .frame-progress p, .frame-tool .frame-inspector-status { font-size: 12px; }
.frame-progress > button { margin-top: 4px; }
.frame-tool .frame-error { color: var(--color-error); font-size: 13px; margin-top: 12px; }
.frame-tool .frame-notice { margin-top: 20px; padding: 14px 16px; border-radius: 12px; background: white; border: 1px solid var(--color-outline-variant); }

.frame-results { margin-top: 56px; }
.frame-results-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 22px; }
.frame-results-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 12px; }
.frame-tool .frame-results-title h2 { margin: 0; font-size: 21px; line-height: 28px; font-weight: 600; letter-spacing: -.02em; }
.frame-results-title > span { color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.frame-results-actions { display: flex; align-items: center; flex-shrink: 0; gap: 8px; }
.frame-tool .frame-download-error { margin: 0 0 20px; }
.frame-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; gap: 20px; }
.frame-card { position: relative; isolation: isolate; min-width: 0; border: 1px solid rgb(255 255 255 / 10%); border-radius: 17px; overflow: hidden; background: var(--color-media-background); box-shadow: 0 2px 5px rgb(15 23 42 / 8%); transition: transform 180ms ease-out, box-shadow 180ms ease-out, border-color 180ms ease-out; }
.frame-preview { display: block; width: 100%; aspect-ratio: 16 / 9; padding: 0; border: 0; background: transparent; cursor: zoom-in; }
.frame-preview:focus-visible { outline: 2px solid #e2e8f0; outline-offset: -4px; border-radius: inherit; }
.frame-preview :deep(.image-loader) { --color-background: var(--color-media-background); --color-secondary: #cbd5e1; --color-on-surface-variant: #cbd5e1; width: 100%; height: 100%; }
.frame-card-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 10px 6px 12px; background: #080a0d; }
.frame-timestamp { color: #f1f5f9; font-size: 11px; line-height: 16px; font-weight: 500; font-variant-numeric: tabular-nums; }
.frame-download { display: grid; place-items: center; flex-shrink: 0; width: 38px; height: 38px; border: 0; border-radius: 10px; background: transparent; color: #f1f5f9; cursor: pointer; transition: opacity 180ms ease-out, background-color 180ms ease-out; }
.frame-download > * { width: 17px; height: 17px; }
.frame-download:focus-visible { outline-color: white; outline-offset: 3px; }
@media (hover: hover) and (pointer: fine) {
  .frame-card:hover { transform: translateY(-2px); border-color: rgb(255 255 255 / 22%); box-shadow: 0 7px 18px rgb(15 23 42 / 14%); }
  .frame-download { opacity: .72; }
  .frame-card:hover .frame-download, .frame-card:focus-within .frame-download { opacity: 1; }
  .frame-download:hover { background: rgb(255 255 255 / 8%); }
}
@media (max-width: 959px) {
  .frame-workspace { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .frame-media { display: block; min-width: 0; }
  .frame-inspector { grid-column: auto; grid-row: auto; }
  .frame-stage { height: clamp(320px, 48vw, 400px); }
  .frame-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 640px) and (max-width: 959px) {
  .frame-controls { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, .85fr); align-items: center; gap: 32px; }
  .frame-actions { margin-top: 0; }
}
@media (max-width: 639px) {
  .frame-breadcrumb { margin-bottom: 18px; font-size: 11px; gap: 6px; }
  .frame-tool .frame-heading h1 { font-size: 36px; line-height: 1.1; }
  .frame-heading { margin-bottom: 28px; }
  .frame-tool .frame-heading p { font-size: 14px; }
  .frame-entrance :deep(.file-picker-well) { padding-block: 24px; }
  .frame-stage { min-height: 240px; height: clamp(240px, 62vw, 340px); border-radius: 18px; }
  .frame-source { flex-wrap: wrap; gap: 4px 12px; padding-top: 12px; }
  .frame-source-copy { flex-basis: 100%; }
  .frame-source > button { margin-left: -12px; padding-inline: 12px; }
  .frame-inspector { padding: 20px; border-radius: 20px; }
  .frame-tool .frame-inspector > h2 { margin-bottom: 18px; }
  .frame-results { margin-top: 48px; }
  .frame-results-heading { flex-wrap: wrap; margin-bottom: 20px; }
  .frame-results-title { gap: 4px 10px; }
  .frame-tool .frame-results-title h2 { font-size: 19px; }
  .frame-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .frame-download { width: 44px; height: 44px; opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .frame-breadcrumb a, .frame-segmented label, .frame-button, .frame-card, .frame-download { transition: none; }
  .frame-card:hover { transform: none; }
}
</style>
