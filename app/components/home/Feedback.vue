<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop pb-12">
    <div class="p-6 rounded-2xl bg-surface-container flex flex-col sm:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3 text-center sm:text-left">
        <UIcon class="shrink-0 text-primary text-[24px]" name="i-lucide-terminal"/>
        <div>
          <h4 class="font-body-lg text-body-lg text-on-surface font-semibold">{{ t('home.feedbackTitle') }}</h4>
          <p class="font-body-sm text-body-sm text-secondary">{{ t('home.feedbackBody') }}</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <a class="px-4 py-2 rounded-lg bg-on-surface text-surface-container-lowest font-body-sm text-body-sm font-medium hover:bg-on-surface/90 transition-colors shadow-sm" href="https://github.com" rel="noopener noreferrer" target="_blank">
          {{ t('home.requestGithub') }}
        </a>
      </div>
    </div>
  </section>
</template>
