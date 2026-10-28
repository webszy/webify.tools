<script setup lang="ts">
const { t } = useI18n()
const { openDockSearch } = useDockSearch()
const shortcutModifier = ref('Ctrl')
onMounted(() => {
  shortcutModifier.value = /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? '⌘' : 'Ctrl'
})
</script>

<template>
  <section class="home-hero relative isolate overflow-hidden w-full max-w-7xl mx-auto px-gutter-desktop">
    <div class="flex flex-col items-center text-center max-w-[1040px] mx-auto">
      <div class="home-hero-badge inline-flex max-w-full items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest shadow-sm mb-3 text-secondary border border-outline-variant/60">
        <UIcon class="shrink-0 text-[15px] text-emerald-600" name="i-lucide-shield-check" aria-hidden="true" />
        <span class="text-label-sm sm:text-body-sm font-medium">{{ t('home.localBadge') }}</span>
      </div>
      <h1 class="home-hero-title font-headline-xl text-on-surface tracking-[-0.035em] font-bold max-w-full mb-3 overflow-wrap-anywhere">
        {{ t('home.titleBefore') }}<br><span class="webify-brand bg-linear-to-r from-[#2563eb] via-primary-container to-primary bg-clip-text text-transparent">{{ t('home.titleAccent') }}</span>
      </h1>
      <p class="font-body-lg text-[16px] sm:text-[18px] leading-[1.55] text-slate-600 font-normal max-w-full mx-auto">
        {{ t('home.subtitle') }}
      </p>
      <button type="button" class="home-hero-search" :aria-label="t('dock.searchLabel')" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" @click="openDockSearch">
        <UIcon name="i-lucide-search" class="size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1 text-left">{{ t('dock.searchPlaceholder') }}</span>
        <kbd class="hidden md:inline-flex shrink-0" aria-hidden="true">{{ shortcutModifier }} K</kbd>
      </button>
    </div>
  </section>
</template>

<style scoped>
.home-hero { padding-top: 24px; padding-bottom: 20px; }
.home-hero-title { font-size: 32px; line-height: 1.12; }

@media (min-width: 768px) {
  .home-hero-title { font-size: 38px; }
}

@media (min-width: 1024px) {
  .home-hero-title { font-size: 44px; }
}

@media (min-width: 1440px) {
  .home-hero-title { font-size: 48px; }
}

.home-hero-search {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 600px;
  min-height: 52px;
  margin-top: 20px;
  padding: 12px 16px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-surface-container-lowest) 72%, transparent);
  -webkit-backdrop-filter: blur(12px) saturate(140%);
  backdrop-filter: blur(12px) saturate(140%);
  box-shadow: 0 3px 12px rgb(15 23 42 / 4%), inset 0 1px 0 var(--color-surface-container-lowest);
  color: var(--color-secondary);
  font-size: 15px;
  line-height: 24px;
  transition: background .15s, border-color .15s;
}

.home-hero-search:hover {
  border-color: color-mix(in srgb, var(--color-outline-variant) 80%, transparent);
  background: color-mix(in srgb, var(--color-surface-container-lowest) 92%, transparent);
}

.home-hero-search:focus-visible {
  outline: 2px solid var(--color-primary-container);
  outline-offset: 4px;
}

.home-hero-search kbd {
  padding: 1px 7px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 40%, transparent);
  border-radius: 6px;
  background: var(--color-surface-container-low);
  font-family: ui-monospace, monospace;
  font-size: 12px;
  line-height: 20px;
}

@media (max-width: 767px) {
  .home-hero-search { min-height: 48px; padding-block: 10px; }
}

@media (prefers-reduced-transparency: reduce) {
  .home-hero-search { background: var(--color-surface-container-lowest); -webkit-backdrop-filter: none; backdrop-filter: none; }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero-search { transition: none; }
}

.home-hero::before {
  content: '';
  position: absolute;
  top: -12px;
  left: 50%;
  width: min(1120px, 100%);
  height: 320px;
  transform: translateX(-50%);
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 62% 62% at 42% 44%, rgb(37 99 235 / 5%), transparent 74%),
    radial-gradient(ellipse 58% 64% at 56% 46%, color-mix(in srgb, var(--color-primary-container) 4%, transparent), transparent 76%),
    radial-gradient(ellipse 44% 58% at 65% 44%, color-mix(in srgb, var(--color-primary) 2%, transparent), transparent 78%);
  opacity: 0.8;
  filter: blur(20px);
}

@media (max-width: 1023px) {
  .home-hero::before {
    top: 0;
    width: min(880px, 100%);
    height: 280px;
    opacity: 0.7;
    filter: blur(18px);
  }
}

@media (max-width: 639px) {
  .home-hero::before {
    top: 16px;
    height: 260px;
    opacity: 0.4;
    filter: blur(16px);
  }
}

.overflow-wrap-anywhere { overflow-wrap: anywhere; }

.webify-brand {
  position: relative;
  display: inline-block;
}

.webify-brand::before,
.webify-brand::after {
  content: '';
  position: absolute;
  left: 3%;
  width: 94%;
  pointer-events: none;
}

.webify-brand::before {
  bottom: -8px;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(to right, #2563eb, var(--color-primary-container), var(--color-primary));
  opacity: 0.8;
  animation: webify-line-reveal 3s cubic-bezier(0.22, 0.61, 0.36, 1) 400ms infinite both;
}

.webify-brand::after {
  bottom: -10px;
  height: 6px;
  background: radial-gradient(circle at center, var(--color-on-primary) 0 1px, var(--color-primary-fixed-dim) 2px, var(--color-primary-container) 2.5px, transparent 3px) left center / 6px 6px no-repeat;
  filter: drop-shadow(0 0 3px rgb(79 70 229 / 35%)) drop-shadow(0 0 5px rgb(37 99 235 / 18%));
  opacity: 0;
  animation: webify-light-sweep 3s cubic-bezier(0.22, 0.61, 0.36, 1) 400ms infinite both;
}

@keyframes webify-line-reveal {
  0% { clip-path: inset(0 100% 0 0 round 999px); opacity: 0.8; }
  26.6667% { clip-path: inset(0 0 0 0 round 999px); opacity: 0.8; animation-timing-function: ease-out; }
  36.6667%, 91.6667% { clip-path: inset(0 0 0 0 round 999px); opacity: 0.48; }
  100% { clip-path: inset(0 0 0 0 round 999px); opacity: 0; }
}

@keyframes webify-light-sweep {
  0% { transform: translateX(-3px); opacity: 0; }
  1.8333% { opacity: 1; }
  26.6667% { transform: translateX(calc(100% - 3px)); opacity: 0.9; }
  36.6667%, 100% { transform: translateX(calc(100% - 3px)); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .webify-brand::before {
    animation: none;
    clip-path: inset(0 0 0 0 round 999px);
    opacity: 0.48;
  }

  .webify-brand::after {
    animation: none;
    opacity: 0;
  }
}
</style>
