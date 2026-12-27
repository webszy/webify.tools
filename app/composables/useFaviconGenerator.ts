import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import {
  exportFaviconZip, faviconHtml, faviconManifest, htmlAsset, renderFaviconAssets, type FaviconAssets,
} from '~/processing/favicon/generate'
import {
  defaultIconSettings, defaultManifest, FaviconError, type FaviconErrorCode, type IconFilename, type ManifestSettings,
} from '~/processing/favicon/model'
import type { FaviconSource } from '~/processing/favicon/source'

const previewNames = [
  'favicon-16x16.png', 'apple-touch-icon.png', 'android-chrome-192x192.png', 'android-chrome-maskable-512x512.png',
] as const satisfies readonly IconFilename[]

export function useFaviconGenerator() {
  const { messages } = useI18n()
  const copy = computed(() => messages.value.pages.favicon)
  const toast = useToast()
  const options = reactive({ ...defaultIconSettings })
  const manifestOptions = reactive<ManifestSettings>({ ...defaultManifest })
  const settings = computed(() => ({ ...options }))
  const siteName = computed(() => manifestOptions.name.trim() || copy.value.defaultName)
  const shortName = computed(() => manifestOptions.shortName.trim() || copy.value.defaultShortName)
  const source = shallowRef<FaviconSource | null>(null)
  const preview = shallowRef<{ assets: FaviconAssets, urls: Record<typeof previewNames[number], string> } | null>(null)
  const reading = ref(false)
  const rendering = ref(false)
  const exporting = ref(false)
  const originalOpen = ref(false)
  const readError = ref<FaviconErrorCode>()
  const renderError = ref<FaviconErrorCode>()
  const actionError = ref<FaviconErrorCode>()
  const revision = ref(0)
  const roundMask = ref(false)

  const manifest = computed(() => faviconManifest({ ...manifestOptions, name: siteName.value, shortName: shortName.value }))
  const html = computed(() => faviconHtml(Boolean(source.value?.svg)))
  const ready = computed(() => Boolean(preview.value) && !reading.value && !rendering.value && !renderError.value)
  const { mode, isAgentMode } = useAgentMode()
  const mounted = ref(false)
  const inputRevision = ref(0)
  const sourceRevision = ref<number>()
  const executionId = ref(0)
  const manifestRevision = ref(0)
  const cancelled = ref(false)
  const invalid = ref(false)
  const exported = shallowRef<{ outcome: 'zip' | 'ico' | 'html', bytes: number }>()
  const accepted = computed(() => sourceRevision.value === inputRevision.value ? source.value : null)
  const agentError = computed<AgentErrorCode | undefined>(() => {
    if (invalid.value || readError.value) return 'invalid_input'
    if (!accepted.value) return
    if (renderError.value) return 'processing_failed'
    if (actionError.value) return 'download_start_failed'
  })
  const state = computed<AgentToolState>(() => {
    if (!mounted.value) return 'mounting'
    if (reading.value) return 'reading'
    if (cancelled.value) return 'cancelled'
    if (agentError.value) return 'error'
    if (!accepted.value) return 'idle'
    if (exporting.value || !ready.value) return 'processing'
    return exported.value ? 'completed' : 'ready'
  })
  const canExport = computed(() => ready.value && (!isAgentMode.value || state.value === 'ready'))
  // Names stay in their original controls and the local manifest. Only a monotone
  // revision is exposed in attributes. Manifest edits do not rerasterize the icons.
  const applied = computed(() => state.value === 'ready' || state.value === 'completed' ? {
    'data-agent-input-revision': sourceRevision.value,
    'data-agent-execution-id': executionId.value,
    'data-agent-applied-fit': options.fit,
    'data-agent-applied-padding': options.padding,
    'data-agent-applied-background': options.background,
    'data-agent-applied-color': options.background === 'solid' ? options.color : undefined,
    'data-agent-applied-manifest-revision': manifestRevision.value,
    'data-agent-applied-theme-color': manifestOptions.themeColor,
    'data-agent-applied-background-color': manifestOptions.backgroundColor,
  } : {})
  const resultBinding = computed(() => state.value === 'completed' ? {
    ...applied.value,
    'data-agent-outcome': exported.value?.outcome,
    'data-agent-output-bytes': exported.value?.bytes,
  } : {})
  const workspaceBinding = computed(() => ({
    'data-agent-version': agentContractVersion,
    'data-agent-mode': mode.value,
    'data-agent-state': state.value,
    'data-agent-error': agentError.value,
    'data-agent-input-revision': inputRevision.value,
    'data-agent-input-type': accepted.value?.mimeType,
    'data-agent-input-width': accepted.value?.width,
    'data-agent-input-height': accepted.value?.height,
    'data-agent-execution-id': executionId.value,
    'data-agent-execution-revision': accepted.value ? sourceRevision.value : undefined,
    'data-agent-preview-state': accepted.value ? (ready.value ? 'ready' : 'updating') : undefined,
    'data-agent-effective-fit': options.fit,
    'data-agent-effective-padding': options.padding,
    'data-agent-effective-background': options.background,
    'data-agent-effective-color': options.background === 'solid' ? options.color : undefined,
    'data-agent-effective-manifest-revision': manifestRevision.value,
    'data-agent-effective-theme-color': manifestOptions.themeColor,
    'data-agent-effective-background-color': manifestOptions.backgroundColor,
    ...applied.value,
    ...resultBinding.value,
  }))
  onMounted(() => { mounted.value = true })
  const downloadUrls = new Map<string, ReturnType<typeof setTimeout>>()
  let loader: AbortController | undefined
  let packer: AbortController | undefined
  let disposed = false

  function releasePreviews() {
    if (preview.value) Object.values(preview.value.urls).forEach(url => URL.revokeObjectURL(url))
    preview.value = null
  }

  function cancelExport() {
    packer?.abort()
    packer = undefined
    exporting.value = false
  }

  function cancelReading() {
    if (loader) cancelled.value = true
    loader?.abort()
    loader = undefined
    reading.value = false
  }

  function invalidateInput() {
    cancelReading()
    cancelExport()
    inputRevision.value++
    exported.value = undefined
    cancelled.value = invalid.value = false
  }

  function invalidSelection({ code }: { code: 'type' | 'size' | 'count' }) {
    invalidateInput()
    invalid.value = true
    readError.value = source.value ? (code === 'size' ? 'size' : 'invalid') : undefined
  }

  function clear() {
    invalidateInput()
    originalOpen.value = false
    source.value?.dispose()
    source.value = null
    releasePreviews()
    readError.value = renderError.value = actionError.value = undefined
    Object.assign(options, defaultIconSettings)
    Object.assign(manifestOptions, defaultManifest)
    roundMask.value = false
  }

  async function select(files: File[]) {
    if (!files[0]) return false
    invalidateInput()
    const request = new AbortController()
    loader = request
    reading.value = true
    readError.value = actionError.value = undefined
    try {
      const { openFaviconSource } = await import('~/processing/favicon/source')
      const next = await openFaviconSource(files[0], request.signal)
      if (loader !== request) {
        next.dispose()
        return false
      }
      originalOpen.value = false
      releasePreviews()
      source.value?.dispose()
      sourceRevision.value = inputRevision.value
      source.value = next
      return true
    }
    catch (cause) {
      if (loader === request) readError.value = cause instanceof FaviconError ? cause.code : 'invalid'
      return false
    }
    finally {
      if (loader === request) {
        loader = undefined
        reading.value = false
      }
    }
  }

  function invalidateExport() {
    cancelExport()
    exported.value = undefined
    if (accepted.value) executionId.value++
    if (isAgentMode.value) actionError.value = undefined
  }

  watch([source, settings, revision], ([current, layout], _, onCleanup) => {
    invalidateExport()
    renderError.value = undefined
    rendering.value = Boolean(current)
    if (!current) return
    const request = new AbortController()
    const timer = setTimeout(async () => {
      const created = new Map<typeof previewNames[number], string>()
      try {
        const assets = await renderFaviconAssets(current, layout, request.signal)
        request.signal.throwIfAborted()
        for (const name of previewNames) created.set(name, URL.createObjectURL(assets.png[name]))
        releasePreviews()
        preview.value = { assets, urls: Object.fromEntries(created) as NonNullable<typeof preview.value>['urls'] }
      }
      catch {
        created.forEach(url => URL.revokeObjectURL(url))
        if (!request.signal.aborted) renderError.value = 'output'
      }
      finally { if (!request.signal.aborted) rendering.value = false }
    }, 60)
    onCleanup(() => {
      clearTimeout(timer)
      request.abort()
    })
  }, { flush: 'sync' })
  watch(manifest, () => {
    manifestRevision.value++
    invalidateExport()
  }, { flush: 'sync' })

  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    downloadUrls.set(url, setTimeout(() => {
      URL.revokeObjectURL(url)
      downloadUrls.delete(url)
    }, 60_000))
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
  }

  async function downloadZip() {
    const current = source.value
    const result = preview.value
    if (!canExport.value || !current || !result || exporting.value) return
    const task = ++executionId.value
    exported.value = undefined
    const request = new AbortController()
    const layout = settings.value
    const htmlText = html.value
    const manifestText = manifest.value
    packer = request
    exporting.value = true
    actionError.value = undefined
    try {
      let vector: Blob | null = null
      if (current.svg) {
        const { makeSvgFavicon } = await import('~/processing/favicon/svg')
        request.signal.throwIfAborted()
        vector = makeSvgFavicon(current.svg, current.width, current.height, layout)
      }
      const zip = await exportFaviconZip(result.assets, htmlText, manifestText, vector, request.signal)
      request.signal.throwIfAborted()
      if (isAgentMode.value && (task !== executionId.value || accepted.value !== current || result !== preview.value)) return
      download(zip, 'favicon-package.zip')
      if (!request.signal.aborted && task === executionId.value) exported.value = { outcome: 'zip', bytes: zip.size }
    }
    catch {
      if (!request.signal.aborted) actionError.value = 'output'
    }
    finally { if (packer === request) cancelExport() }
  }

  function downloadPart(kind: 'ico' | 'html') {
    if (!canExport.value || !preview.value) return
    const task = ++executionId.value
    exported.value = undefined
    actionError.value = undefined
    try {
      const blob = kind === 'ico' ? preview.value.assets.ico : htmlAsset(html.value)
      download(blob, `favicon.${kind}`)
      if (task === executionId.value && accepted.value) exported.value = { outcome: kind, bytes: blob.size }
    }
    catch { actionError.value = 'output' }
  }

  async function copyCode(kind: 'html' | 'manifest') {
    if (!ready.value) return
    actionError.value = undefined
    try {
      await navigator.clipboard.writeText(kind === 'html' ? html.value : manifest.value)
      if (!disposed) toast.add({ title: kind === 'html' ? copy.value.copiedHtml : copy.value.copiedManifest, color: 'success' })
    }
    catch { if (!disposed) actionError.value = 'clipboard' }
  }

  function dispose() {
    disposed = true
    clear()
    for (const [url, timer] of downloadUrls) {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
    }
    downloadUrls.clear()
  }
  useAgentDocument(dispose)
  onBeforeUnmount(dispose)

  return {
    workspaceBinding, resultBinding, exported, state, canExport, invalidSelection, isAgentMode,
    copy, options, manifestOptions, siteName, shortName, source, preview, html, manifest, ready,
    reading, rendering, exporting, originalOpen, roundMask, readError, renderError, actionError,
    select, cancelReading, clear, downloadZip, downloadPart, copyCode, retryPreview: () => { revision.value++ },
  }
}
