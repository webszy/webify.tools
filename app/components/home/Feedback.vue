<script setup lang="ts">
import { publishedLegalEmail } from '~/config/legal'
import { siteConfig } from '~/config/siteConfig'

const { t } = useI18n()
const suggestMailto = computed(() => {
  const email = publishedLegalEmail(siteConfig.contact.email)
  return email ? `mailto:${email}` : null
})
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-gutter-desktop pb-12">
    <div class="p-6 rounded-2xl bg-surface-container flex flex-col sm:flex-row items-center justify-between gap-4">
      <div class="flex items-center gap-3 text-center sm:text-left">
        <UIcon class="shrink-0 text-primary" name="i-lucide-lightbulb" size="32" aria-hidden="true" />
        <div>
          <h2 class="font-body-lg text-body-lg text-on-surface font-semibold tracking-[normal]">{{ t('home.feedbackTitle') }}</h2>
          <p class="font-body-sm text-body-sm text-secondary">{{ t('home.feedbackBody') }}</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <a v-if="suggestMailto" class="px-4 py-2 rounded-lg bg-on-surface text-surface-container-lowest font-body-sm text-body-sm font-medium hover:bg-on-surface/90 transition-colors shadow-sm" :href="suggestMailto">
          {{ t('home.suggestCta') }}
        </a>
      </div>
    </div>
  </section>
</template>
