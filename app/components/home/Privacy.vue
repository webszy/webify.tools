<script setup lang="ts">
const { t, localePath } = useI18n()
</script>
<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-14">
    <div class="p-8 md:p-10 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-sm">
      <div class="max-w-2xl mb-8">
        <span class="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-primary mb-2 block">{{ t('home.privacyKicker') }}</span>
        <h2 class="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">{{ t('home.privacyTitle') }}</h2>
        <p class="font-body-lg text-body-lg text-secondary mt-2">{{ t('home.privacyBody') }}</p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div class="flex flex-col">
          <div class="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface mb-4">
            <UIcon class="shrink-0 text-[22px] text-primary" name="i-lucide-lock-keyhole"/>
          </div>
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">{{ t('home.privateByDesign') }}</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">{{ t('home.privateByDesignBody') }}</p>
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
          <h3 class="font-headline-md text-headline-md text-on-surface font-semibold mb-2">{{ t('home.instant') }}</h3>
          <p class="font-body-sm text-body-sm text-secondary leading-relaxed">{{ t('home.instantBody') }}</p>
        </div>
      </div>
      <div class="mt-8 pt-6 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-4 text-secondary font-label-sm text-label-sm">
        <div class="flex flex-wrap items-center gap-6">
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-emerald-600" name="i-lucide-badge-check"/>
            <span>{{ t('home.clientSide') }}</span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-primary" name="i-lucide-shield"/>
            <span>{{ t('home.noTracking') }}</span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon class="shrink-0 text-[18px] text-emerald-600" name="i-lucide-code"/>
            <span>{{ t('home.openSource') }}</span>
          </div>
        </div>
        <NuxtLink class="inline-flex items-center gap-1 text-on-surface hover:text-primary font-body-sm text-body-sm font-medium transition-colors" :to="localePath('/privacy')">{{ t('home.learnPrivacy') }} <UIcon class="shrink-0 text-[16px]" name="i-lucide-arrow-right"/>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
