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
        {{ t('home.titleBefore') }}<br><span class="webify-brand">{{ t('home.titleAccent') }}</span>
      </h1>
      <p class="font-body-lg text-[16px] sm:text-[18px] leading-[1.55] text-secondary font-normal max-w-full mx-auto">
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
.home-hero { padding-top: 32px; padding-bottom: 28px; }
.home-hero-title { font-size: clamp(30px, 3.65vw, 52px); line-height: 1.14; text-wrap: balance; }
.webify-brand { color: var(--color-primary); }
.home-hero::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: radial-gradient(ellipse 65% 85% at 50% 0%, #f1ecff, transparent 90%); }
.home-hero-search { display: flex; align-items: center; gap: 12px; width: 100%; max-width: 560px; min-height: 52px; margin-top: 20px; padding: 12px 16px; border: 1px solid var(--color-outline-variant); border-radius: 14px; background: white; box-shadow: 0 4px 16px rgb(21 21 25 / 4%); color: var(--color-secondary); font-size: 15px; line-height: 24px; transition: border-color 180ms, box-shadow 180ms, background 180ms; }
.home-hero-search:hover { border-color: #d9d9e1; box-shadow: 0 5px 20px rgb(21 21 25 / 7%); }
.home-hero-search:active { background: var(--color-surface-container-low); }
.home-hero-search:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
.home-hero-search kbd { padding: 1px 7px; border: 1px solid var(--color-outline-variant); border-radius: 6px; background: var(--color-surface-container-low); font-family: ui-monospace, monospace; font-size: 12px; line-height: 20px; }
.overflow-wrap-anywhere { overflow-wrap: anywhere; }
@media (prefers-reduced-motion: no-preference) {
  .home-hero-title, .home-hero-search { animation: hero-enter 380ms cubic-bezier(.22, 1, .36, 1); }
}
@keyframes hero-enter { from { opacity: .65; transform: translateY(8px); } }
@media (min-width: 1024px) and (max-height: 800px) {
  .home-hero { padding-top: 16px; padding-bottom: 16px; }
  .home-hero-title { font-size: 44px; }
  .home-hero-search { margin-top: 14px; }
  .home-hero p { font-size: 16px; }
}
@media (max-width: 639px) { .home-hero { padding-top: 20px; padding-bottom: 24px; } }
</style>
