<script setup lang="ts">
const { localePath } = useLocaleRoute()
</script>
<template>
  <footer class="w-full bg-surface-container-lowest border-t border-outline-variant py-space-xl">
    <div class="max-w-7xl mx-auto px-gutter-desktop flex flex-col md:flex-row items-center justify-between gap-space-lg text-secondary">
      <div class="flex flex-col sm:flex-row items-center gap-space-sm text-center sm:text-left">
        <span class="font-body-sm text-body-sm text-on-surface font-semibold">Webify.tools</span>
        <span class="hidden sm:inline text-outline-variant">·</span>
        <span class="font-body-sm text-body-sm">Fast browser utilities. Built for fast, private browser-based workflows.</span>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-space-lg">
        <nav class="flex items-center gap-space-md" data-active-classes="text-primary font-medium">
          <NuxtLink class="transition-colors text-on-surface-variant font-medium" :to="localePath('/')">Home</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/privacy')">Privacy</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/terms')">Terms</NuxtLink>
          <NuxtLink class="font-body-sm text-body-sm text-on-surface-variant hover:text-on-surface transition-colors" :to="localePath('/#about')">About</NuxtLink>
        </nav>
        <div class="flex items-center gap-space-xs pl-space-md border-l border-outline-variant/60">
          <UIcon class="shrink-0 text-outline text-[16px]" name="i-lucide-lock-keyhole"/>
          <span class="font-label-sm text-label-sm text-outline">Files processed locally in your browser</span>
        </div>
      </div>
    </div>
  </footer>
</template>
