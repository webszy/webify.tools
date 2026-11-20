<script setup lang="ts">
import AdbCommandSettings from './AdbCommandSettings.vue'
import CommandBlock from './CommandBlock.vue'
import CopyTextButton from './CopyTextButton.vue'
import { fill } from '~/i18n/translate'
import { buildPackageScript, type AdbSettings, type DisableApproval, type PackageScript } from '~/processing/android-tv-debloat/adb'
import { classifyPackage } from '~/processing/android-tv-debloat/package-catalog'

const props = defineProps<{ packages: readonly string[] }>()
const settings = defineModel<AdbSettings>({ required: true })
const { messages, htmlLang } = useI18n()
const ui = computed(() => messages.value.tools['android-tv-debloat'].ui)
const copy = computed(() => ui.value.scripts)
const selected = computed(() => fill(copy.value.selection, { count: new Intl.NumberFormat(htmlLang.value).format(props.packages.length) }))
const risks = computed(() => new Set(props.packages.map(name => classifyPackage(name).risk)))
const approval = reactive<DisableApproval>({ high: false, unknown: false })
const canDisable = computed(() => (!risks.value.has('high') || approval.high) && (!risks.value.has('unknown') || approval.unknown))
const restore = computed(() => buildPackageScript('restore', props.packages, settings.value))
const disable = computed(() => canDisable.value ? buildPackageScript('disable', props.packages, settings.value, approval) : undefined)
const downloadError = ref(false)
const downloads = new Map<string, ReturnType<typeof setTimeout>>()

watch(() => props.packages, () => {
  approval.high = false
  approval.unknown = false
  downloadError.value = false
}, { flush: 'sync' })

function runCommand(filename: string) {
  return settings.value.system === 'windows' ? `.\\${filename}` : `sh ./${filename}`
}

function releaseDownload(url: string) {
  clearTimeout(downloads.get(url))
  downloads.delete(url)
  URL.revokeObjectURL(url)
}

function download(script?: PackageScript) {
  if (!script) return
  downloadError.value = false
  let url: string | undefined
  try {
    const blob = new Blob([script.content], { type: 'text/plain;charset=utf-8' })
    const objectUrl = URL.createObjectURL(blob)
    url = objectUrl
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = script.filename
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloads.set(objectUrl, setTimeout(() => releaseDownload(objectUrl), 60_000))
  }
  catch {
    if (url) releaseDownload(url)
    downloadError.value = true
  }
}

onBeforeUnmount(() => {
  for (const url of downloads.keys()) releaseDownload(url)
})
</script>

<template>
  <p>{{ selected }}</p>
  <p class="tv-emphasis">{{ copy.preparation }}</p>
  <AdbCommandSettings v-model="settings" />

  <section class="tv-script-option">
    <h3 class="tv-subheading">{{ copy.restore }}</h3>
    <div class="tv-actions">
      <UButton type="button" class="tv-primary" icon="i-lucide-download" :label="copy.downloadRestore" @click="download(restore)" />
      <CopyTextButton :text="restore.content" :label="copy.copyRestore" />
    </div>
    <details class="tv-details">
      <summary>{{ copy.previewRestore }}</summary>
      <pre class="tv-preview"><code data-tv-script="restore">{{ restore.content }}</code></pre>
    </details>
  </section>

  <section class="tv-script-option">
    <h3 class="tv-subheading">{{ copy.disable }}</h3>
    <div class="tv-warning">
      <div class="flex items-start gap-2 font-semibold">
        <UIcon name="i-lucide-triangle-alert" class="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{{ copy.beforeDisable }}</span>
      </div>
      <ul class="mt-2 list-disc space-y-1 ps-5">
        <li v-for="warning in copy.warnings" :key="warning">{{ warning }}</li>
      </ul>
    </div>
    <div v-if="risks.has('high') || risks.has('unknown')">
      <label v-if="risks.has('high')" class="tv-radio">
        <input v-model="approval.high" type="checkbox">
        <span>{{ copy.confirmHigh }}</span>
      </label>
      <label v-if="risks.has('unknown')" class="tv-radio">
        <input v-model="approval.unknown" type="checkbox">
        <span>{{ copy.confirmUnknown }}</span>
      </label>
    </div>
    <div class="tv-actions">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        icon="i-lucide-download"
        :disabled="!disable"
        :label="copy.downloadDisable"
        @click="download(disable)"
      />
      <CopyTextButton :text="disable?.content ?? ''" :label="copy.copyDisable" />
    </div>
    <details v-if="disable" class="tv-details">
      <summary>{{ copy.previewDisable }}</summary>
      <pre class="tv-preview"><code data-tv-script="disable">{{ disable.content }}</code></pre>
    </details>
  </section>
  <p v-if="downloadError" class="tv-error" role="alert">{{ copy.downloadError }}</p>
  <details class="tv-details">
    <summary>{{ copy.run }}</summary>
    <div class="grid gap-3">
      <p>{{ copy[settings.location] }}</p>
      <p>{{ ui.guide.target }}</p>
      <CommandBlock :label="copy.restore" :command="runCommand(restore.filename)" />
      <CommandBlock v-if="disable" :label="copy.disable" :command="runCommand(disable.filename)" />
    </div>
  </details>
  <p>{{ ui.guide.finish }}</p>
</template>

<style scoped>
.tv-script-option { display: grid; gap: 10px; border-top: 1px solid var(--color-outline-variant); padding-top: 14px; }
.tv-emphasis { font-weight: 600; }
.tv-warning {
  padding: 12px 14px;
  border: 1px solid var(--color-tertiary-fixed-dim);
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-tertiary-fixed) 38%, var(--color-surface-container-lowest));
  color: var(--color-tertiary);
}
.tv-preview {
  max-height: 18rem;
  padding: 10px 12px;
  overflow: auto;
  border-radius: 8px;
  background: var(--color-surface-container-lowest);
  font-size: .8125rem;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
