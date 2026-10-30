<script setup lang="ts">
const { t, localePath } = useI18n()
</script>
<template>
  <section id="about" class="w-full max-w-7xl mx-auto px-gutter-desktop mb-14">
    <div class="privacy-panel p-6 md:p-8 rounded-3xl">
      <div class="max-w-2xl mb-6">
        <span class="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-primary mb-2 block">{{ t('home.privacyKicker') }}</span>
        <h2 class="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">{{ t('home.privacyTitle') }}</h2>
        <p class="font-body-lg text-body-lg text-secondary mt-2">{{ t('home.privacyBody') }}</p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-lock-keyhole"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">{{ t('home.localProcessing') }}</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">{{ t('home.localProcessingBody') }}</p>
        </div>
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-user-round-x"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">{{ t('home.noAccount') }}</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">{{ t('home.noAccountBody') }}</p>
        </div>
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-zap"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">{{ t('home.fastByDesign') }}</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">{{ t('home.fastByDesignBody') }}</p>
        </div>
      </div>
      <div class="mt-8 pt-6 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-4 text-secondary font-label-sm text-label-sm">
        <NuxtLink class="inline-flex items-center gap-1 text-on-surface hover:text-primary font-body-sm text-body-sm font-medium transition-colors" :to="localePath('/privacy')">{{ t('home.learnPrivacy') }} <UIcon class="shrink-0 text-[16px]" name="i-lucide-arrow-right"/>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.privacy-panel { background: var(--color-inverse-surface); --color-on-surface: #ffffff; --color-secondary: #d5d5dd; --color-primary: #c9b8ff; --color-surface-container: #38383f; --color-outline-variant: #666670; }
.privacy-panel p { color: var(--color-secondary); }
.privacy-panel a { display: inline-flex; min-height: 44px; align-items: center; padding: 10px 18px; border-radius: 999px; background: white; color: #151519; }
.privacy-panel a:hover { background: #f1ecff; }
</style>
