<script setup lang="ts">
import { useId } from 'vue'

export type TransformStatus = 'idle' | 'ready' | 'processing' | 'success'

withDefaults(defineProps<{
  inputLabel: string
  outputLabel: string
  agentRegions?: boolean
  status?: TransformStatus
  /** Disable the entry sweep when returning to an already-ready input. */
  animateReady?: boolean
}>(), { status: 'idle', animateReady: true })

defineSlots<{
  'input'?: () => unknown
  'input-meta'?: () => unknown
  'output'?: () => unknown
  'output-meta'?: () => unknown
  'controls'?: () => unknown
}>()

const id = useId()
</script>

<template>
  <div class="transform-layout">
    <div class="transform-workspace">
      <section class="transform-panel" :data-agent-id="agentRegions ? 'input-panel' : undefined" :aria-labelledby="`${id}-input-heading`">
        <h2 :id="`${id}-input-heading`" class="transform-panel-heading">{{ inputLabel }}</h2>
        <div class="transform-surface"><slot name="input" /></div>
        <div class="transform-pane-info"><slot name="input-meta" /></div>
      </section>

      <div
        class="transform-arrow"
        :data-state="status"
        :class="{ 'transform-arrow-entering': status === 'ready' && animateReady }"
        aria-hidden="true"
      >
        <span class="transform-arrow-indicator">
          <UIcon name="i-lucide-arrow-right" class="transform-arrow-icon transform-arrow-desktop" />
          <UIcon name="i-lucide-arrow-down" class="transform-arrow-icon transform-arrow-mobile" />
        </span>
      </div>

      <section class="transform-panel" :data-agent-id="agentRegions ? 'output-panel' : undefined" :aria-labelledby="`${id}-output-heading`">
        <h2 :id="`${id}-output-heading`" class="transform-panel-heading">{{ outputLabel }}</h2>
        <div class="transform-surface"><slot name="output" /></div>
        <div class="transform-pane-info"><slot name="output-meta" /></div>
      </section>
    </div>

    <div v-if="$slots.controls" class="transform-controls-area" :data-agent-id="agentRegions ? 'controls' : undefined"><slot name="controls" /></div>
  </div>
</template>

<style scoped>
.transform-layout {
  --transform-preview-height: 400px;
  --transform-preview-background: #f7f8fa;
  --transform-preview-border: color-mix(in srgb, var(--color-outline-variant) 50%, transparent);
}
.transform-surface { height: var(--transform-preview-height); min-width: 0; overflow: hidden; border: 1px solid var(--transform-preview-border); border-radius: 20px; background: var(--transform-preview-background); box-shadow: inset 0 1px 0 rgb(255 255 255 / 85%), 0 2px 12px rgb(15 23 42 / 2%); }
/* Let slotted controls keep their outside keyboard focus rings visible. */
.transform-surface:focus-within { overflow: visible; }

.transform-workspace { display: grid; grid-template-columns: minmax(0, 1fr) 32px minmax(0, 1fr); gap: 28px; }
.transform-panel { display: grid; grid-template-rows: 24px var(--transform-preview-height) auto; align-content: start; gap: 12px; min-width: 0; }
.transform-layout .transform-panel-heading { display: flex; align-items: center; margin: 0; font-size: 13px; font-weight: 600; line-height: 20px; letter-spacing: -.01em; }
.transform-arrow { display: grid; grid-template-rows: 24px var(--transform-preview-height); gap: 12px; align-content: start; color: color-mix(in srgb, var(--color-secondary) 50%, white); pointer-events: none; }
.transform-arrow-indicator { grid-row: 2; place-self: center; width: 32px; height: 32px; }
.transform-arrow-icon { position: relative; display: block; width: 100%; height: 100%; opacity: .9; }
.transform-arrow-mobile { display: none; }
.transform-arrow[data-state='ready'] { color: color-mix(in srgb, var(--color-primary-container) 78%, var(--color-secondary)); }
.transform-arrow[data-state='processing'], .transform-arrow[data-state='success'] { color: var(--color-primary-container); }
/* The existing Iconify SVG mask clips the light to the arrow itself. */
.transform-arrow-icon::after { content: ''; position: absolute; inset: 0; background-image: linear-gradient(90deg, transparent 35%, var(--color-secondary-container) 45%, var(--color-primary-fixed) 50%, var(--color-inverse-primary) 55%, transparent 65%); background-size: 300% 100%; background-position: 100% 0; opacity: 0; }
.transform-arrow-entering .transform-arrow-icon::after { animation: transform-arrow-sweep-x 600ms ease-out; }
.transform-arrow[data-state='processing'] .transform-arrow-icon::after { animation: transform-arrow-sweep-x 1.4s linear infinite; }
.transform-arrow[data-state='success'] .transform-arrow-icon { animation: transform-arrow-complete 380ms ease-out; }
.transform-pane-info { min-width: 0; padding-inline: 2px; }
.transform-controls-area { margin: 36px auto 0; }
@keyframes transform-arrow-sweep-x { 0% { background-position: 100% 0; opacity: 0; } 20% { opacity: .6; } 80% { opacity: .6; } 100% { background-position: 0 0; opacity: 0; } }
@keyframes transform-arrow-sweep-y { 0% { background-position: 0 100%; opacity: 0; } 20% { opacity: .6; } 80% { opacity: .6; } 100% { background-position: 0 0; opacity: 0; } }
@keyframes transform-arrow-complete { 0%, 100% { transform: scale(1); opacity: .9; } 45% { transform: scale(1.05); opacity: 1; } }
@media (min-width: 768px) and (max-width: 959px) {
  .transform-layout { --transform-preview-height: 360px; }
  .transform-workspace { gap: 20px; }
}
@media (max-width: 767px) {
  .transform-layout { --transform-preview-height: clamp(240px, 78vw, 360px); }
  .transform-workspace { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .transform-arrow { display: grid; grid-template-rows: 28px; place-items: center; gap: 0; }
  .transform-arrow-indicator { grid-row: 1; width: 28px; height: 28px; }
  .transform-arrow-desktop { display: none; }
  .transform-arrow-mobile { display: block; }
  .transform-arrow-icon::after { background-image: linear-gradient(180deg, transparent 35%, var(--color-secondary-container) 45%, var(--color-primary-fixed) 50%, var(--color-inverse-primary) 55%, transparent 65%); background-size: 100% 300%; background-position: 0 100%; }
  .transform-arrow-entering .transform-arrow-icon::after, .transform-arrow[data-state='processing'] .transform-arrow-icon::after { animation-name: transform-arrow-sweep-y; }
  .transform-controls-area { margin-top: 32px; }
}

@media (prefers-reduced-motion: reduce) {
  .transform-arrow-icon, .transform-arrow-icon::after { animation: none !important; }
  .transform-arrow-icon::after { opacity: 0; }
}
@media (max-width: 639px) {
  .transform-surface { border-radius: 18px; }
}
</style>
