import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createRenderer, createSSRApp, h, markRaw, nextTick, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'

const { descriptor } = parse(await readFile(new URL('../app/components/image/ImagePreviewer.vue', import.meta.url), 'utf8'))
const compiled = compileScript(descriptor, { id: 'image-preview-test', inlineTemplate: true }).content
const { outputText } = ts.transpileModule(compiled, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } })
const source = outputText.replaceAll('from "vue"', `from ${JSON.stringify(import.meta.resolve('vue'))}`).replaceAll("from 'vue'", `from ${JSON.stringify(import.meta.resolve('vue'))}`)
const ImagePreviewer = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default

// Test the real previewer's state and events. UModal's native focus trap, scroll
// lock and Presence animations are exercised separately in the browser.
const Modal = {
  props: ['open', 'content'],
  setup: (props, { slots }) => () => props.open ? h('section', { role: 'dialog' }, slots.content?.()) : null,
}
const Loader = { props: ['src', 'alt'], render() { return h('img', { src: this.src, alt: this.alt }) } }
const flush = async () => { await nextTick(); await nextTick() }
const images = Array.from({ length: 3 }, (_, index) => ({ id: index, src: `blob:owned-by-parent-${index}`, alt: `Image ${index}`, label: `Label ${index}`, meta: `${index + 1} / 3` }))

function mount(t, initial = {}, actions) {
  const listeners = new Set()
  class Element {
    isConnected = true
    focus() { document.activeElement = this }
    closest() { return null }
  }
  const trigger = new Element()
  const originalElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement')
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: Element })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: trigger,
    addEventListener(type, listener, capture) { assert.equal(type, 'keydown'); assert.equal(capture, true); listeners.add(listener) },
    removeEventListener(type, listener, capture) { assert.equal(type, 'keydown'); assert.equal(capture, true); listeners.delete(listener) },
  } })
  const make = tag => markRaw(Object.assign(new Element(), { tag, props: {}, children: [], parent: null }))
  const renderer = createRenderer({
    createElement: make,
    createText: text => Object.assign(make('#text'), { text }),
    createComment: text => Object.assign(make('#comment'), { text }),
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.text = text; node.children = [] },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
    patchProp: (node, key, _old, value) => { node.props[key] = value },
    insert(node, parent, anchor) {
      if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
      node.parent = parent
      const at = anchor ? parent.children.indexOf(anchor) : -1
      if (at < 0) parent.children.push(node)
      else parent.children.splice(at, 0, node)
    },
    remove(node) { node.parent?.children.splice(node.parent.children.indexOf(node), 1); node.parent = null },
  })
  const changes = [], closes = []
  const props = reactive({
    items: images, open: false, index: 0,
    'onUpdate:open': value => { props.open = value },
    'onUpdate:index': value => { props.index = value },
    onChange: (item, index) => changes.push({ item, index }),
    onClose: () => closes.push(true), ...initial,
  })
  const root = make('root')
  const app = renderer.createApp({ render: () => h(ImagePreviewer, props, actions ? { actions } : undefined) })
  app.component('UModal', Modal)
  app.component('ImageLoader', Loader)
  app.component('UIcon', { render: () => h('span') })
  app.mount(root)
  t.after(() => {
    if (app._instance) app.unmount()
    if (originalElement) Object.defineProperty(globalThis, 'HTMLElement', originalElement)
    else delete globalThis.HTMLElement
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else delete globalThis.document
  })
  const all = (node = root) => [node, ...node.children.flatMap(child => all(child))]
  const button = label => all().find(node => node.props['aria-label'] === label)
  return {
    app, props, changes, closes, listeners, all, button, trigger,
    key(key, extra = {}) {
      const event = { key, target: null, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() {}, ...extra }
      for (const listener of listeners) listener(event)
      return event
    },
  }
}

test('ImagePreviewer opens the requested image, emits changes and respects navigation boundaries', async (t) => {
  const view = mount(t, { open: true, index: 1 })
  await flush()
  assert.equal(view.all().find(node => node.tag === 'img').props.src, images[1].src)
  assert.equal(view.changes.at(-1).index, 1)
  assert.equal(view.key('ArrowRight').defaultPrevented, true)
  await flush()
  assert.equal(view.props.index, 2)
  assert.equal(view.button('Next image').props.disabled, true)
  view.key('ArrowRight'); await flush()
  assert.equal(view.props.index, 2)
  view.button('Previous image').props.onClick({ stopPropagation() {} }); await flush()
  assert.equal(view.props.index, 1)
  view.key('ArrowLeft'); await flush()
  assert.equal(view.props.index, 0)
  assert.equal(view.button('Previous image').props.disabled, true)
  view.key('ArrowLeft'); await flush()
  assert.equal(view.props.index, 0)
  view.button('Next image').props.onClick({ stopPropagation() {} }); await flush()
  assert.equal(view.props.index, 1)
})

test('loop is opt-in and a single image hides navigation', async (t) => {
  const view = mount(t, { open: true, loop: true, index: 2 })
  view.key('ArrowRight'); await flush()
  assert.equal(view.props.index, 0)
  view.key('ArrowLeft'); await flush()
  assert.equal(view.props.index, 2)
  view.props.items = [images[0]]; await flush()
  assert.equal(view.props.index, 0)
  assert.equal(view.button('Previous image'), undefined)
  assert.equal(view.button('Next image'), undefined)
  view.key('ArrowRight'); await flush()
  assert.equal(view.props.index, 0)
})

test('normalizes invalid/stale indices and closes on empty items before displaying a released source', async (t) => {
  const view = mount(t, { open: true, index: 99 })
  await flush(); assert.equal(view.props.index, 2)
  view.props.index = -2; await flush(); assert.equal(view.props.index, 0)
  view.props.index = Number.NaN; await flush(); assert.equal(view.props.index, 0)
  view.props.index = 1.8; await flush(); assert.equal(view.props.index, 1)
  view.props.items = []; await flush()
  assert.equal(view.props.open, false)
  assert.equal(view.props.index, 0)
  assert.equal(view.all().find(node => node.tag === 'img'), undefined)
  assert.equal(view.closes.length, 1)
  assert.equal(view.listeners.size, 0)
})

test('keyboard listeners exist only while open and are removed on unmount', async (t) => {
  const view = mount(t)
  assert.equal(view.listeners.size, 0)
  view.props.open = true; await flush()
  assert.equal(view.listeners.size, 1)
  view.key('ArrowRight', { ctrlKey: true }); await flush(); assert.equal(view.props.index, 0)
  view.key('ArrowRight', { isComposing: true }); await flush(); assert.equal(view.props.index, 0)
  const input = new HTMLElement(); input.closest = () => input
  view.key('ArrowRight', { target: input }); await flush(); assert.equal(view.props.index, 0)
  view.button('Close preview').props.onClick({ stopPropagation() {} })
  await flush()
  assert.equal(view.listeners.size, 0)
  assert.equal(view.props.open, false)
  view.props.open = true; await flush(); assert.equal(view.listeners.size, 1)
  view.app.unmount(); assert.equal(view.listeners.size, 0)
})

test('backdrop closing is optional and actions receive the active generic item/index', async (t) => {
  let actionProps
  const view = mount(t, { open: true, index: 2, closeOnBackdrop: false }, props => { actionProps = props; return h('a', { href: props.item.src }) })
  await flush()
  assert.equal(actionProps.item.src, images[2].src)
  assert.equal(actionProps.index, 2)
  const stage = () => view.all().find(node => node.props.class === 'image-previewer-stage')
  stage().props.onClick({ target: stage(), currentTarget: stage() }); await flush()
  assert.equal(view.props.open, true)
  view.props.closeOnBackdrop = true; await flush()
  stage().props.onClick({ target: stage(), currentTarget: stage() }); await flush()
  assert.equal(view.props.open, false)
  assert.equal(view.closes.length, 1)
})

test('closed ImagePreviewer renders during SSR without document/window or browser resources', async () => {
  const app = createSSRApp(ImagePreviewer, { items: images })
  app.component('UModal', Modal)
  app.component('ImageLoader', Loader)
  app.component('UIcon', { render: () => h('span') })
  assert.equal(await renderToString(app), '<!---->')
})
