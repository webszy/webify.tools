<script setup lang="ts">
const { localePath } = useLocaleRoute()
const { t } = useI18n()
</script>
<template>
  <footer class="w-full bg-surface-container-lowest border-t border-outline-variant py-space-xl site-footer">
    <div class="max-w-7xl mx-auto px-gutter-desktop flex flex-col md:flex-row items-center justify-between gap-space-lg text-secondary">
      <div class="flex flex-col sm:flex-row items-center gap-space-sm text-center sm:text-left">
        <span class="font-body-sm text-body-sm text-on-surface font-semibold">Webify.tools</span>
        <span class="hidden sm:inline text-outline-variant">·</span>
        <span class="font-body-sm text-body-sm">{{ t('nav.footerTagline') }}</span>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-space-lg">
        <nav class="flex flex-wrap items-center justify-center gap-space-md" data-active-classes="text-primary font-medium">
          <NuxtLink class="transition-colors text-on-surface-variant font-medium" :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/about')">{{ t('nav.about') }}</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/mcp')">Webify MCP</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/faq')">{{ t('nav.faq') }}</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/changelog')">{{ t('changelog.title') }}</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/privacy')">{{ t('nav.privacy') }}</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/terms')">{{ t('nav.terms') }}</NuxtLink>
        </nav>
        <div class="flex items-center gap-space-xs pl-space-md border-l border-outline-variant/60">
          <UIcon class="shrink-0 text-outline text-[16px]" name="i-lucide-lock-keyhole"/>
          <span class="font-label-sm text-label-sm text-outline">{{ t('nav.footerPrivacy') }}</span>
        </div>
      </div>
    </div>
  </footer>
</template>
