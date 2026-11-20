import { animationCss, animationStyle, prepareAnimationScene, SVG_DOCUMENT_CSP, type AnimationScene } from '~/processing/svg-animation/animation'
import type { AnimationSettings, PresetId } from '~/processing/svg-animation/animationPresets'
import type { SvgAnimationSource } from '~/processing/svg-animation/source'

const STAGE_PADDING = 24
export const svgAnimationPreviewShell = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${SVG_DOCUMENT_CSP}">
<style>
html,body{width:100%;height:100%;margin:0}
#stage{display:grid;place-items:center;box-sizing:border-box;width:max-content;min-width:100%;min-height:100%;padding:${STAGE_PADDING}px}
#canvas{position:relative;overflow:clip}
#art{position:absolute;left:0;top:0;transform-origin:0 0}
#art>svg{width:100%;height:100%;vertical-align:top}
</style></head><body><div id="stage"><div id="canvas"><div id="art"></div></div></div></body></html>`

interface PreviewDocument {
  document: Document
  art: HTMLElement
  canvas: HTMLElement
  frame: HTMLIFrameElement
}

export function useSvgAnimationPreview(
  source: Readonly<Ref<SvgAnimationSource | null>>,
  preset: Readonly<Ref<PresetId>>,
  settings: AnimationSettings,
) {
  const view = ref<'original' | 'animated'>('animated')
  const fit = ref(true)
  const playback = ref<'playing' | 'paused' | 'stopped' | 'finished'>('playing')
  const environment = shallowRef<PreviewDocument | null>(null)
  const scene = shallowRef<AnimationScene | null>(null)
  const preferredReducedMotion = ref(false)
  const artwork = computed(() => scene.value?.[preset.value === 'draw' ? 'draw' : 'motion'] ?? null)
  const ready = computed(() => scene.value !== null)
  const previewError = ref(false)
  let reducedMotion: MediaQueryList | undefined
  let resizeObserver: ResizeObserver | undefined
  let animations: Animation[] = []
  let displayed: SVGSVGElement | undefined
  let style: SVGStyleElement | undefined
  let currentCss = ''

  function fitArtwork() {
    const current = source.value
    const target = environment.value
    if (!current || !target) return
    const { width, height } = current
    const scale = fit.value
      ? Math.min(Math.max(1, target.frame.clientWidth - STAGE_PADDING * 2) / width, Math.max(1, target.frame.clientHeight - STAGE_PADDING * 2) / height, 8)
      : 1
    target.art.style.width = `${width}px`
    target.art.style.height = `${height}px`
    target.art.style.transform = `scale(${scale})`
    target.canvas.style.width = `${width * scale}px`
    target.canvas.style.height = `${height * scale}px`
    if (fit.value) target.document.defaultView?.scrollTo(0, 0)
  }

  function loadFrame(event: Event) {
    const frame = event.currentTarget as HTMLIFrameElement
    const document = frame.contentDocument
    const art = document?.getElementById('art')
    const canvas = document?.getElementById('canvas')
    resizeObserver?.disconnect()
    if (!document || !art || !canvas) {
      previewError.value = true
      return
    }
    environment.value = { document, art, canvas, frame }
    resizeObserver = new ResizeObserver(fitArtwork)
    resizeObserver.observe(frame)
  }

  function stopAnimations() {
    for (const animation of animations) {
      animation.onfinish = null
      animation.cancel()
    }
    animations = []
    if (style) style.textContent = ''
    currentCss = ''
  }

  function render() {
    const frame = environment.value
    if (!source.value || !frame || !scene.value) return
    const animated = view.value === 'animated' && artwork.value
    const template = animated ? animated.root : source.value.root
    if (displayed !== template) {
      stopAnimations()
      const element = frame.document.importNode(template, true)
      style = animationStyle(element)
      frame.art.replaceChildren(element)
      displayed = template
    }
    const css = animated && playback.value !== 'stopped' ? animationCss(animated, preset.value, settings, false) : ''
    if (css === currentCss || !style) return
    stopAnimations()
    if (!css) return
    frame.document.getAnimations()
    style.textContent = css
    currentCss = css
    animations = frame.document.getAnimations()
    if (playback.value === 'paused') {
      for (const animation of animations) {
        animation.pause()
        animation.currentTime = 0
      }
    }
    else {
      playback.value = 'playing'
    }
    for (const animation of animations) {
      animation.onfinish = () => {
        if (animations.every(item => item.playState === 'finished')) playback.value = 'finished'
      }
    }
  }

  function play() {
    if (playback.value === 'finished') { replay(); return }
    playback.value = 'playing'
    render()
    for (const animation of animations) animation.play()
  }

  function pause() {
    for (const animation of animations) animation.pause()
    playback.value = 'paused'
  }

  function replay() {
    playback.value = 'playing'
    render()
    for (const animation of animations) {
      animation.currentTime = 0
      animation.play()
    }
  }

  function reset() {
    playback.value = 'stopped'
    stopAnimations()
  }

  function motionPreferenceChanged() {
    preferredReducedMotion.value = reducedMotion?.matches ?? false
    if (preferredReducedMotion.value) reset()
  }

  watch([source, environment], ([current, target], [previous]) => {
    stopAnimations()
    scene.value = null
    displayed = undefined
    style = undefined
    if (current !== previous) {
      view.value = 'animated'
      fit.value = true
      playback.value = preferredReducedMotion.value ? 'stopped' : 'playing'
      previewError.value = false
    }
    if (!current) {
      resizeObserver?.disconnect()
      environment.value = null
      return
    }
    if (!target) return
    const original = target.document.importNode(current.root, true)
    target.art.replaceChildren(original)
    fitArtwork()
    try {
      scene.value = prepareAnimationScene(current, original)
      render()
    }
    catch {
      previewError.value = true
    }
  }, { flush: 'post' })

  watch([view, preset, () => [settings.duration, settings.delay, settings.easing, settings.iterations, settings.direction]], render, { flush: 'post' })
  watch(fit, fitArtwork, { flush: 'post' })
  onMounted(() => {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    motionPreferenceChanged()
    reducedMotion.addEventListener('change', motionPreferenceChanged)
  })
  onBeforeUnmount(() => {
    stopAnimations()
    resizeObserver?.disconnect()
    reducedMotion?.removeEventListener('change', motionPreferenceChanged)
  })

  return { view, fit, playback, artwork, ready, previewError, preferredReducedMotion, loadFrame, play, pause, replay, reset }
}
