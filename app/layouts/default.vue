<script setup lang="ts">
const { unprefixedPath } = useLocaleRoute()
</script>
<template>
  <div class="tools-layout">
    <SiteHeader />
    <main :class="unprefixedPath === '/' ? 'flex-1' : 'container flex-1'">
      <slot />
    </main>
    <SiteFooter v-if="unprefixedPath !== '/'" />
  </div>
</template>
