<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-10">
    <div class="w-full min-h-[50px] p-3 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-center justify-between text-secondary">
      <div class="flex items-center gap-2 text-label-sm font-label-sm text-outline">
        <UIcon class="shrink-0 text-[16px]" name="i-lucide-panel-top"/>
        <span>{{ t('home.sponsoredPlacement') }}</span>
      </div>
      <span class="font-label-sm text-label-sm text-outline">{{ t('home.adReserved') }}</span>
    </div>
  </section>
</template>
