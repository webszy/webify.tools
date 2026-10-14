<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <section class="home-hero relative isolate overflow-hidden w-full max-w-7xl mx-auto px-gutter-desktop py-12">
    <div class="flex flex-col items-center text-center max-w-[1040px] mx-auto">
      <div class="home-hero-badge inline-flex max-w-full items-center gap-2 px-3 py-1 rounded-full bg-surface-container-lowest shadow-sm mb-6 text-secondary border border-outline-variant/60">
        <UIcon class="shrink-0 text-[15px] text-emerald-600" name="i-lucide-shield-check" aria-hidden="true" />
        <span class="text-label-sm sm:text-body-sm font-medium">{{ t('home.localBadge') }}</span>
      </div>
      <h1 class="font-headline-xl text-[clamp(36px,8.5vw,42px)] md:text-[clamp(48px,6.5vw,52px)] lg:text-[clamp(56px,5vw,60px)] leading-[1.08] text-on-surface tracking-[-0.035em] font-bold max-w-full mb-5 overflow-wrap-anywhere">
        {{ t('home.titleBefore') }}<span class="webify-brand bg-linear-to-r from-[#2563eb] via-primary-container to-primary bg-clip-text text-transparent">{{ t('home.titleAccent') }}</span>
      </h1>
      <p class="font-body-lg text-[16px] sm:text-[18px] lg:text-[19px] leading-[1.55] text-slate-600 font-normal max-w-[900px] mx-auto">
        {{ t('home.subtitle') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
@media (min-width: 1024px) and (max-height: 900px) {
  .home-hero { padding-top: 28px; padding-bottom: 28px; }
  .home-hero-badge { margin-bottom: 16px; }
  .home-hero h1 { margin-bottom: 16px; }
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
