export const EASINGS = ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'] as const
export const ITERATIONS = ['1', '2', '3', 'infinite'] as const
export const DIRECTIONS = ['normal', 'reverse', 'alternate', 'alternate-reverse'] as const
export const DURATION = { min: 0.2, max: 10, step: 0.1 }
export const DELAY = { min: 0, max: 5, step: 0.1 }

export interface AnimationSettings {
  duration: number
  delay: number
  easing: typeof EASINGS[number]
  iterations: typeof ITERATIONS[number]
  direction: typeof DIRECTIONS[number]
}

interface AnimationPreset {
  icon: string
  box?: 'fill-box' | 'view-box'
  keyframes: string | ((length: string) => string)
}

export const animationPresets = {
  fade: { icon: 'i-lucide-blend', keyframes: '0%,100%{opacity:1}50%{opacity:.2}' },
  scale: { icon: 'i-lucide-scaling', box: 'fill-box', keyframes: '0%,100%{transform:scale(.8)}50%{transform:scale(1)}' },
  rotate: { icon: 'i-lucide-rotate-cw', box: 'fill-box', keyframes: 'from{transform:rotate(0deg)}to{transform:rotate(360deg)}' },
  bounce: { icon: 'i-lucide-arrow-up-to-line', box: 'view-box', keyframes: '0%,65%,100%{transform:translateY(0)}33%{transform:translateY(-15%)}80%{transform:translateY(-5%)}' },
  pulse: { icon: 'i-lucide-activity', box: 'fill-box', keyframes: '0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.91);opacity:.65}' },
  float: { icon: 'i-lucide-move-vertical', box: 'view-box', keyframes: '0%,100%{transform:translateY(5%)}50%{transform:translateY(-5%)}' },
  shake: { icon: 'i-lucide-vibrate', box: 'view-box', keyframes: '0%,100%{transform:translateX(0)}15%,45%{transform:translateX(-5%)}30%,60%{transform:translateX(5%)}' },
  slide: { icon: 'i-lucide-arrow-right-to-line', box: 'view-box', keyframes: '0%{transform:translateX(-18%)}75%,100%{transform:translateX(0)}' },
  draw: {
    icon: 'i-lucide-pen-tool',
    keyframes: (length: string) => `from{stroke-dasharray:${length} ${length};stroke-dashoffset:${length}}to{stroke-dasharray:${length} ${length};stroke-dashoffset:0}`,
  },
  flip: { icon: 'i-lucide-flip-horizontal-2', box: 'fill-box', keyframes: '0%,100%{transform:scaleX(1)}50%{transform:scaleX(-1)}' },
} as const satisfies Record<string, AnimationPreset>

export type PresetId = keyof typeof animationPresets
export const presetIds = Object.keys(animationPresets) as PresetId[]
export const defaultPreset: PresetId = 'fade'

export const defaultAnimationSettings: Readonly<AnimationSettings> = {
  duration: 2,
  delay: 0,
  easing: 'ease-in-out',
  iterations: 'infinite',
  direction: 'normal',
}

function boundedTime(value: number, bounds: { min: number, max: number }, fallback: number) {
  return Number.isFinite(value) ? Math.min(bounds.max, Math.max(bounds.min, value)) : fallback
}

export function presetCss(id: PresetId, target: string, settings: AnimationSettings, reducedMotion: boolean) {
  const preset: AnimationPreset = animationPresets[id]
  const name = `${target}-${id}`
  const duration = boundedTime(settings.duration, DURATION, defaultAnimationSettings.duration)
  const delay = boundedTime(settings.delay, DELAY, defaultAnimationSettings.delay)
  const easing = EASINGS.includes(settings.easing) ? settings.easing : defaultAnimationSettings.easing
  const iterations = ITERATIONS.includes(settings.iterations) ? settings.iterations : defaultAnimationSettings.iterations
  const direction = DIRECTIONS.includes(settings.direction) ? settings.direction : defaultAnimationSettings.direction
  const frames = typeof preset.keyframes === 'function' ? preset.keyframes(`var(--${target}-length)`) : preset.keyframes
  const origin = preset.box ? ` transform-box: ${preset.box}; transform-origin: center;` : ''
  const fallback = reducedMotion ? `\n@media (prefers-reduced-motion: reduce) { .${target} { animation: none; } }` : ''

  return `@keyframes ${name} { ${frames} }\n.${target} {${origin} animation: ${name} ${duration}s ${easing} ${delay}s ${iterations} ${direction} both; }${fallback}\n`
}
