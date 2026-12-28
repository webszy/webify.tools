import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolveOutputMime } from '../../app/processing/target-size/compress.ts'
import { resizeCandidates } from '../../app/processing/target-size/dimensions.ts'
import { imageMayContainTransparency } from '../../app/processing/target-size/transparency.ts'
import { normalizeBackground, parseTargetSize } from '../../app/processing/target-size/units.ts'
import { fixture, invalidate, verifyImage } from './image-recipes.mjs'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'

// Only explicitly authorized synthetic requests. Never coerce a bad or missing
// background into the UI's fallback white, or use a different unit as KB.
function resolveSettings({ parameters }, file, transparent, request) {
  assert.ok(Object.keys(request).every(key => Object.hasOwn(parameters, key)), 'parameter_mismatch')
  const { target, format = parameters.format.default, allowResize = parameters.allowResize.default, background } = request
  assert.ok(target && Object.keys(target).length === 2 && typeof target.amount === 'string'
    && typeof target.unit === 'string' && Object.hasOwn(parameters.target.bytesPerUnit, target.unit), 'parameter_mismatch')
  const parsed = parseTargetSize(target.amount, target.unit)
  assert.ok(typeof parsed !== 'string' && parsed.bytes >= parameters.target.minBytes && parsed.bytes <= parameters.target.maxBytes, 'parameter_mismatch')
  assert.ok(parameters.format.options.includes(format) && typeof allowResize === 'boolean', 'parameter_mismatch')
  const mime = resolveOutputMime(file.mime, format)
  if (mime === 'image/jpeg' && transparent) {
    assert.ok(typeof background === 'string' && /^#[0-9a-f]+$/i.test(background)
      && parameters.background.digits.includes(background.length - 1), 'parameter_mismatch')
  } else assert.equal(background, undefined, 'parameter_mismatch')
  return {
    'target.amount': target.amount, 'target.unit': target.unit, format, allowResize,
    background: background && normalizeBackground(background), mime, bytes: parsed.bytes,
  }
}

async function exercise(session, file, request, name, { requireSmaller = false, cancel = false } = {}) {
  const { root, control, recipe, deliver, binding, blank } = session
  const transparent = await imageMayContainTransparency(new Blob([file.data]), file.mime)
  const settings = resolveSettings(recipe, file, transparent, request)
  const { mime, allowResize, background, bytes: targetBytes } = settings
  const path = await fixture(session, file)
  const source = { 'input-revision': 1, 'input-type': file.mime, 'input-width': file.width, 'input-height': file.height, 'may-be-transparent': transparent }
  const applied = {
    'input-revision': 1, 'execution-id': 1, 'applied-format': mime, 'applied-target-bytes': targetBytes,
    'applied-allow-resize': allowResize, 'applied-background': background?.toUpperCase() ?? null,
  }
  const actions = []
  const unchanged = file.mime === mime && file.data.length <= targetBytes
  const parameters = recipe.steps.filter(step => step.action === 'set_parameter')
  async function readBack() {
    for (const { target, parameter, commit } of parameters) {
      if (settings[parameter] === undefined) assert.equal(await control(target).count(), 0)
      else if (commit === 'check') assert.equal(await control(target).isChecked(), settings[parameter])
      else assert.equal(await control(target).inputValue(), settings[parameter])
    }
    await expectAttributes(root, {
      ...source, error: null, 'effective-format': mime, 'effective-target-bytes': targetBytes,
      'effective-allow-resize': allowResize, 'effective-background': applied['applied-background'],
    })
  }
  async function result(button) {
    await readBack()
    const values = await binding(button)
    for (const node of [root, control('result'), button].filter(Boolean)) await expectAttributes(node, applied)
    return values
  }
  for (const step of recipe.steps.slice(3)) {
    session.check()
    if (step.when === 'jpegWithPossibleTransparency' && !background) continue
    actions.push(step.action)
    switch (step.action) {
      case 'select_files': {
        const slot = recipe.inputs[step.input]
        assert.ok(slot.count === 1 && slot.mimeTypes.includes(file.mime) && file.data.length >= slot.minBytes)
        assert.ok(Math.max(file.width, file.height) <= slot.maxDimension && file.width * file.height <= Math.min(slot.maxPixels, labLimits.pixels))
        assert.ok(file.data.length <= labLimits.bytes && (await readFile(path)).equals(file.data))
        await control(step.target).setInputFiles(path)
        break
      }
      case 'wait_for':
        await waitForState(session, step)
        if (step.state === 'ready') {
          await expectAttributes(root, { ...source, 'execution-id': 0 })
          await expectNoResult(session)
        } else await expectAttributes(root, { ...applied, 'execution-revision': 1 })
        break
      case 'set_parameter': {
        const value = settings[step.parameter]
        if (step.commit === 'select') await control(step.target).selectOption(value)
        else if (step.commit === 'check') await control(step.target).setChecked(value)
        else {
          assert.equal(step.commit, 'fill')
          await control(step.target).fill(value)
        }
        break
      }
      case 'click':
        await readBack()
        await expectAttributes(root, { state: 'ready', 'execution-id': 0 })
        assert.equal(step.count, 1)
        if (cancel) {
          // Use the real cancel control at the first DOM update, even on a fast CPU.
          const wait = recipe.steps.at(-4)
          const started = await control(step.target).evaluate(async (submit, cancelTarget) => {
            const workspace = submit.closest('[data-agent-tool]')
            submit.click()
            await Promise.resolve()
            const { agentState, agentStage, agentExecutionId } = workspace.dataset
            workspace.querySelector('[data-agent-id="' + cancelTarget + '"]').click()
            return [agentState, agentStage, agentExecutionId]
          }, wait.cancelTarget)
          assert.deepEqual(started, ['processing', 'preparing', '1'])
          await expectNoResult(session, { ...source, state: 'cancelled', 'execution-revision': 1, 'execution-id': 1 })
          assert.ok((await readFile(path)).equals(file.data))
          return { cancelled: true, delivered: false, sourceIntact: true }
        }
        await control(step.target).click()
        break
      case 'verify': {
        if (!step.matchRoot) { await readBack(); break }
        const values = await result()
        if (values.outcome === 'missed') {
          assert.equal(recipe.output.missed, 'stop')
          const candidateBytes = Number(values['output-bytes'])
          assert.ok(candidateBytes > targetBytes)
          const failureReason = mime === 'image/png' ? 'png-lossless' : 'quality-floor'
          for (const node of [root, control('result')]) await expectAttributes(node, { 'failure-reason': failureReason })
          assert.equal(await control('download').count(), 0)
          assert.ok((await readFile(path)).equals(file.data))
          return { actions, targetBytes, candidateBytes, failureReason, outcome: values.outcome, delivered: false }
        }
        assert.equal(values.outcome, recipe.output.outcome)
        assert.ok(Number(values['output-bytes']) > 0 && Number(values['output-bytes']) <= targetBytes)
        assert.equal(values['preserved-original-bytes'], String(unchanged))
        if (requireSmaller && Number(values['output-bytes']) >= file.data.length) {
          assert.equal(recipe.output.furtherCompressionRequired, 'stopIfNotSmaller')
          assert.ok((await readFile(path)).equals(file.data))
          return { actions, targetBytes, unchanged, outcome: values.outcome, delivered: false, reason: 'not_smaller' }
        }
        await result(control('download'))
        break
      }
      case 'download': {
        const button = control(step.target)
        const values = await result(button)
        assert.equal(values.outcome, recipe.output.outcome)
        const width = Number(values['applied-width'])
        const height = Number(values['applied-height'])
        const resized = width !== file.width || height !== file.height
        if (resized) assert.ok(allowResize && resizeCandidates(file.width, file.height).some(size => size.width === width && size.height === height))
        assert.equal(values.resized, String(resized))
        const verify = recipe.steps.at(-1)
        assert.equal(verify.action, 'verify_file')
        const backgroundRGB = background?.slice(1).match(/../g).map(hex => parseInt(hex, 16))
        let image
        await deliver(button, name, step, async bytes => {
          actions.push(verify.action)
          assert.equal(bytes.length, Number(values['output-bytes']))
          assert.ok(bytes.length <= targetBytes)
          if (unchanged) assert.ok(bytes.equals(file.data))
          if (requireSmaller) assert.ok(bytes.length < file.data.length)
          image = await verifyImage(blank, file, bytes, {
            mime, width, height, backgroundRGB, option: background ? { alpha: 'customBackground' } : undefined,
          })
          assert.ok((await readFile(path)).equals(file.data))
          assert.deepEqual(await result(button), values)
        })
        return { actions, targetBytes, ...image, resized, unchanged, outcome: values.outcome, sourceIntact: true }
      }
      default: assert.fail('Unexpected target-size step')
    }
  }
  assert.fail('Missing outcome')
}

export async function runTargetSize(trial) {
  const id = 'compress-image-to-target-size'
  const target = { amount: '100', unit: 'kb' }
  const large = { target: { amount: '1.5', unit: 'mb' } }
  await trial(id, async session => {
    const { recipe, files, control } = session
    for (const bad of [
      { target, allowResize: 'false' }, { target, format: 'gif' }, { target, background: '#112233' },
      { target: { ...target, unit: 'KiB' } }, { target: { ...target, amount: '1.0001' } },
    ]) assert.throws(() => resolveSettings(recipe, files.normal, false, bad), /parameter_mismatch/)
    const achieved = await exercise(session, files.normal, { target }, 'strict.jpg', { requireSmaller: true })
    assert.equal(achieved.targetBytes, 100000)
    assert.ok(!achieved.unchanged && !achieved.resized && achieved.bytes < files.normal.data.length)
    await invalidate(session, () => control('target-amount').fill('90'), () => control('target-amount').fill(target.amount))
    return { ...achieved, staleAfterRestore: true }
  })
  await trial(id, async session => {
    const result = await exercise(session, session.files.normal, large, 'original.jpg')
    assert.equal(result.targetBytes, 1500000)
    assert.equal(result.unchanged, true)
    return result
  })
  await trial(id, async session => {
    const result = await exercise(session, session.files.normal, large, 'smaller.jpg', { requireSmaller: true })
    assert.equal(result.delivered, false)
    assert.equal(result.reason, 'not_smaller')
    return result
  })
  await trial(id, async session => {
    const request = { target, format: 'image/jpeg' }
    for (const background of [undefined, '#abc', 'url(invalid)', '#12345678']) {
      assert.throws(() => resolveSettings(session.recipe, session.files.lossless, true, { ...request, background }), /parameter_mismatch/)
    }
    const result = await exercise(session, session.files.lossless, { ...request, background: '#174B90' }, 'matte.jpg')
    assert.ok(result.translucentPixels > 0)
    return result
  })
  await trial(id, async session => {
    const result = await exercise(session, session.files.normal, { target: { amount: '1', unit: 'kb' } }, 'miss.jpg')
    assert.equal(result.outcome, 'missed')
    assert.equal(result.delivered, false)
    return result
  })
  await trial(id, session => exercise(session, session.files.normal, { target }, 'cancel.jpg', { cancel: true }))
  await trial(id, session => exercise(session, session.files.normal, { target }, 'normal.jpg'), { normal: true })
}
