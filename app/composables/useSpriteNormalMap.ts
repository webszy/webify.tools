import { ProcessingError } from '~/processing/errors'
import { openCompressionImage } from '~/processing/image-compression/image'
import type { SpriteJob, SpriteReply } from '~/processing/sprite-normal-map/generator.worker'
import { exceedsPixelBudget, normalDefaults, sheetDimensions, spriteDownloadName } from '~/processing/sprite-normal-map/settings'
import { WorkerClient } from '~/processing/worker-client'

const errorKeys = ['animated', 'fileTooLarge', 'generationFailed', 'invalidPng', 'pixelLimit', 'staticPng', 'wasmUnavailable'] as const

export function useSpriteNormalMap() {
  const source = shallowRef<{ file: File, url: string, width: number, height: number }>()
  const output = shallowRef<{ png: Blob, url: string, directx: boolean, color?: Blob, metadata?: Blob }>()
  const settings = reactive({ ...normalDefaults })
  const sheet = ref(false)
  const frameWidth = ref('')
  const frameHeight = ref('')
  const reading = ref(false)
  const generating = ref(false)
  const error = ref('')
  let worker: WorkerClient<SpriteJob, SpriteReply> | undefined
  let imageController: AbortController | undefined
  let debounce: ReturnType<typeof setTimeout> | undefined
  let selection = 0
  let revision = 0
  let busy = false
  let due = false

  const frame = computed(() => sheet.value && source.value ? sheetDimensions(source.value, frameWidth.value, frameHeight.value) : null)
  const settingsError = computed(() => {
    if (!source.value) return ''
    if (sheet.value && !frame.value) return 'frameGrid'
    return exceedsPixelBudget(source.value, settings.smoothing) ? 'pixelLimit' : ''
  })
  const canDownload = computed(() => !!output.value && !generating.value && !settingsError.value
    && (!error.value || error.value === 'downloadFailed'))

  function client() {
    try {
      return worker ??= new WorkerClient(new Worker(
        new URL('../processing/sprite-normal-map/generator.worker.ts', import.meta.url), { type: 'module' },
      ))
    }
    catch {
      throw new ProcessingError('worker-error', 'wasmUnavailable')
    }
  }

  function errorFor(cause: unknown, fallback = 'generationFailed') {
    if (!(cause instanceof ProcessingError)) return fallback
    return errorKeys.find(key => key === cause.message) ?? (cause.code === 'worker-error' ? 'wasmUnavailable' : fallback)
  }

  function clear() {
    selection++
    revision++
    clearTimeout(debounce)
    imageController?.abort()
    imageController = undefined
    worker?.dispose()
    worker = undefined
    if (source.value) URL.revokeObjectURL(source.value.url)
    if (output.value) URL.revokeObjectURL(output.value.url)
    source.value = undefined
    output.value = undefined
    reading.value = false
    generating.value = false
    busy = false
    due = false
    error.value = ''
  }

  async function select(file: File) {
    clear()
    reading.value = true
    const token = selection
    const signal = (imageController = new AbortController()).signal
    try {
      const reply = await client().run({ file })
      if (token !== selection || reply.type !== 'source') return
      const image = await openCompressionImage(file, signal)
      image.dispose()
      if (token !== selection) return
      source.value = { file, ...reply.size, url: URL.createObjectURL(file) }
      frameWidth.value = String(reply.size.width)
      frameHeight.value = String(reply.size.height)
    }
    catch (cause) {
      if (token !== selection) return
      worker?.dispose()
      worker = undefined
      error.value = errorFor(cause, 'invalidPng')
    }
    finally {
      if (token === selection) {
        reading.value = false
        imageController = undefined
      }
    }
  }

  async function generate() {
    const selected = source.value
    if (!selected || busy || !due || settingsError.value) return
    const sourceToken = selection
    const resultToken = revision
    const options = { ...settings, ...frame.value }
    busy = true
    due = false
    try {
      const result = await client().run({ file: selected.file, options })
      if (sourceToken !== selection || resultToken !== revision || result.type !== 'map') return
      const png = new Blob([result.normal], { type: 'image/png' })
      const next = {
        png,
        color: result.color && new Blob([result.color], { type: 'image/png' }),
        metadata: result.metadata ? new Blob([result.metadata], { type: 'application/json' }) : undefined,
        directx: options.directx,
        url: URL.createObjectURL(png),
      }
      if (output.value) URL.revokeObjectURL(output.value.url)
      output.value = next
    }
    catch (cause) {
      if (sourceToken !== selection) return
      if (cause instanceof ProcessingError && cause.code === 'worker-error') {
        worker?.dispose()
        worker = undefined
      }
      if (resultToken === revision) error.value = errorFor(cause)
    }
    finally {
      if (sourceToken === selection) {
        busy = false
        if (resultToken === revision) generating.value = false
        if (due) void generate()
      }
    }
  }

  function schedule(delay = 250) {
    revision++
    clearTimeout(debounce)
    due = false
    error.value = ''
    generating.value = Boolean(source.value && !settingsError.value)
    if (!generating.value) return
    debounce = setTimeout(() => {
      due = true
      void generate()
    }, delay)
  }

  watch([source, () => settings.strength, () => settings.detail, () => settings.smoothing, () => settings.volume, () => settings.directx, sheet, frame],
    ([current], [previous]) => {
      if (current) schedule(current === previous ? 250 : 0)
    }, { flush: 'sync' })

  function resetSettings() {
    Object.assign(settings, normalDefaults)
    sheet.value = false
    if (source.value) {
      frameWidth.value = String(source.value.width)
      frameHeight.value = String(source.value.height)
    }
  }

  function download(kind: 'normal.png' | 'color.png' | 'frames.json') {
    if (!canDownload.value || !source.value || !output.value) return
    const blob = { 'normal.png': output.value.png, 'color.png': output.value.color, 'frames.json': output.value.metadata }[kind]
    if (!blob) return
    if (error.value === 'downloadFailed') error.value = ''
    let url: string | undefined
    try {
      url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = spriteDownloadName(source.value.file.name, kind)
      link.click()
    }
    catch {
      error.value = 'downloadFailed'
    }
    finally {
      // Native downloads can start after click() returns.
      if (url) {
        const downloadUrl = url
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000)
      }
    }
  }

  onBeforeUnmount(clear)
  return { source, output, settings, sheet, frameWidth, frameHeight, reading, generating, error, settingsError, select, clear, resetSettings, schedule, canDownload, download }
}
