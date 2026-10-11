<script setup lang="ts">
const { unprefixedPath } = useLocaleRoute()
const isToolPage = computed(() => /^\/(image|document|video|privacy|metadata)-tools\/[^/]+\/?$/.test(unprefixedPath.value))
</script>
<template>
  <div class="tools-layout" :class="{ 'tools-layout-tool': isToolPage }">
    <SiteHeader />
    <main class="flex-1" :class="{ container: unprefixedPath !== '/' }">
      <slot />
    </main>
    <HomeDockbar />
  </div>
</template>

<style scoped>
.tools-layout > main {
  padding-bottom: calc(140px + env(safe-area-inset-bottom, 0px));
}

.tools-layout-tool {
  --color-background: #fbfcfe;
  --color-surface: #fbfcfe;
  background: var(--color-background);
}
</style>
