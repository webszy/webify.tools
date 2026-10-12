<script setup lang="ts">
const { unprefixedPath } = useLocaleRoute()
const isToolPage = computed(() => /^\/(image|document|video|privacy|metadata)-tools\/[^/]+\/?$/.test(unprefixedPath.value))
const isContentPage = computed(() => ['/about', '/faq', '/privacy', '/terms'].includes(unprefixedPath.value))
</script>
<template>
  <div class="tools-layout" :class="{ 'tools-layout-tool': isToolPage }">
    <SiteHeader />
    <main class="flex-1" :class="isContentPage ? 'content-page-main' : { container: unprefixedPath !== '/' }">
      <slot />
    </main>
    <HomeDockbar />
  </div>
</template>

<style scoped>
.tools-layout > main {
  padding-bottom: var(--dock-clearance);
}

.content-page-main {
  width: min(80rem, calc(100% - 2rem));
  margin-inline: auto;
  padding-top: 56px;
  min-height: 65vh;
}

.tools-layout-tool {
  --color-background: #fbfcfe;
  --color-surface: #fbfcfe;
  background: var(--color-background);
}
</style>
