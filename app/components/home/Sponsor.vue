<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-10">
    <div class="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/60 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 text-secondary">
      <div class="flex items-center gap-3">
        <span class="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold bg-surface-container text-outline font-label-sm">{{ t('home.sponsor') }}</span>
        <span class="font-body-sm text-body-sm text-on-surface font-medium">{{ t('home.sponsorBody') }}</span>
      </div>
      <a class="px-3 py-1.5 rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high font-body-sm text-body-sm transition-colors font-medium" href="https://github.com" rel="noopener noreferrer" target="_blank">{{ t('home.sponsorGithub') }}</a>
    </div>
  </section>
</template>
