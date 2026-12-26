import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { babelParse, parse } from 'vue/compiler-sfc'
import { getExecutionRecipe } from '../../app/agent/recipe.ts'
import { agentRegistry, registration } from '../../app/agent/registry.ts'
import { defaultLocale } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'

async function component(path) {
  const { descriptor, errors } = parse(await readFile(new URL('../../app/' + path, import.meta.url), 'utf8'))
  assert.deepEqual(errors, [])
  return descriptor
}

function elements(node) {
  return [node, ...node.children.filter(child => child.tag).flatMap(elements)]
}

function attr(node, name) {
  return node.props?.find(p => p.name === name || (p.name === 'bind' && p.arg?.isStatic && p.arg.content === name))
}

function workspace(page, toolId) {
  const roots = elements(page.template.ast).filter(node => attr(node, 'data-agent-tool'))
  assert.equal(roots.length, 1, 'expected one workspace')
  const binding = attr(roots[0], 'data-agent-tool')
  let id = binding.value?.content
  if (binding.exp) {
    // Compress Image binds a literal const from <script setup>.
    const { program } = babelParse(page.scriptSetup.content, { sourceType: 'module', plugins: ['typescript'] })
    id = program.body.filter(s => s.kind === 'const').flatMap(s => s.declarations)
      .find(d => d.id.name === binding.exp.content)?.init?.value
  }
  assert.equal(id, toolId)
  return roots[0]
}

// Count declarations without evaluating expressions. Browser tests still need
// to check visibility and actual per-file serials in each execution state.
function controls(root, selection) {
  const ids = new Map()
  function add(id, node) {
    assert.ok(id, 'unrecognized data-agent-id')
    assert.ok(!ids.has(id), 'duplicate control ' + id)
    ids.set(id, node)
  }
  function visit(node, row) {
    const alias = attr(node, 'for')?.forParseResult?.value?.content ?? row
    if (node.tag === 'FilePicker') {
      const properties = attr(node, 'agent-ids')?.exp?.ast?.properties
      assert.ok(properties?.length === 2 && properties.every(p => !p.computed), 'expected literal FilePicker mapping')
      const mapping = Object.fromEntries(properties.map(p => [p.key.name ?? p.key.value, p.value.value]))
      assert.equal(mapping.input, selection.target)
      assert.equal(mapping.trigger, 'choose-file')
      add(mapping.input, node)
      add(mapping.trigger, node)
    }
    const binding = attr(node, 'data-agent-id')
    if (binding) {
      const expr = binding.exp?.ast
      if (expr?.type === 'TemplateLiteral') {
        const [serial] = expr.expressions
        assert.ok(alias && expr.expressions.length === 1 && expr.quasis[1].value.cooked === ''
          && serial.object?.name === alias && !serial.computed && serial.property?.name === 'id', 'expected stable row serial')
        add(expr.quasis[0].value.cooked + '{id}', node)
      } else {
        assert.ok(!alias, 'static id inside v-for')
        if (expr?.type === 'ConditionalExpression') assert.equal(expr.alternate.name, 'undefined')
        add(binding.value?.content ?? expr?.consequent?.value ?? expr?.value, node)
      }
    }
    for (const child of node.children) if (child.tag) visit(child, alias)
  }
  visit(root)
  return ids
}

function checkControls(root, recipe) {
  const ids = controls(root, recipe.steps.find(step => step.action === 'select_files'))
  function control(id) {
    assert.ok(ids.has(id), 'missing control ' + id)
    return ids.get(id)
  }
  for (const step of recipe.steps) {
    if (step.target) control(step.target)
    if (step.cancelTarget) control(step.cancelTarget)
    step.targets?.forEach(control)
    if (step.action === 'select_files') {
      const picker = control(step.target)
      assert.equal(picker.tag, 'FilePicker')
      const multiple = attr(picker, 'multiple')
      assert.equal(Boolean(multiple && multiple.exp?.content !== 'false'), recipe.inputs[step.input].type === 'authorizedLocalFileList')
    }
    if (step.commit === 'clickOption') {
      for (const option of recipe.parameters[step.parameter].options) {
        const radio = control(option.readBack)
        assert.ok(elements(control(option.target)).includes(radio))
        assert.equal(attr(radio, 'value')?.value.content, option.value)
      }
    }
    if (step.action === 'confirm_order') {
      const list = elements(control(step.target))
      for (const prefix of [step.rowPrefix, step.localNamePrefix, step.moveUpPrefix, step.moveDownPrefix, 'remove-']) {
        assert.ok(list.includes(control(prefix + '{id}')), 'expected list control ' + prefix)
      }
    }
    if (step.action === 'read_result') {
      assert.equal(elements(control(step.target)).filter(node => attr(node, step.attribute)).length, 1, step.attribute)
    }
  }
  // Schema 1 has implicit controls for quality readback, lossless mode and cancellation.
  if (recipe.schemaVersion === '1') ['quality-slider', 'lossless', 'cancel'].forEach(control)
}

test('FilePicker forwards the two agent IDs to unique native controls', async () => {
  const picker = await component('components/file/FilePicker.vue')
  const bindings = elements(picker.template.ast).filter(node => attr(node, 'data-agent-id'))
  assert.equal(bindings.length, 2)
  for (const [key, tag] of [['input', 'input'], ['trigger', 'button']]) {
    const node = bindings.find(node => node.tag === tag)
    const expr = attr(node, 'data-agent-id').exp.ast
    assert.equal(expr.computed, false)
    assert.equal(expr.object.name, 'agentIds')
    assert.equal(expr.property.name, key)
    if (tag === 'input') {
      assert.equal(attr(node, 'type').value.content, 'file')
      assert.equal(attr(node, 'multiple').exp.content, 'multiple')
    }
  }
})

for (const { toolId } of agentRegistry) {
  if (!registration(toolId)) continue
  test(toolId + ' declares each recipe control once in its workspace', async () => {
    const lookup = getExecutionRecipe(toolId, defaultLocale)
    assert.ok(lookup.ok, lookup.error)
    const tool = tools.find(item => item.id === toolId)
    const page = await component('pages' + tool.url + '.vue')
    checkControls(workspace(page, toolId), lookup.recipe)
  })
}

test('reject renamed, duplicate and positional controls', () => {
  const check = html => checkControls(parse('<template>' + html + '</template>').descriptor.template.ast,
    { steps: [{ action: 'download', target: 'download' }] })
  assert.throws(() => check('<button data-agent-id="save"/>'), /missing control download/)
  assert.throws(() => check(`<button data-agent-id="download"/><a :data-agent-id="ok ? 'download' : undefined"/>`), /duplicate control download/)
  assert.throws(() => check('<li v-for="(file, i) in files" :data-agent-id="`file-${i}`"/>'), /stable row serial/)
})
