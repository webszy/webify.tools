<script setup lang="ts">
import { isPublicMcpTool } from '~/utils/public-mcp-tools'
import { mcpCopy, mcpPrompt } from '~/i18n/mcp'

const { locale, localePath, messages } = useI18n()
const { localizedTools } = useLocalizedTools()
const { localizedCategories } = useLocalizedCategories()
const hero = computed(() => messages.value.mcp)
const copy = computed(() => mcpCopy[locale.value])
const headline = computed(() => hero.value.title.split(/(?<=[.。])/u))
const stepIcons = ['i-lucide-bot', 'i-lucide-list-checks', 'i-lucide-panels-top-left']
const featureIcons = ['i-lucide-shield-check', 'i-lucide-package-check', 'i-lucide-route', 'i-lucide-users-round']

const supported = computed(() => localizedTools.value.filter(tool => isPublicMcpTool(locale.value, tool.id)))
const groups = computed(() => localizedCategories.value.flatMap(({ slug, name }) => {
  const tools = supported.value.filter(tool => tool.category === slug)
  return tools.length ? [{ slug, name, tools }] : []
}))

usePageSeo({
  title: () => hero.value.seoTitle,
  description: () => hero.value.seoDescription,
})

const feedback = ref<'idle' | 'copying' | 'copied' | 'failed'>('idle')
let reset: ReturnType<typeof setTimeout> | undefined
let request = 0

function resetFeedback() {
  request++
  clearTimeout(reset)
  feedback.value = 'idle'
}
watch(locale, resetFeedback)
onBeforeUnmount(resetFeedback)

async function copyPrompt() {
  const current = ++request
  clearTimeout(reset)
  feedback.value = 'copying'
  try {
    await navigator.clipboard.writeText(mcpPrompt)
    if (current !== request) return
    feedback.value = 'copied'
    reset = setTimeout(resetFeedback, 2200)
  }
  catch {
    if (current === request) feedback.value = 'failed'
  }
}
</script>

<template>
  <article class="mcp-page">
    <div class="intro">
      <header class="mcp-hero">
        <h1>
          <span class="brand-name">Webify MCP{{ ' ' }}</span>
          <span v-for="(line, index) in headline" :key="index" class="headline">{{ line }}</span>
        </h1>
        <p>{{ hero.lead }}</p>
        <a href="#supported-tools" class="tools-jump">
          {{ copy.tools.title }}
          <span class="tool-count">{{ supported.length }}</span>
          <UIcon name="i-lucide-arrow-down" aria-hidden="true" />
        </a>
      </header>
      <section id="setup" aria-labelledby="setup-title">
        <ContentPageCard size="reading" class="prompt-card">
          <h2 id="setup-title">{{ copy.setup.title }}</h2>
          <p class="paste-hint">{{ copy.setup.hint }}</p>
          <p lang="en" data-mcp-prompt>{{ mcpPrompt }}</p>
          <UButton
            type="button"
            data-copy-prompt
            size="xl"
            block
            :icon="feedback === 'copied' ? 'i-lucide-check' : 'i-lucide-copy'"
            :disabled="feedback === 'copying'"
            @click="copyPrompt"
          >
            <span aria-live="polite">{{ feedback === 'copied' ? copy.setup.copied : copy.setup.copy }}</span>
          </UButton>
          <p v-if="feedback === 'failed'" role="alert">{{ copy.setup.failed }}</p>
          <div class="requirements">
            <p>{{ copy.setup.compatibility }}</p>
            <p>{{ copy.setup.permission }}</p>
          </div>
        </ContentPageCard>
      </section>
    </div>

    <section id="how-it-works" aria-labelledby="workflow-title">
      <h2 id="workflow-title">{{ copy.workflow.title }}</h2>
      <ol class="steps">
        <li v-for="(step, index) in copy.workflow.steps" :key="step.role">
          <div class="step-icon"><UIcon :name="stepIcons[index]" aria-hidden="true" /></div>
          <span class="role">{{ step.role }}</span>
          <h3>{{ step.title }}</h3>
          <p>{{ step.body }}</p>
        </li>
      </ol>
      <p class="note">{{ copy.workflow.note }}</p>
    </section>

    <section id="why-webify" aria-labelledby="why-title">
      <h2 id="why-title">{{ copy.why.title }}</h2>
      <ul class="features">
        <li v-for="(feature, index) in copy.why.features" :key="feature.title">
          <span class="tool-icon"><UIcon :name="featureIcons[index]" aria-hidden="true" /></span>
          <h3>{{ feature.title }}</h3>
          <p>{{ feature.body }}</p>
        </li>
      </ul>
    </section>

    <section id="supported-tools" tabindex="-1" aria-labelledby="tools-title">
      <h2 id="tools-title">{{ copy.tools.title }} <span class="tool-count" data-mcp-total>{{ supported.length }}</span></h2>
      <p>{{ copy.tools.subtitle }}</p>
      <div v-for="group in groups" :key="group.slug" :data-mcp-category="group.slug" class="category">
        <h3>{{ group.name }} <span class="tool-count" data-mcp-count>{{ group.tools.length }}</span></h3>
        <ul class="directory">
          <li v-for="tool in group.tools" :key="tool.id">
            <NuxtLink class="tool-card" :data-mcp-tool="tool.id" :to="localePath(tool.url)">
              <span class="tool-icon"><UIcon :name="tool.icon" aria-hidden="true" /></span>
              <div>
                <h4>{{ tool.name }}</h4>
                <p>{{ tool.description }}</p>
              </div>
              <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
      </div>
    </section>
  </article>
</template>

<style scoped>
.mcp-page {
  --section-gap: clamp(3.25rem, 6.2vw, 5.25rem);
  --rule: 1px solid var(--color-outline-variant);
  width: min(100%, var(--content-page-wide, 73.75rem));
  margin-inline: auto;
  font-size: 1rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.mcp-page > section { margin-top: var(--section-gap); }
h1, h2, h3, h4 { line-height: 1.2; font-weight: 650; text-wrap: balance; }
h2 { font-size: clamp(1.65rem, 2.6vw, 2.25rem); letter-spacing: -.03em; }
h3 { font-size: 1.15rem; letter-spacing: -.02em; }
p { color: var(--color-secondary); text-wrap: pretty; }
h3 + p { margin-top: .55rem; font-size: .95rem; }
.intro { display: grid; grid-template-columns: 1fr 1.1fr; align-items: center; gap: clamp(2rem, 6vw, 5rem); padding: 1.5rem 2%; }
.intro > * { min-width: 0; }
.brand-name, .headline { display: block; }
.brand-name { margin-bottom: 1.15rem; color: var(--color-primary); font-size: 1.125rem; letter-spacing: -.025em; }
.headline { font-size: clamp(2.35rem, 4.7vw, 4.125rem); font-weight: 700; line-height: 1.09; letter-spacing: -.045em; }
.headline:last-child { color: var(--color-primary); }
.headline:lang(zh) { font-size: clamp(1.85rem, 3.5vw, 3.25rem); line-height: 1.23; }
.headline:lang(ja) { font-size: clamp(1.4rem, 2.55vw, 2.4rem); line-height: 1.35; }
.mcp-hero p { max-width: 30rem; margin-top: 1.4rem; font-size: 1.1rem; }
.tools-jump { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; margin-top: .75rem; font-size: .95rem; font-weight: 600; color: var(--color-primary); }
.tools-jump:hover { text-decoration: underline; text-underline-offset: .2em; }
.tool-count { vertical-align: middle; font-size: .8rem; font-weight: 500; letter-spacing: 0; }
.tools-jump .tool-count, [data-mcp-total] { background: var(--color-primary-fixed); color: var(--color-primary); }
#setup { position: relative; isolation: isolate; }
#setup::before {
  content: '';
  position: absolute;
  inset: -2.5rem -4%;
  z-index: -1;
  background: radial-gradient(var(--color-primary-fixed-dim) 1px, transparent 1.2px) center / 16px 16px;
  mask-image: radial-gradient(ellipse, black 38%, transparent 72%);
}
.prompt-card { padding: clamp(1.25rem, 3vw, 2.5rem); }
.prompt-card h2 { font-size: clamp(1.35rem, 2.2vw, 1.8rem); }
.paste-hint { margin-top: .4rem; font-size: .95rem; }
#workflow-title:lang(ja) { word-break: keep-all; }
[data-mcp-prompt] {
  margin: 1.1rem 0 1rem;
  padding: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--color-primary) 12%, transparent);
  border-radius: 1rem;
  background: var(--color-primary-fixed);
  color: var(--color-on-surface);
  font-size: 1.0625rem;
  line-height: 1.65;
  user-select: all;
  cursor: text;
}
.prompt-card button { min-height: 3rem; font-weight: 600; }
.requirements { margin-top: 1.1rem; font-size: .875rem; line-height: 1.5; }
.requirements p + p { margin-top: .35rem; }
[role='alert'] { color: var(--color-error); font-size: .9rem; margin-top: .7rem; }
#how-it-works { padding-block: var(--section-gap); border-block: var(--rule); text-align: center; }
.steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 2.25rem; }
.steps li { position: relative; padding-inline: 1.25rem; }
.steps li:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 1.5rem;
  left: calc(50% + 2.5rem);
  width: calc(100% - 5rem);
  border-top: 2px dashed var(--color-primary-fixed-dim);
}
.step-icon {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  margin: 0 auto 1rem;
  background: var(--color-primary-fixed);
  color: var(--color-primary);
  border-radius: 1rem;
  font-size: 1.5rem;
}
.role { display: block; margin-bottom: .4rem; font-weight: 600; font-size: .86rem; color: var(--color-primary); }
.steps p { max-width: 20rem; margin-inline: auto; }
.note { margin-top: 2rem; font-weight: 500; }
.features, .directory { display: grid; gap: 1rem; }
.features { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: 1.75rem; }
.features li { padding: 1.5rem; border: var(--rule); border-radius: 1.125rem; background: var(--color-surface-container-lowest); }
.tool-icon { font-size: 1.25rem; }
.features .tool-icon { margin-bottom: 1rem; }
#supported-tools > p { margin-top: .5rem; }
[data-mcp-total] { padding: .25em .7em; font-size: 1rem; }
.category { margin-top: 2rem; }
.category h3 { margin-bottom: .85rem; }
.directory { grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); }
.directory .tool-card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 1rem; height: 100%; padding-right: 1.25rem; }
.directory .tool-card:hover h4 { color: var(--color-primary); }
.directory p { margin-top: .2rem; font-size: .9rem; line-height: 1.5; }
@media (max-width: 1040px) {
  .features { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 850px) {
  .intro { grid-template-columns: 1fr; gap: 1.25rem; max-width: 38rem; margin-inline: auto; padding: 0; }
  .mcp-hero { text-align: center; }
  .mcp-hero p { margin-inline: auto; font-size: 1rem; margin-top: 1rem; }
  .brand-name { margin-bottom: .75rem; }
  .steps li { padding-inline: .6rem; }
}
@media (max-width: 680px) {
  .mcp-page { margin-top: -1.5rem; }
  .steps, .features { grid-template-columns: 1fr; }
  .steps { gap: 1.8rem; margin-top: 1.75rem; }
  .steps li { padding: 0; }
  .steps li:not(:last-child)::after { display: none; }
  .step-icon { margin-bottom: .6rem; }
  .steps p { max-width: 24rem; }
  .features li { padding: 1.15rem; }
  .features .tool-icon { float: left; margin: 0 .8rem .4rem 0; }
  .features h3 { min-height: 36px; display: flex; align-items: center; }
  .directory .tool-card { padding: 1rem; gap: .65rem; }
  [data-mcp-prompt] { padding: 1rem; margin-top: 1rem; font-size: .97rem; }
}
</style>
