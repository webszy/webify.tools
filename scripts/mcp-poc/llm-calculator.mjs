import assert from 'node:assert/strict'
import { calculatorRequest, verifyCalculator } from './llm-verify.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

const id = 'local-llm-hardware-calculator'

async function matches(session, step, value) {
  const field = session.control(step.target)
  if (step.commit === 'input') return await field.inputValue() === String(value ?? '')
  const { optionAttribute, valueAttribute } = session.recipe.inputs.configuration
  if (step.commit === 'tab') {
    const active = field.locator('[role="tab"][aria-selected="true"] [' + optionAttribute + ']')
    return await active.getAttribute(optionAttribute) === value
  }
  return await field.getAttribute(valueAttribute) === value
}

async function change(session, step, value) {
  const field = session.control(step.target)
  if (step.commit === 'input') {
    // Playwright's fill exception can include the private argument.
    try { await field.fill(String(value ?? '')) }
    catch { throw new Error('calculator_input_failed') }
  } else {
    const { optionAttribute } = session.recipe.inputs.configuration
    assert.ok(session.recipe.parameters[step.parameter].options.includes(value))
    if (step.commit === 'option') await field.click()
    const options = step.commit === 'tab' ? field : session.page.getByRole('listbox')
    await options.locator('[' + optionAttribute + '="' + value + '"]').click()
  }
  assert.ok(await matches(session, step, value), 'calculator_control_mismatch')
}

async function read(session, config) {
  const { recipe, control, binding } = session
  const [verify, step] = recipe.steps.slice(-2)
  assert.equal(step.action, 'read_result')
  assert.deepEqual(verify.targets, [step.target])
  assert.ok(step.recheckCurrentResult && !step.snapshots && step.hardware === 'orderedPrefix')
  assert.equal(step.attribute, 'data-agent-member')
  assert.ok(config.fields.every(key => step.fields.includes(key)))
  const before = await binding()
  const count = Number(before['result-count'])
  const model = config.mode === 'model'
  assert.ok(Number.isSafeInteger(count) && count >= 0 && count <= recipe.output.list.maxItems)
  assert.equal(before['calculation-mode'], config.mode)
  assert.equal(before.outcome, model ? 'estimate' : count ? 'models' : 'empty')
  const result = control(step.target)
  const members = result.locator('[' + step.attribute + ']')
  if (model) assert.equal(count, 1)
  else assert.equal(await members.count(), count)
  const rows = []
  for (let index = 0; index < Math.min(count, config.limit ?? 1); index++) {
    const node = model ? result : members.nth(index)
    // Only requested fields from the bound estimate or authorized prefix.
    const row = await node.evaluate((element, { fields, units }) => {
      const values = {}
      for (const field of fields) {
        const attr = field.replace(/GiB$/, 'Gib').replace(/[A-Z]/g, c => '-' + c.toLowerCase())
        const raw = element.getAttribute('data-agent-' + attr)
        if (raw === null && field !== 'issues') continue
        if (raw !== null && (!raw.length || raw.length > 128)) throw new Error('invalid_estimate_field')
        if (field === 'issues') values[field] = raw?.split(',') ?? []
        else if (units[field] === 'GiB' || units[field] === 'parameters') {
          const n = Number(raw)
          if (!Number.isFinite(n) || String(n) !== raw) throw new Error('invalid_estimate_number')
          values[field] = n
        } else values[field] = raw
      }
      return values
    }, { fields: config.fields, units: recipe.output.units })
    if (!model && row.model && row.quantization) {
      assert.ok(await node.getAttribute(step.attribute) === row.model + '-' + row.quantization, 'wrong_model_member')
    }
    rows.push(row)
  }
  const checked = verifyCalculator(recipe, config, { count, rows })
  assert.deepEqual(await binding(), before)
  return checked
}

async function exercise(session, normal = false) {
  const { recipe, root, control } = session
  const input = recipe.inputs.configuration
  assert.ok(input.localOnly && !input.clipboard && !input.probeHardware && !input.loadModels && !input.followLinks)
  assert.ok(recipe.output.requestedFieldsOnly && recipe.output.estimateOnly && recipe.output.type === 'local-data')
  assert.equal(session.deliver, undefined)
  const steps = recipe.steps.slice(3, -3)
  const wait = recipe.steps.at(-3)
  assert.equal(wait.revisions, 'configurationSnapshot')
  let revision = 0
  const snapshot = () => ({ 'input-revision': revision, 'execution-id': revision, 'execution-revision': revision })
  await expectAttributes(root, snapshot())

  async function calculate(request) {
    const config = calculatorRequest(recipe, request)
    for (const step of steps) {
      assert.ok(step.action === 'set_parameter' && step.parameter === step.target && step.trigger === 'synchronous')
      if (!Object.hasOwn(config, step.parameter)) continue
      const value = config[step.parameter]
      if (await matches(session, step, value)) continue
      await change(session, step, value)
      revision++
      await expectAttributes(root, snapshot())
    }
    await waitForState(session, wait)
    for (const step of steps) {
      if (Object.hasOwn(config, step.parameter)) assert.ok(await matches(session, step, config[step.parameter]), 'configuration_changed')
      else assert.equal(await control(step.target).count(), 0, 'unexpected_inactive_control')
    }
    await expectAttributes(root, snapshot())
    return read(session, config)
  }

  const catalog = { mode: 'hardware', limit: 3, fields: ['model', 'quantization', 'totalGiB', 'status'] }
  const initial = await calculate(catalog)
  assert.equal(revision, 0)
  assert.ok(initial.rows.length === catalog.limit && initial.count > catalog.limit)
  if (normal) return { estimateOnly: true, initial }

  const filters = { ...catalog, search: 'Qwen', sort: 'memory', quantizationFilter: 'Q4_K_M', fitFilter: 'fits' }
  const filtered = await calculate(filters)
  assert.ok(filtered.count > 1 && filtered.count < initial.count)
  assert.deepEqual(await calculate({ ...filters, search: 'MCP_SYNTH_NO_MATCH' }), { count: 0, rows: [] })
  const advanced = await calculate({
    ...filters, search: 'Llama', hardwareType: 'cpu', cacheSetting: 'advanced', keyPrecision: 'Q8_0', valuePrecision: 'Q4_0',
    fields: ['model', 'kvCacheGiB'],
  })
  assert.deepEqual(advanced, { count: 1, rows: [{ model: 'llama-3.1-8b', kvCacheGiB: 0.40625 }] })

  const model = { mode: 'model', fields: [...recipe.parameters.fields.allowed] }
  const preset = await calculate(model)
  const unified = { ...model, hardwareType: 'unified', unifiedTotal: 10.5, unifiedReserved: 2.5 }
  assert.deepEqual(await calculate(unified), preset)

  // Exercise page-side rejection independently of request validation.
  await change(session, steps.find(step => step.parameter === 'unifiedReserved'), 11)
  revision++
  await waitForState(session, wait, { error: 'invalid_input' })
  await expectNoResult(session, snapshot())

  const boundary = await calculate({ ...unified, contextPreset: 'custom', customContext: recipe.parameters.customContext.max })
  assert.ok(boundary.rows[0].issues.includes('contextLimit'))
  const custom = await calculate({
    ...unified, selectedModel: 'custom', selectedQuantization: 'F16', customBillions: 1.073741824,
    customAttention: 'full', layers: 32, kvHeads: 8, keyHeadDimension: 128, valueHeadDimension: 128,
  })
  assert.equal(custom.rows[0].parameterCount, 1_073_741_824)
  const override = await calculate({ ...unified, ggufOverride: 4.25, overheadPercent: 0, fields: ['weightSource', 'overheadGiB', 'status'] })
  assert.equal(override.rows[0].weightSource, 'override')
  return { estimateOnly: true, filtered, override }
}

export async function runCalculator(trial) {
  await trial(id, exercise)
  await trial(id, session => exercise(session, true), { normal: true })
}
