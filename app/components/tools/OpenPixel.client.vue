<script setup lang="ts">
const props = defineProps<{ toolId: string }>()
const src = ref('')
onMounted(() => {
  src.value = `/api/Stats/${encodeURIComponent(props.toolId)}?t=${Date.now()}`
})
</script>

<template>
  <img v-if="src" :src="src" width="1" height="1" alt="" aria-hidden="true" referrerpolicy="no-referrer" class="tool-open-pixel">
</template>

<style scoped>
.tool-open-pixel {
  position: fixed;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
</style>
