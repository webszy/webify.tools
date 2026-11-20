<script setup lang="ts">
import AdbCommandSettings from './AdbCommandSettings.vue'
import CommandBlock from './CommandBlock.vue'
import { adbExecutable, connectionCommand, parseAdbPort, parseIpAddress, type AdbSettings } from '~/processing/android-tv-debloat/adb'

const settings = defineModel<AdbSettings>({ required: true })
const emit = defineEmits<{ import: [] }>()
const { messages } = useI18n()
const tool = computed(() => messages.value.tools['android-tv-debloat'])
const copy = computed(() => tool.value.ui)
const guide = computed(() => copy.value.guide)
const steps = ['install', 'developer', 'connect', 'verify', 'packages', 'paste'] as const
type SetupStep = typeof steps[number]
const step = ref<SetupStep>('install')
const index = computed(() => steps.indexOf(step.value))
const stepItems = computed(() => steps.map(value => ({ value, title: guide.value.steps[value] })))
const heading = useTemplateRef<HTMLElement>('heading')
const headings = computed(() => ({
  install: guide.value.install,
  developer: tool.value.content.sections.developer.title,
  connect: tool.value.content.sections.connect.title,
  verify: guide.value.verify,
  packages: tool.value.content.sections.packages.title,
  paste: copy.value.stages.import,
}))
const connectionMethods = ['wireless', 'legacy', 'usb'] as const
const method = ref<typeof connectionMethods[number]>('wireless')
const address = ref('')
const pairingPort = ref('')
const connectionPort = ref('')
const executable = computed(() => adbExecutable(settings.value))
const addressError = computed(() => address.value && !parseIpAddress(address.value) ? guide.value.addressError : undefined)
const pairError = computed(() => pairingPort.value && parseAdbPort(pairingPort.value) === undefined ? guide.value.portError : undefined)
const portError = computed(() => connectionPort.value && parseAdbPort(connectionPort.value) === undefined ? guide.value.portError : undefined)
const pair = computed(() => connectionCommand(settings.value, 'pair', address.value, pairingPort.value))
const connect = computed(() => connectionCommand(settings.value, 'connect', address.value, method.value === 'legacy' ? '5555' : connectionPort.value))
const connectionStates = { authorized: 'device', unauthorized: 'unauthorized', offline: 'offline', missing: 'no devices' } as const

function selectStep(value: string | number | undefined) {
  const next = steps.find(item => item === value)
  if (next) step.value = next
}

watch(step, () => heading.value?.focus(), { flush: 'post' })
</script>

<template>
  <UStepper
    :model-value="step"
    :items="stepItems"
    :linear="false"
    :ui="{
      header: 'grid grid-cols-3 gap-2 sm:grid-cols-6',
      item: 'min-w-0 items-center text-center',
      container: 'w-full justify-center',
      trigger: 'min-h-11 min-w-11',
      separator: 'hidden',
      title: 'whitespace-normal wrap-anywhere text-xs',
      content: 'min-w-0 pt-4',
    }"
    @update:model-value="selectStep"
  >
    <template #content>
      <div class="grid min-w-0 gap-4">
        <h3 ref="heading" class="tv-subheading" tabindex="-1">{{ headings[step] }}</h3>

        <template v-if="step === 'install'">
          <p>{{ guide.terminal }}</p>
          <UButton
            to="https://developer.android.com/tools/releases/platform-tools"
            target="_blank"
            rel="noopener noreferrer"
            color="primary"
            variant="link"
            icon="i-lucide-external-link"
            class="w-fit max-w-full px-0 text-start"
            :label="guide.download"
          />
          <p>{{ guide.locationHelp }}</p>
          <AdbCommandSettings v-model="settings">
            <CommandBlock :label="guide.version" :command="`${executable} version`" />
          </AdbCommandSettings>
        </template>

        <template v-else-if="step === 'developer'">
          <dl class="tv-paths grid gap-3 sm:grid-cols-2">
            <div><dt>Google TV</dt><dd>{{ guide.googleTvPath }}</dd></div>
            <div><dt>Android TV</dt><dd>{{ guide.androidTvPath }}</dd></div>
          </dl>
          <p>{{ guide.developer }}</p>
        </template>

        <template v-else-if="step === 'connect'">
          <fieldset class="min-w-0">
            <legend class="font-medium">{{ guide.method }}</legend>
            <div class="flex flex-wrap gap-x-5">
              <label v-for="choice in connectionMethods" :key="choice" class="tv-radio">
                <input v-model="method" type="radio" name="tv-connection-method" :value="choice">
                <span>{{ guide.methods[choice] }}</span>
              </label>
            </div>
          </fieldset>
          <p>{{ guide[method] }}</p>
          <template v-if="method !== 'usb'">
            <div class="grid min-w-0 gap-3 sm:grid-cols-3">
              <UFormField :label="guide.address" :error="addressError" :description="guide.addressHelp" class="min-w-0 sm:col-span-3">
                <UInput
                  v-model="address"
                  class="w-full"
                  :ui="{ base: 'font-mono' }"
                  placeholder="192.168.1.40"
                  autocomplete="off"
                  autocapitalize="off"
                  :spellcheck="false"
                />
              </UFormField>
              <template v-if="method === 'wireless'">
                <UFormField :label="guide.pairPort" :error="pairError" class="min-w-0">
                  <UInput v-model="pairingPort" class="w-full" inputmode="numeric" autocomplete="off" />
                </UFormField>
                <UFormField :label="guide.connectPort" :error="portError" class="min-w-0">
                  <UInput v-model="connectionPort" class="w-full" inputmode="numeric" autocomplete="off" />
                </UFormField>
              </template>
            </div>
            <CommandBlock v-if="method === 'wireless' && pair" :label="guide.pairCommand" :command="pair" />
            <CommandBlock v-if="connect" :label="guide.connectCommand" :command="connect" />
            <details v-if="method === 'legacy'" class="tv-details">
              <summary>{{ guide.tcpip }}</summary>
              <CommandBlock :label="guide.tcpip" :command="`${executable} tcpip 5555`" />
            </details>
          </template>
          <CommandBlock v-else :label="guide.usbCommand" :command="`${executable} devices`" />
        </template>

        <template v-else-if="step === 'verify'">
          <CommandBlock :label="guide.verifyCommand" :command="`${executable} devices -l`" />
          <p>{{ guide.target }}</p>
          <dl class="tv-states">
            <div v-for="(label, state) in connectionStates" :key="state">
              <dt><code>{{ label }}</code></dt>
              <dd>{{ guide.states[state] }}</dd>
            </div>
          </dl>
          <details class="tv-details">
            <summary>{{ guide.troubleshooting }}</summary>
            <ul class="list-disc space-y-1 ps-5">
              <li v-for="issue in guide.issues" :key="issue">{{ issue }}</li>
            </ul>
          </details>
        </template>

        <template v-else-if="step === 'packages'">
          <p>{{ tool.content.sections.packages.body }}</p>
          <CommandBlock :label="guide.allPackages" :command="`${executable} shell pm list packages`" />
          <details class="tv-details">
            <summary>{{ guide.packageOptions }}</summary>
            <div class="grid gap-3">
              <CommandBlock :label="guide.systemPackages" :command="`${executable} shell pm list packages -s`" />
              <CommandBlock :label="guide.thirdPartyPackages" :command="`${executable} shell pm list packages -3`" />
            </div>
          </details>
        </template>

        <template v-else>
          <p>{{ guide.paste }}</p>
          <p>{{ guide.finish }}</p>
        </template>
      </div>
    </template>
  </UStepper>

  <div class="tv-actions justify-between">
    <UButton
      type="button"
      variant="outline"
      color="neutral"
      icon="i-lucide-arrow-left"
      :disabled="index === 0"
      :label="copy.previous"
      @click="selectStep(steps[index - 1])"
    />
    <UButton
      v-if="index < steps.length - 1"
      type="button"
      class="tv-primary"
      trailing-icon="i-lucide-arrow-right"
      :label="copy.next"
      @click="selectStep(steps[index + 1])"
    />
    <UButton v-else type="button" class="tv-primary" :label="guide.openImport" @click="emit('import')" />
  </div>
</template>

<style scoped>
.tv-paths > div {
  padding: 12px;
  border: 1px solid var(--color-outline-variant);
  border-radius: 12px;
  background: var(--color-surface-container-low);
}
dt { font-weight: 600; }
dd { color: var(--color-secondary); }
.tv-states > div {
  display: grid;
  grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
  gap: 6px;
  padding-block: 6px;
}
@media (max-width: 380px) {
  .tv-states > div { grid-template-columns: minmax(0, 1fr); }
}
</style>
