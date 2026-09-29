<script setup lang="ts">
const route = useRoute()
</script>
<template>
  <div class="tools-layout">
    <SiteHeader />
    <main :class="route.path === '/' ? 'flex-1' : 'container flex-1'">
      <slot />
    </main>
    <SiteFooter v-if="route.path !== '/'" />
  </div>
</template>
