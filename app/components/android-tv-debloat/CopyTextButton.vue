<script setup lang="ts">
const props = defineProps<{ text: string, label: string }>()
const { messages, t } = useI18n()
const copy = computed(() => messages.value.tools['android-tv-debloat'].ui)
const toast = useToast()
let request = 0

async function copyText() {
  if (!props.text) return
  const current = ++request
  const text = props.text
  const close = { variant: 'link' as const, 'aria-label': t('common.close') }
  try {
    await navigator.clipboard.writeText(text)
    if (current === request && text === props.text) toast.add({ title: copy.value.copied, color: 'success', close })
  }
  catch {
    if (current === request && text === props.text) toast.add({ title: copy.value.copyError, color: 'error', close })
  }
}

onBeforeUnmount(() => { request++ })
</script>

<template>
  <UButton
    type="button"
    color="neutral"
    variant="outline"
    icon="i-lucide-copy"
    :disabled="!text"
    :label="label"
    @click="copyText"
  />
</template>
