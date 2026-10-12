<script setup lang="ts">
defineProps<{
  size: 'wide' | 'reading'
}>()
</script>

<template>
  <div class="content-page-card" :data-size="size">
    <slot />
  </div>
</template>

<style>
.tools-layout {
  --content-page-wide: 73.75rem;
  --content-page-reading: 60rem;
}
</style>

<style scoped>
.content-page-card {
  --content-page-card-max: var(--content-page-reading, 60rem);
  box-sizing: border-box;
  width: min(100%, var(--content-page-card-max));
  margin-inline: auto;
  padding: clamp(1.5rem, 6.25%, 3.75rem);
  border: 1px solid rgb(15 23 42 / 6%);
  border-radius: clamp(1.375rem, 1rem + 0.8vw, 1.75rem);
  background: var(--color-surface-container-lowest);
  box-shadow: 0 1px 2px rgb(15 23 42 / 4%), 0 10px 28px rgb(15 23 42 / 4%);
}

.content-page-card[data-size='wide'] {
  --content-page-card-max: var(--content-page-wide, 73.75rem);
  padding: clamp(1.5rem, 5.4%, 4rem);
}
</style>
