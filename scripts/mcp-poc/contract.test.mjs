import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { babelParse, parse } from 'vue/compiler-sfc'
import { getExecutionRecipe } from '../../app/agent/recipe.ts'
import { agentRegistry, registration } from '../../app/agent/registry.ts'
import { defaultLocale } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { cropFormats, cropRatios } from '../../app/processing/image-crop/constraints.ts'
import { exportFormats } from '../../app/processing/palette/constraints.ts'
import { printModes, printOrientations } from '../../app/processing/smart-print/constraints.ts'
import { normalSliders } from '../../app/processing/sprite-normal-map/settings.ts'
import { svgPrecisionOptions } from '../../app/processing/svg/measure.ts'
import { CONTACT_SHEET_FRAME_COUNTS, CONTACT_SHEET_COLUMN_COUNTS } from '../../app/processing/video-contact-sheet/layout.ts'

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

function workspace(page, toolId, sharedTool = false) {
  const roots = elements(page.template.ast).filter(node => attr(node, 'data-agent-tool'))
  assert.equal(roots.length, 1, 'expected one workspace')
  const binding = attr(roots[0], 'data-agent-tool')
  let id = binding.value?.content
  if (sharedTool) {
    assert.equal(binding.exp.content, 'toolId')
    return roots[0]
  }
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
  const optionValues = new Map()
  function add(id, node) {
    assert.ok(id, 'unrecognized data-agent-id')
    assert.ok(!ids.has(id), 'duplicate control ' + id)
    ids.set(id, node)
  }
  function visit(node, row) {
    const loop = attr(node, 'for')?.forParseResult ?? row
    const alias = loop?.value?.content
    const source = loop?.source?.content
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
    if (binding?.exp?.content === 'agentId') {
      assert.equal(node.tag, 'button')
      assert.equal(attr(node, 'on').exp.content, 'choose')
      assert.ok(elements(ids.get('choose-file')).includes(node))
    } else if (binding) {
      const expr = binding.exp?.ast
      if (selection.calculator && (source === 'hardwareFields[hardwareType]' || source === 'architectureFields')) {
        assert.equal(alias, 'field')
        assert.equal(node.tag, 'UInput')
        const hardware = source === 'hardwareFields[hardwareType]'
        assert.equal(binding.exp.content, hardware ? 'field' : 'field.key')
        assert.equal(attr(node, 'model').exp.content, hardware ? 'hardwareInputs[field]' : 'customArchitecture[field.key]')
        for (const field of hardware ? ['vram', 'systemRam', 'unifiedTotal', 'unifiedReserved', 'ram']
          : ['layers', 'kvHeads', 'keyHeadDimension', 'valueHeadDimension']) add(field, node)
      } else if (source === 'normalSliders') {
        assert.equal(alias, '{ key, min, max }')
        assert.equal(binding.exp?.content, 'key')
        assert.equal(attr(node, 'model')?.exp?.content, 'settings[key]')
        assert.equal(attr(node, 'type').value.content, 'range')
        for (const { key } of normalSliders) add(key, node)
      } else if (expr?.type === 'TemplateLiteral') {
        const [serial] = expr.expressions
        const prefix = expr.quasis[0].value.cooked
        assert.ok(alias && expr.expressions.length === 1 && expr.quasis[1].value.cooked === '', 'expected stable row serial')
        if (source === 'CONTACT_SHEET_FRAME_COUNTS' || source === 'CONTACT_SHEET_COLUMN_COUNTS') {
          assert.ok(selection.sheet)
          const frames = source === 'CONTACT_SHEET_FRAME_COUNTS'
          assert.equal(serial.name, alias)
          assert.equal(prefix, (node.tag === 'input' ? 'option-' : '') + (frames ? 'frames-' : 'columns-'))
          if (node.tag === 'input') {
            assert.equal(attr(node, 'value').exp.content, alias)
            assert.equal(attr(node, 'model').exp.content, frames ? 'frameCount' : 'columns')
          }
          for (const value of frames ? CONTACT_SHEET_FRAME_COUNTS : CONTACT_SHEET_COLUMN_COUNTS) {
            add(prefix + value, node)
            optionValues.set(prefix + value, value)
          }
        } else if (['outputs', 'frames'].includes(source) && prefix === 'download-') {
          assert.equal(source === 'outputs' ? selection.split : selection.frames, true)
          assert.equal(serial.operator, '+')
          assert.equal(serial.left.name, loop.key.content)
          assert.equal(serial.right.value, 1)
          assert.equal(attr(node, 'data-agent-position').exp.content, loop.key.content + ' + 1')
          add('download-{position}', node)
        } else if (source === 'modes' || source === 'printOrientations') {
          assert.equal(serial.name, alias)
          const mode = source === 'modes'
          assert.equal(prefix, node.tag === 'input' ? 'option-' : mode ? 'mode-' : 'orientation-')
          if (node.tag === 'input') {
            assert.equal(attr(node, 'value').exp.content, alias)
            assert.equal(attr(node, 'model').exp.content, mode ? 'mode' : 'orientation')
          }
          for (const value of mode ? printModes : printOrientations) {
            add(prefix + value, node)
            optionValues.set(prefix + value, value)
          }
        } else if (source === 'svgPrecisionOptions') {
          assert.equal(serial.name, alias)
          assert.equal(prefix, node.tag === 'input' ? 'option-' : 'precision-')
          if (node.tag === 'input') assert.equal(attr(node, 'value')?.exp?.content, alias)
          for (const precision of svgPrecisionOptions) add(prefix + precision, node)
        } else if (source === 'exportFormats' && prefix === 'download-') {
          assert.equal(serial.name, alias)
          for (const kind of exportFormats) add(prefix + kind, node)
        } else {
          assert.ok(serial.object?.name === alias && !serial.computed && serial.property?.name === (selection.printList ? 'serial' : 'id'), 'expected stable row serial')
          const options = source === 'ratios' ? cropRatios : source === 'formats' ? cropFormats : undefined
          if (options) {
            const group = source === 'ratios' ? 'ratio' : 'format'
            assert.equal(prefix, group + (node.tag === 'input' ? '-option-' : '-'))
            if (node.tag === 'input') assert.equal(attr(node, 'value')?.exp?.content, alias + '.id')
            for (const option of options) {
              add(prefix + option.id, node)
              if (node.tag === 'input') optionValues.set(prefix + option.id, option.id)
            }
          } else add(prefix + '{id}', node)
        }
      } else {
        assert.ok(!alias, 'static id inside v-for')
        if (expr?.type === 'ConditionalExpression') assert.equal(expr.alternate.name, 'undefined')
        add(binding.value?.content ?? expr?.consequent?.value ?? expr?.value, node)
      }
    }
    for (const child of node.children) if (child.tag) visit(child, loop)
  }
  visit(root)
  return { ids, optionValues }
}

function checkControls(root, recipe) {
  const selection = recipe.steps.find(step => step.action === 'select_files')
  const calculator = recipe.toolId === 'local-llm-hardware-calculator'
  const { ids, optionValues } = controls(root, {
    ...selection, calculator, split: recipe.toolId === 'split-pdf', printList: Boolean(recipe.parameters?.rotations),
    sheet: recipe.toolId === 'video-contact-sheet', frames: recipe.toolId === 'video-frame-extractor',
  })
  function control(id) {
    assert.ok(ids.has(id), 'missing control ' + id)
    return ids.get(id)
  }
  for (const step of recipe.steps) {
    if (step.target) control(step.target)
    if (step.targetPrefix) control(step.targetPrefix + '{id}')
    if (step.cancelTarget) control(step.cancelTarget)
    if (step.previousTarget) control(step.previousTarget)
    if (step.nextTarget) control(step.nextTarget)
    step.targets?.forEach(control)
    if (step.action === 'select_files') {
      const picker = control(step.target)
      assert.equal(picker.tag, 'FilePicker')
      const multiple = attr(picker, 'multiple')
      assert.equal(Boolean(multiple && multiple.exp?.content !== 'false'), recipe.inputs[step.input].type === 'authorizedLocalFileList')
    }
    if (calculator && ['option', 'tab'].includes(step.commit)) {
      const node = control(step.target)
      assert.equal(attr(node, 'model').exp.content, step.parameter)
      assert.equal(attr(node, 'data-agent-value').exp.content, step.parameter)
      const slot = step.commit === 'tab' ? 'default' : 'item-label'
      const options = node.children.filter(n => attr(n, 'slot')?.arg?.content === slot)
      assert.equal(options.length, 1)
      assert.equal(elements(options[0]).filter(n => attr(n, 'data-agent-option')).length, 1)
    }
    if (step.commit === 'clickOption') {
      for (const option of recipe.parameters[step.parameter].options) {
        const radio = control(option.readBack)
        assert.ok(elements(control(option.target)).includes(radio))
        if (recipe.toolId === 'svg-optimizer') assert.equal(option.readBack, 'option-' + option.value)
        else assert.equal(optionValues.get(option.readBack) ?? attr(radio, 'value')?.value?.content, option.value)
      }
    }
    if (step.action === 'confirm_order') {
      const list = elements(control(step.target))
      for (const prefix of [step.rowPrefix, step.localNamePrefix, step.moveUpPrefix, step.moveDownPrefix, 'remove-']) {
        assert.ok(list.includes(control(prefix + '{id}')), 'expected list control ' + prefix)
      }
    }
    if (step.action === 'read_result') {
      if (calculator) {
        const tables = elements(control(step.target)).filter(n => n.tag === 'LocalLlmHardwareResultsTable' && attr(n, 'catalog'))
        assert.equal(tables.length, 1)
        assert.equal(attr(tables[0], 'rows').exp.content, 'results')
        continue
      }
      const readers = elements(control(step.target)).filter(node => attr(node, step.attribute))
      if (['word-counter', 'file-text-count'].includes(recipe.toolId)) {
        const keys = readers.map(n => attr(n, step.attribute))
        const fixed = ['totalWords', 'numericTokens', 'characters', 'readingSeconds']
        if (recipe.toolId === 'file-text-count') fixed.push('pageCount')
        assert.deepEqual(keys.map(k => k.value?.content ?? k.exp.content), [...fixed, 'metric.key'])
        assert.ok(readers.every(n => attr(n, step.valueAttribute)?.exp))
      } else assert.equal(readers.length, 1, step.attribute)
      if (recipe.toolId === 'markdown-to-html') {
        assert.equal(readers[0].tag, 'code')
        assert.equal(attr(readers[0], step.attribute).value.content, 'html')
      }
      if (step.attribute === 'data-agent-member') assert.equal(attr(readers[0], step.attribute).exp.content, 'member.id')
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
    const shared = ['smart-print', 'save-your-paper', 'chinese-homework-printer'].includes(toolId)
    if (shared) {
      const adapter = elements(page.template.ast).filter(n => n.tag === 'SmartPrintPage')
      assert.equal(adapter.length, 1)
      assert.equal(attr(adapter[0], 'tool-id').value.content, toolId)
    }
    const volume = ['increase-video-volume', 'decrease-video-volume'].includes(toolId)
    if (volume) {
      const adapter = elements(page.template.ast).filter(n => n.tag === 'ToolsVideoLoudnessTool')
      assert.equal(adapter.length, 1)
      assert.equal(attr(adapter[0], 'mode').value.content, lookup.recipe.parameters.direction.fixed)
    }
    const sharedPage = shared ? 'components/smart-print/SmartPrintPage.vue' : volume ? 'components/tools/VideoLoudnessTool.vue' : null
    let root = workspace(sharedPage ? await component(sharedPage) : page, toolId, Boolean(sharedPage))
    if (shared) {
      // compiler-sfc caches the parsed AST across all three entry routes.
      root = structuredClone(root)
      const list = elements(root).find(n => n.tag === 'PrintImageList')
      const child = await component('components/smart-print/PrintImageList.vue')
      list.children.push(...child.template.ast.children)
    }
    checkControls(root, lookup.recipe)
    if (toolId === 'local-llm-hardware-calculator') {
      const table = await component('components/local-llm-hardware/ResultsTable.vue')
      const member = elements(table.template.ast).filter(n => attr(n, 'data-agent-member'))
      assert.equal(member.length, 1)
      assert.equal(attr(member[0], 'data-agent-member').exp.content, 'catalog ? row.id : undefined')
    }
    if (lookup.recipe.schemaVersion === '6' || toolId === 'remove-metadata') {
      // The preview dialog is rendered through a portal outside the workspace.
      const { ids } = controls(page.template.ast, lookup.recipe.steps[3])
      for (const id of ['preview-source', 'replace', 'preview', 'preview-download']) assert.ok(ids.has(id), id)
      for (const id of ['result', 'download', 'preview-download']) {
        assert.ok(ids.get(id).props.some(p => p.name === 'bind' && !p.arg && p.exp?.content === 'resultBinding'), id)
      }
      for (const id of ['quality', 'quality-slider', 'output-format']) assert.ok(!ids.has(id), id)
    }
  })
}

test('reject renamed, duplicate and positional controls', () => {
  const check = html => checkControls(parse('<template>' + html + '</template>').descriptor.template.ast,
    { steps: [{ action: 'download', target: 'download' }] })
  assert.throws(() => check('<button data-agent-id="save"/>'), /missing control download/)
  assert.throws(() => check(`<button data-agent-id="download"/><a :data-agent-id="ok ? 'download' : undefined"/>`), /duplicate control download/)
  assert.throws(() => check('<li v-for="(file, i) in files" :data-agent-id="`file-${i}`"/>'), /stable row serial/)
})
