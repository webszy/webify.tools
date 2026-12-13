import {
  exportFaviconZip, faviconHtml, faviconManifest, htmlAsset, renderFaviconAssets, type FaviconAssets,
} from '~/processing/favicon/generate'
import {
  defaultIconSettings, FaviconError, type FaviconErrorCode, type IconFilename, type ManifestSettings,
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
  const defaultManifest = { name: '', shortName: '', themeColor: '#ffffff', backgroundColor: '#ffffff' }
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
    loader?.abort()
    loader = undefined
    reading.value = false
  }

  function clear() {
    cancelReading()
    cancelExport()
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
    cancelReading()
    cancelExport()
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

  watch([source, settings, revision], ([current, layout], _, onCleanup) => {
    cancelExport()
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
  watch([html, manifest], cancelExport, { flush: 'sync' })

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
    if (!ready.value || !current || !result || exporting.value) return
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
      download(zip, 'favicon-package.zip')
    }
    catch {
      if (!request.signal.aborted) actionError.value = 'output'
    }
    finally { if (packer === request) cancelExport() }
  }

  function downloadPart(kind: 'ico' | 'html') {
    if (!ready.value || !preview.value) return
    actionError.value = undefined
    try {
      if (kind === 'ico') download(preview.value.assets.ico, 'favicon.ico')
      else download(htmlAsset(html.value), 'favicon.html')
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

  onBeforeUnmount(() => {
    disposed = true
    clear()
    for (const [url, timer] of downloadUrls) {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
    }
    downloadUrls.clear()
  })

  return {
    copy, options, manifestOptions, siteName, shortName, source, preview, html, manifest, ready,
    reading, rendering, exporting, originalOpen, roundMask, readError, renderError, actionError,
    select, cancelReading, clear, downloadZip, downloadPart, copyCode, retryPreview: () => { revision.value++ },
  }
}
