import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { compileScript, parse } from 'vue/compiler-sfc'
import { createRenderer, createSSRApp, h, markRaw, nextTick, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'

// Exercise the real SFCs with Vue's renderer and native element doubles. No DOM
// framework/dependency is needed; browser layout is verified separately.
async function component(path) {
  const { descriptor } = parse(await readFile(new URL(path, import.meta.url), 'utf8'))
  const compiled = compileScript(descriptor, { id: path, inlineTemplate: true }).content
  const { outputText } = ts.transpileModule(compiled, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } })
  return (await import(`data:text/javascript;base64,${Buffer.from(outputText.replaceAll('from "vue"', `from ${JSON.stringify(import.meta.resolve('vue'))}`).replaceAll("from 'vue'", `from ${JSON.stringify(import.meta.resolve('vue'))}`)).toString('base64')}`)).default
}
const FilePicker = await component('../app/components/file/FilePicker.vue')
const ImageLoader = await component('../app/components/image/ImageLoader.vue')
const VideoSourcePreview = await component('../app/components/video/VideoSourcePreview.vue')
const TransformToolLayout = await component('../app/components/tools/TransformToolLayout.vue')
const icon = { render: () => h('span') }
const flush = async () => { await nextTick(); await nextTick() }
function mount(Component, initial = {}, setupElement = () => {}, slots = {}) {
  const make = tag => {
    const element = { tag, props: {}, children: [], parent: null, complete: false, naturalWidth: 0, clicks: 0, value: '', getAttribute(key) { return this.props[key] }, click() { this.clicks++ } }
    setupElement(element)
    return markRaw(element)
  }
  const renderer = createRenderer({
    createElement: make,
    createText: text => ({ ...make('#text'), text }),
    createComment: text => ({ ...make('#comment'), text }),
    setText: (node, text) => { node.text = text },
    setElementText: (node, text) => { node.text = text; node.children = [] },
    parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
    patchProp: (node, key, _old, value) => { node.props[key] = value },
    insert(node, parent, anchor) {
      if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
      node.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      if (index < 0) parent.children.push(node)
      else parent.children.splice(index, 0, node)
    },
    remove(node) { node.parent?.children.splice(node.parent.children.indexOf(node), 1); node.parent = null },
  })
  const props = reactive(initial)
  const root = make('root')
  const app = renderer.createApp({ render: () => h(Component, props, slots) })
  app.component('UIcon', icon)
  app.mount(root)
  const all = (node = root) => [node, ...node.children.flatMap(child => all(child))]
  return { props, app, find: tag => all().find(node => node.tag === tag), state: () => root.children[0].props['data-state'], all }
}
const file = (name = 'photo.png', type = 'image/png', size = 4) => new File([new Uint8Array(size)], name, { type })
const event = extra => ({ defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() {}, ...extra })
const drop = (view, files) => view.find('div').props.onDrop(event({ dataTransfer: { types: ['Files'], files } }))
const loaded = image => { image.complete = true; image.naturalWidth = 640; image.props.onLoad({ target: image }) }

test('TransformToolLayout preserves arbitrary slot content and actions through visual state changes', async (t) => {
  let clicks = 0
  const names = ['input', 'input-meta', 'output', 'output-meta', 'controls']
  const view = mount(TransformToolLayout, { inputLabel: 'Source', outputLabel: 'Converted' }, undefined,
    Object.fromEntries(names.map(name => [name, () => h('button', { 'data-slot': name, onClick: () => clicks++ }, name)])))
  t.after(() => view.app.unmount())
  const buttons = view.all().filter(node => node.props['data-slot'])
  assert.deepEqual(buttons.map(node => node.props['data-slot']), names)
  assert.deepEqual(view.all().filter(node => node.tag === 'h2').map(node => node.text), ['Source', 'Converted'])
  const arrow = view.all().find(node => node.props['data-state'])
  assert.equal(arrow.props['aria-hidden'], 'true')
  assert.equal(arrow.props['data-state'], 'idle')
  for (const status of ['ready', 'processing', 'success', 'processing', 'ready']) {
    view.props.status = status
    await flush()
    assert.equal(arrow.props['data-state'], status)
    assert.equal(arrow.props.class.includes('transform-arrow-entering'), status === 'ready')
    assert.deepEqual(view.all().filter(node => node.props['data-slot']), buttons)
  }
  view.props.animateReady = false
  await flush()
  assert.equal(arrow.props.class.includes('transform-arrow-entering'), false)
  for (const button of buttons) button.props.onClick()
  assert.equal(clicks, names.length)
})

test('TransformToolLayout supports empty slots and unique accessible labels across SSR instances', async () => {
  const app = createSSRApp({ render: () => h('main', [
    h(TransformToolLayout, { inputLabel: 'HEIC', outputLabel: 'JPG' }),
    h(TransformToolLayout, { inputLabel: 'Original', outputLabel: 'Cleaned', status: 'success' }),
  ]) })
  app.component('UIcon', icon)
  const html = await renderToString(app)
  const headings = [...html.matchAll(/<h2 id="([^"]+)"/g)].map(match => match[1])
  const labels = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set(headings).size, 4)
  assert.deepEqual(labels, headings)
  assert.ok(!html.includes('data-agent-'))
  assert.ok(!html.includes('transform-controls-area'))
  assert.ok(!html.includes('<button'))
})

test('TransformToolLayout opts into region IDs without inferring business state', async (context) => {
  const view = mount(TransformToolLayout, { inputLabel: 'In', outputLabel: 'Out', agentRegions: true, status: 'success' },
    undefined, { controls: () => h('button') })
  context.after(() => view.app.unmount())
  const ids = () => view.all().map(node => node.props['data-agent-id']).filter(Boolean)
  assert.deepEqual(ids(), ['input-panel', 'output-panel', 'controls'])
  assert.ok(view.all().every(node => !node.props['data-agent-state']))
  view.props.agentRegions = false
  await flush()
  assert.deepEqual(ids(), [])
})

test('FilePicker forwards optional IDs only to the input and the active default or custom trigger', async (context) => {
  const agentIds = { input: 'source-file', trigger: 'choose-file' }
  for (const custom of [false, true]) {
    const selections = []
    const slots = custom ? { trigger: ({ choose, agentId }) => h('button', { 'data-agent-id': agentId, onClick: choose }) } : {}
    const view = mount(FilePicker, { multiple: true, paste: true, accept: 'image/png', onSelect: files => selections.push(files) }, undefined, slots)
    context.after(() => view.app.unmount())
    const input = view.find('input')
    const button = view.find('button')
    assert.equal(input.props['data-agent-id'], undefined)
    assert.equal(button.props['data-agent-id'], undefined)
    button.props.onClick()
    assert.equal(input.clicks, 1)
    drop(view, [file(), file()])
    view.find('div').props.onPaste(event({ clipboardData: { files: [file()] } }))
    assert.deepEqual(selections.map(files => files.length), [2, 1])
    view.props.agentIds = agentIds
    await flush()
    assert.equal(input.props['data-agent-id'], agentIds.input)
    assert.equal(button.props['data-agent-id'], agentIds.trigger)
    assert.equal(view.all().filter(node => node.props['data-agent-id']).length, 2)
    button.props.onClick()
    assert.equal(input.clicks, 2)
    view.props.disabled = true
    await flush()
    button.props.onClick()
    assert.equal(input.clicks, 2)
  }
})

test('FilePicker returns original files, resets input before emit, and permits repeat selection', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const selections = []
  const view = mount(FilePicker, { onSelect: files => { assert.equal(view.find('input').value, ''); selections.push(files) } })
  t.after(() => view.app.unmount())
  const input = view.find('input')
  const original = file()
  for (let i = 0; i < 2; i++) {
    input.files = [original]; input.value = 'fakepath/photo.png'
    input.props.onChange({ target: input })
  }
  await flush()
  assert.equal(selections.length, 2)
  assert.equal(selections[0][0], original)
  assert.equal(view.state(), 'accepted')
  t.mock.timers.tick(300); await flush()
  assert.equal(view.state(), 'idle')
  assert.equal(view.find('button').props.type, 'button')
  view.find('button').props.onClick()
  assert.equal(input.clicks, 1)
})

test('FilePicker validates count, wildcard/exact MIME, extension and byte limits for whole batches', async (t) => {
  const errors = [], selections = []
  const view = mount(FilePicker, { accept: 'image/*, .PDF,application/json', maxFileSize: 4, onInvalid: error => errors.push(error), onSelect: files => selections.push(files) })
  t.after(() => view.app.unmount())
  drop(view, [file(), file()])
  assert.equal(errors.at(-1).code, 'count')
  drop(view, [file('text.txt', 'text/plain')])
  assert.equal(errors.at(-1).code, 'type')
  drop(view, [file('big.png', 'image/png', 5)])
  assert.equal(errors.at(-1).code, 'size')
  await flush(); assert.equal(view.state(), 'invalid')
  drop(view, [file('scan.PDF', '')])
  drop(view, [file('data.json', 'application/json')])
  assert.equal(selections.length, 2)
  view.props.multiple = true; view.props.maxFiles = 2; await flush()
  drop(view, [file(), file('other.jpg', 'image/jpeg')])
  assert.equal(selections.at(-1).length, 2)
  drop(view, [file(), file(), file()])
  assert.equal(errors.at(-1).code, 'count')
  drop(view, [file(), file('text.txt', 'text/plain')])
  assert.equal(selections.length, 3)
})

test('FilePicker nested drag events do not flicker; disabled blocks every entrance', async (t) => {
  const selections = []
  const view = mount(FilePicker, { onSelect: files => selections.push(files) })
  t.after(() => view.app.unmount())
  const handlers = view.find('div').props
  const drag = () => event({ dataTransfer: { types: ['Files'], files: [file()] } })
  handlers.onDragenter(drag()); handlers.onDragenter(drag()); handlers.onDragleave(drag())
  await flush(); assert.equal(view.state(), 'drag-active')
  handlers.onDragleave(drag()); await flush(); assert.equal(view.state(), 'idle')
  view.props.disabled = true; view.props.paste = true; await flush()
  handlers.onDragenter(drag()); handlers.onDrop(drag())
  handlers.onPaste(event({ clipboardData: { files: [file()] } }))
  view.find('button').props.onClick()
  view.find('input').props.onChange({ target: { files: [file()], value: 'file' } })
  await flush()
  assert.equal(selections.length, 0)
  assert.equal(view.find('input').clicks, 0)
  assert.equal(view.state(), 'disabled')
  assert.equal(view.find('button').props.disabled, true)
})

test('FilePicker paste is opt-in and scoped; local trust follows localOnly', async (t) => {
  const selections = []
  const view = mount(FilePicker, { onSelect: files => selections.push(files) })
  t.after(() => view.app.unmount())
  const clipboard = () => event({ clipboardData: { files: [file()] } })
  const ignored = clipboard(); view.find('div').props.onPaste(ignored)
  assert.equal(ignored.defaultPrevented, false)
  view.props.paste = true; await flush()
  const pasted = clipboard(); view.find('div').props.onPaste(pasted)
  assert.equal(pasted.defaultPrevented, true)
  assert.equal(selections.length, 1)
  assert.ok(view.all().some(node => node.props.class === 'file-picker-trust'))
  view.props.localOnly = false; await flush()
  assert.ok(!view.all().some(node => node.props.class === 'file-picker-trust'))
})

test('FilePicker can replace idle secondary, format, and trust copy without changing drag copy', async (t) => {
  const view = mount(FilePicker, {
    primaryText: 'Drop your image here',
    secondaryText: 'or click to browse files',
    detailText: 'JPG, PNG, WebP',
    trustText: 'Your images stay on your device.',
  })
  t.after(() => view.app.unmount())
  const text = () => view.all().map(node => node.text || '').join(' ')
  assert.match(text(), /Drop your image here/)
  assert.match(text(), /or click to browse files/)
  assert.match(text(), /JPG, PNG, WebP/)
  assert.match(text(), /Your images stay on your device\./)
  view.find('div').props.onDragenter(event({ dataTransfer: { types: ['Files'] } }))
  await flush()
  assert.equal(view.state(), 'drag-active')
  assert.match(text(), /Drop to open/)
  assert.ok(view.all().some(node => node.props.class === 'file-picker-detail'))
})

test('ImageLoader waits for decode and skips ambient on fast images; effects are removed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(ImageLoader, { src: '/fast.png', alt: 'Preview' })
  t.after(() => view.app.unmount())
  let resolve
  const image = view.find('img')
  image.decode = () => new Promise(done => { resolve = done })
  loaded(image); await flush()
  assert.equal(view.state(), 'loading')
  resolve(); await flush()
  assert.equal(view.state(), 'ready')
  assert.ok(!view.all().some(node => node.props.class === 'image-loader-ambient'))
  assert.equal(image.props.alt, 'Preview')
  t.mock.timers.tick(450); await flush()
  assert.ok(!view.find('div').props.class.includes('image-loader-revealing'))
})

test('ImageLoader delays ambient/text, crossfades, and removes all ambient nodes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(ImageLoader, { src: '/slow.png', fit: 'cover', aspectRatio: '16 / 9', loading: 'lazy' })
  t.after(() => view.app.unmount())
  t.mock.timers.tick(139); await flush()
  assert.ok(!view.all().some(node => node.props.class === 'image-loader-ambient'))
  t.mock.timers.tick(1); await flush()
  assert.ok(view.all().some(node => node.props.class === 'image-loader-ambient'))
  t.mock.timers.tick(660); await flush()
  assert.ok(view.all().some(node => node.text === 'Preparing image…'))
  const image = view.find('img')
  assert.equal(image.props.style.objectFit, 'cover')
  assert.equal(image.props.loading, 'lazy')
  assert.equal(view.find('div').props.style.aspectRatio, '16 / 9')
  loaded(image); await flush()
  assert.equal(view.state(), 'ready')
  assert.ok(view.all().some(node => node.props.class === 'image-loader-ambient'))
  t.mock.timers.tick(450); await flush()
  assert.ok(!view.all().some(node => node.props.class === 'image-loader-ambient'))
  assert.ok(!view.all().some(node => node.text === 'Preparing image…'))
})

test('ImageLoader handles cached images, decode rejection fallback and empty src', async (t) => {
  const view = mount(ImageLoader, { src: '/cached.png' }, element => {
    if (element.tag === 'img') { element.complete = true; element.naturalWidth = 10; element.decode = async () => { throw new Error('format') } }
  })
  t.after(() => view.app.unmount())
  await flush(); assert.equal(view.state(), 'ready')
  assert.equal(view.find('img').props.style.objectFit, 'contain')
  view.props.src = ''; await flush(); assert.equal(view.state(), 'idle')
  assert.equal(view.find('img'), undefined)
})

test('ImageLoader ignores old load/error/decode results on src replacement and unmount', async () => {
  let resolve
  const view = mount(ImageLoader, { src: '/a.png' })
  const old = view.find('img')
  old.decode = () => new Promise(done => { resolve = done })
  loaded(old)
  view.props.src = '/b.png'; await flush()
  const current = view.find('img')
  assert.notEqual(current, old)
  old.props.onError({ target: old }); resolve(); await flush()
  assert.equal(view.state(), 'loading')
  loaded(current); await flush(); assert.equal(view.state(), 'ready')
  view.props.src = '/c.png'; await flush()
  view.find('img').decode = () => new Promise(done => { resolve = done })
  loaded(view.find('img')); view.app.unmount(); resolve(); await flush()
})

test('ImageLoader failure clears ambient/text and can recover with another src', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const view = mount(ImageLoader, { src: '/broken.png' })
  t.after(() => view.app.unmount())
  t.mock.timers.tick(800); await flush()
  view.find('img').props.onError({ target: view.find('img') }); await flush()
  assert.equal(view.state(), 'error')
  assert.ok(!view.all().some(node => node.props.class === 'image-loader-ambient'))
  view.props.src = '/good.png'; await flush(); loaded(view.find('img')); await flush()
  assert.equal(view.state(), 'ready')
})

test('both components render on the server without browser globals', async () => {
  for (const [Component, props] of [[FilePicker, {}], [ImageLoader, { src: '/image.png' }]]) {
    const app = createSSRApp({ render: () => h(Component, props) })
    app.component('UIcon', icon)
    const html = await renderToString(app)
    assert.ok(html.includes('data-state='))
  }
})

test('video preview keeps one source per file and releases media before revoking it', async (t) => {
  const events = []
  let serial = 0
  t.mock.method(URL, 'createObjectURL', selected => {
    events.push(['create', selected])
    return `blob:preview-${++serial}`
  })
  t.mock.method(URL, 'revokeObjectURL', url => events.push(['revoke', url]))
  const original = file('clip.mp4', 'video/mp4')
  const view = mount(VideoSourcePreview, { file: original }, element => {
    if (element.tag !== 'video') return
    element.pause = () => events.push(['pause'])
    element.removeAttribute = key => { events.push(['remove', key]); delete element.props[key] }
    element.load = () => events.push(['load'])
  })
  await flush()
  assert.equal(view.find('video').props.src, 'blob:preview-1')
  assert.equal(events.filter(([action]) => action === 'create').length, 1)
  // A parent rerender must not create a new source or reset playback.
  events.length = 0
  view.props['data-check'] = 'rerender'
  await flush()
  assert.deepEqual(events, [])
  assert.equal(view.find('video').props.src, 'blob:preview-1')

  const replacement = file('replacement.mp4', 'video/mp4')
  view.props.file = replacement
  await flush()
  assert.deepEqual(events, [['pause'], ['remove', 'src'], ['load'], ['revoke', 'blob:preview-1'], ['create', replacement]])
  assert.equal(view.find('video').props.src, 'blob:preview-2')
  events.length = 0
  view.app.unmount()
  assert.deepEqual(events, [['pause'], ['remove', 'src'], ['load'], ['revoke', 'blob:preview-2']])
})

test('video preview creates no browser resource during server rendering', async (t) => {
  t.mock.method(URL, 'createObjectURL', () => { throw new Error('SSR must not create a URL') })
  const app = createSSRApp(VideoSourcePreview, { file: file('clip.mp4', 'video/mp4') })
  const html = await renderToString(app)
  assert.ok(html.includes('preload="metadata"'))
  assert.ok(!html.includes('src='))
})


test('image transform pages accept extension-only files before validating their contents', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const path of ['image-tools/convert-image.vue', 'image-tools/resize-image.vue', 'image-tools/png-optimizer.vue', 'privacy-tools/remove-metadata.vue']) {
    const source = await readFile(new URL(`../app/pages/${path}`, import.meta.url), 'utf8')
    const accept = source.match(/accept="([^"]+)"/)[1]
    const selections = [], errors = []
    const view = mount(FilePicker, { accept, onSelect: files => selections.push(files), onInvalid: error => errors.push(error) })
    try {
      drop(view, [file('photo.png', '')])
      assert.equal(selections.length, 1, path)
      drop(view, [file('note.txt', '')])
      assert.equal(errors.at(-1).code, 'type', path)
    }
    finally { view.app.unmount() }
  }
})
