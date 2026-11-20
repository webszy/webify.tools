<script setup lang="ts">
import { computerSystems, type AdbLocation, type AdbSettings } from '~/processing/android-tv-debloat/adb'

const settings = defineModel<AdbSettings>({ required: true })
const { messages } = useI18n()
const copy = computed(() => messages.value.tools['android-tv-debloat'].ui)
const group = useId()
const groupLabel = `${group}-label`
const labels = { windows: 'Windows', macos: 'macOS', linux: 'Linux' }
const tabs = computerSystems.map(value => ({ value, label: labels[value] }))
const locations: AdbLocation[] = ['folder', 'path']

function selectSystem(value: string | number) {
  const system = computerSystems.find(system => system === value)
  if (system) settings.value = { ...settings.value, system }
}
</script>

<template>
  <div class="grid min-w-0 gap-2">
    <span :id="groupLabel" class="font-medium">{{ copy.computer }}</span>
    <UTabs
      :model-value="settings.system"
      :items="tabs"
      :aria-labelledby="groupLabel"
      :ui="{ list: 'w-fit max-w-full', trigger: 'px-3', content: 'min-w-0' }"
      @update:model-value="selectSystem"
    >
      <template #content>
        <fieldset class="min-w-0">
          <legend class="font-medium">{{ copy.executable }}</legend>
          <div class="flex flex-wrap gap-x-5">
            <label v-for="location in locations" :key="location" class="tv-radio">
              <input
                type="radio"
                :name="group"
                :value="location"
                :checked="settings.location === location"
                @change="settings = { ...settings, location }"
              >
              <span>{{ copy.locations[location] }}</span>
            </label>
          </div>
        </fieldset>
        <slot />
      </template>
    </UTabs>
  </div>
</template>
