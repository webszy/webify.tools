import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { labLimits } from './local-session.mjs'

// The lab only binds the explicit synthetic requests below. No filesystem argument is read from a recipe.
function resolveTarget({ parameters, output }, file, request) {
  let { width, height, mime } = file
  let option, lock
  if (parameters.format) {
    assert.deepEqual(Object.keys(request), ['format'], 'parameter_mismatch')
    option = parameters.format.options.find(item => item.value === request.format)
    assert.ok(option, 'unsupported_format')
    mime = option.mimeType
  }
  else {
    assert.ok(Object.keys(request).every(name => ['width', 'height', 'lockRatio'].includes(name)), 'parameter_mismatch')
    lock = request.lockRatio === undefined ? parameters.lockRatio.default : request.lockRatio
    assert.equal(typeof lock, 'boolean', 'parameter_mismatch')
    const hasWidth = request.width !== undefined
    const hasHeight = request.height !== undefined
    assert.ok(lock ? hasWidth || hasHeight : hasWidth && hasHeight, 'parameter_mismatch')
    const ratio = file.width / file.height
    width = hasWidth ? request.width : Math.max(1, Math.round(request.height * ratio))
    height = lock && hasWidth ? Math.max(1, Math.round(width * (1 / ratio))) : request.height
    if (hasHeight) assert.equal(height, request.height, 'parameter_mismatch')
    for (const [key, value] of Object.entries({ width, height })) {
      const rule = parameters[key]
      assert.ok(Number.isSafeInteger(value) && value >= rule.min && value <= rule.max && (value - rule.min) % rule.step === 0, 'parameter_mismatch')
    }
  }
  assert.ok(Math.max(width, height) <= output.maxDimension && width * height <= output.maxPixels, 'parameter_mismatch')
  assert.ok(width * height <= labLimits.pixels, 'resource_limit')
  return { width, height, mime, lock, option }
}

async function inspect(locator, expected) {
  const observed = await locator.evaluate((node, names) => names.map(name => node.getAttribute('data-agent-' + name)), Object.keys(expected))
  assert.deepEqual(observed, Object.values(expected).map(value => value === null ? null : String(value)), JSON.stringify(expected))
}

async function waitForState({ page, root, control, check }, step, error = null) {
  const element = await root.elementHandle()
  try {
    await page.waitForFunction(({ node, state }) => !node.isConnected || [state, 'stale', 'cancelled', 'error'].includes(node.dataset.agentState),
      { node: element, state: step.state }, { timeout: step.timeoutMs })
    check()
    await inspect(root, { state: step.state, error })
  }
  catch (cause) {
    check()
    if (step.cancelTarget && await root.getAttribute('data-agent-state') === 'processing') await control(step.cancelTarget).click({ timeout: 2000 })
    throw cause
  }
  finally { await element.dispose() }
}

async function noResult({ root, control }) {
  await inspect(root, { outcome: null })
  for (const name of ['result', 'download']) assert.equal(await control(name).count(), 0)
}

async function verifyImage(blank, file, bytes, target) {
  assert.ok(bytes.length && bytes.length <= labLimits.outputBytes)
  const signature = bytes.subarray(0, 12).toString('hex')
  const mime = signature.startsWith('ffd8ff') ? 'image/jpeg'
    : signature.startsWith('89504e470d0a1a0a') ? 'image/png'
      : /^52494646.{8}57454250$/.test(signature) ? 'image/webp' : null
  assert.equal(mime, target.mime)
  // Decode without a MIME hint in the offline context. The PNG fixture has a half-transparent strip.
  const alpha = file.mime === 'image/png' && target.option ? target.option.alpha : null
  const decoded = await blank.evaluate(async ({ data, source, alpha, width, height }) => {
    async function decode(encoded) {
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes]))
      try {
        if (bitmap.width !== width || bitmap.height !== height) throw new Error('Unexpected output dimensions')
        if (!alpha) return
        const ctx = new OffscreenCanvas(width, height).getContext('2d')
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(0, 0, width, height).data
      }
      finally { bitmap.close() }
    }
    const output = await decode(data)
    if (!alpha) return { width, height }
    const original = await decode(source)
    let delta = 0
    let count = 0
    for (let i = 0; i < output.length; i += 4) {
      const opacity = original[i + 3]
      if (output[i + 3] !== (alpha === 'preserve' ? opacity : 255)) throw new Error('Alpha channel mismatch')
      if (opacity === 255) continue
      count++
      for (let c = 0; c < 3; c++) delta += output[i + c] - (original[i + c] * opacity / 255 + 255 - opacity)
    }
    if (!count || (alpha === 'whiteBackground' && Math.abs(delta / (count * 3)) > 4)) throw new Error('Unexpected alpha compositing')
    return { width, height, alpha, translucentPixels: count }
  }, { data: bytes.toString('base64'), source: alpha && file.data.toString('base64'), alpha, width: target.width, height: target.height })
  return { ...decoded, mime, bytes: bytes.length }
}

async function exercise(session, file, path, request, name) {
  const { root, control, recipe, blank, download, check, output } = session
  const { mime, width, height, lock, option } = resolveTarget(recipe, file, request)
  const revision = Number(await root.getAttribute('data-agent-input-revision')) + 1
  const previous = Number(await root.getAttribute('data-agent-execution-id'))
  const source = { 'input-revision': revision, 'input-type': file.mime, 'input-width': file.width, 'input-height': file.height }
  const applied = {
    'input-revision': revision, 'execution-id': previous + 1, 'applied-format': mime, 'applied-width': width, 'applied-height': height,
    outcome: recipe.output.outcome,
  }
  const actions = []
  let bytes, verification, targets
  async function confirmParameters() {
    await inspect(root, { ...source, 'effective-format': mime, 'effective-width': width, 'effective-height': height })
    if (option) {
      assert.ok(await control(option.readBack).isChecked())
      assert.equal(await control(option.readBack).inputValue(), option.value)
    }
    else {
      assert.equal(await control('lock-ratio').isChecked(), lock)
      assert.equal(await control('width').inputValue(), String(width))
      assert.equal(await control('height').inputValue(), String(height))
    }
  }
  async function confirmResult() {
    check()
    await confirmParameters()
    await inspect(root, { ...applied, state: 'completed', error: null, 'execution-revision': revision })
    for (const id of targets) await inspect(control(id), applied)
  }
  await inspect(root, { state: 'idle', error: null })
  for (const step of recipe.steps.slice(3)) {
    check()
    if (step.when === 'widthProvided' && request.width === undefined) continue
    if (step.when === 'unlockedOrHeightOnly' && lock && request.width !== undefined) continue
    actions.push(step.action)
    switch (step.action) {
      case 'select_files': {
        const slot = recipe.inputs[step.input]
        assert.ok(slot.count === 1 && slot.mimeTypes.includes(file.mime) && file.data.length >= slot.minBytes)
        assert.ok(file.data.length <= labLimits.bytes && file.width * file.height <= labLimits.pixels)
        assert.ok((await readFile(path)).equals(file.data))
        await control(step.target).setInputFiles(path)
        break
      }
      case 'wait_for':
        await waitForState(session, step)
        if (step.state === 'ready') {
          await inspect(root, { ...source, 'execution-id': previous, 'applied-format': null })
          await noResult(session)
        }
        else {
          await inspect(root, { ...applied, 'execution-revision': revision })
          await confirmParameters()
        }
        break
      case 'set_parameter':
        if (step.commit === 'clickOption') await control(option.target).click()
        else if (step.commit === 'check') await control(step.target).setChecked(lock)
        else {
          assert.equal(step.commit, 'blur')
          await control(step.target).fill(String(request[step.parameter]))
          await control(step.target).blur()
        }
        break
      case 'verify':
        if (step.targets) {
          targets = step.targets
          await confirmResult()
        }
        else {
          await confirmParameters()
          for (const id of step.absent ?? []) assert.equal(await control(id).count(), 0)
        }
        break
      case 'click':
        await inspect(root, { state: 'ready', error: null, 'execution-id': previous })
        await confirmParameters()
        await control(step.target).click()
        break
      case 'download':
        await confirmResult()
        bytes = await download(control(step.target), name, step.timeoutMs)
        break
      case 'verify_file':
        assert.ok((await readFile(join(output, name))).equals(bytes))
        verification = await verifyImage(blank, file, bytes, { mime, width, height, option })
        assert.ok((await readFile(path)).equals(file.data))
        await confirmResult()
        break
      default: assert.fail('Unexpected image step')
    }
  }
  assert.ok(verification)
  return { actions, revision, execution: previous + 1, ...verification, sourceIntact: true }
}

async function fixture({ input, output }, file) {
  assert.notEqual(input, output)
  const path = join(input, file.name)
  await writeFile(path, file.data, { flag: 'wx', mode: 0o400 })
  return path
}

async function invalidate(session, change, restore) {
  const previous = await session.control('download').elementHandle()
  try {
    for (const action of [change, restore]) {
      await action()
      await inspect(session.root, { state: 'stale' })
      await noResult(session)
      // Even a retained handle must not initiate a download after invalidation.
      await previous.evaluate(button => button.click())
    }
  }
  finally { await previous.dispose() }
  await session.control('replace').click()
  await inspect(session.root, { state: 'idle', 'input-revision': 2, 'execution-id': 1 })
  await noResult(session)
}

async function checkInputRecovery(session, validPath) {
  const { root, control, files, recipe } = session
  const ready = recipe.steps.find(step => step.state === 'ready')
  const picker = control(recipe.steps.find(step => step.action === 'select_files').target)
  let revision = Number(await root.getAttribute('data-agent-input-revision'))
  const execution = Number(await root.getAttribute('data-agent-execution-id'))
  for (const [invalid, error] of [
    [{ name: 'MCP_SYNTH_empty.png', data: Buffer.alloc(0) }, 'invalid_input'],
    [{ name: 'MCP_SYNTH_truncated.png', data: files.lossless.data.subarray(0, 8) }, 'invalid_input'],
    [files.broken, 'unsupported_format'],
  ]) {
    await picker.setInputFiles(await fixture(session, invalid))
    await waitForState(session, { state: 'error', timeoutMs: ready.timeoutMs }, error)
    await inspect(root, { 'input-revision': ++revision, 'execution-id': execution, 'input-type': null, 'applied-format': null })
    await noResult(session)
    assert.ok(await control('submit').isDisabled())
    await picker.setInputFiles(validPath)
    await waitForState(session, ready)
    await inspect(root, { 'input-revision': ++revision, 'execution-id': execution })
    await noResult(session)
    assert.ok(await control('submit').isEnabled())
    await control('replace').click()
    await inspect(root, { state: 'idle', error: null, 'input-revision': ++revision, 'execution-id': execution })
  }
}

export async function runImages(trial) {
  await trial('resize-image', async session => {
    const { control, files: { normal: file }, recipe } = session
    const path = await fixture(session, file)
    for (const bad of [{ width: 0 }, { width: 1.5 }, { width: 32768 }, { width: 160, height: 95 }, { width: 32767, height: 32767, lockRatio: false }]) {
      assert.throws(() => resolveTarget(recipe, file, bad), /parameter_mismatch/)
    }
    const linked = await exercise(session, file, path, { width: 161 }, 'linked.jpg')
    assert.deepEqual([linked.width, linked.height], [161, 97])
    await invalidate(session, () => control('width').fill('160'), () => control('width').fill('161'))
    await checkInputRecovery(session, path)
    const independent = await exercise(session, file, path, { width: 120, height: 80, lockRatio: false }, 'independent.jpg')
    await control('replace').click()
    const png = session.files.lossless
    const heightOnly = await exercise(session, png, await fixture(session, png), { height: 73 }, 'height-only.png')
    assert.deepEqual([heightOnly.width, heightOnly.height], [117, 73])
    return { linked, independent, heightOnly, inputRecovery: true, invalidDimensionsRejected: true, staleAfterRestore: true }
  }, { normal: false })

  await trial('convert-image', async session => {
    const { control, files: { lossless: file }, recipe } = session
    const path = await fixture(session, file)
    assert.throws(() => resolveTarget(recipe, file, { format: 'gif' }), /unsupported_format/)
    assert.throws(() => resolveTarget(recipe, file, { format: 'png', quality: 65 }), /parameter_mismatch/)
    const jpeg = await exercise(session, file, path, { format: 'jpeg' }, 'opaque.jpg')
    await invalidate(session, () => control('format-png').click(), () => control('format-jpeg').click())
    await checkInputRecovery(session, path)
    const webp = await exercise(session, file, path, { format: 'webp' }, 'alpha.webp')
    return { jpeg, webp, inputRecovery: true, unsupportedRejected: true, irrelevantQualityRejected: true, staleAfterRestore: true }
  }, { normal: false })

  await trial('resize-image', async session => {
    const { control, files: { normal: file }, recipe, root } = session
    await control('source-file').setInputFiles(await fixture(session, file))
    await waitForState(session, recipe.steps.find(step => step.state === 'ready'))
    await control('width').fill('0')
    assert.ok(await control('submit').isDisabled())
    await inspect(root, { state: 'error', error: 'invalid_input' })
    await control('width').fill('1')
    await control('width').blur()
    await inspect(root, { state: 'ready', 'effective-width': 1, 'effective-height': 1 })
    assert.ok(await control('submit').isEnabled())
    return { invalidRejected: true, linkedMinimum: true }
  }, { normal: true })

  await trial('convert-image', async session => {
    const { files: { normal: file } } = session
    return exercise(session, file, await fixture(session, file), { format: 'png' }, 'normal.png')
  }, { normal: true })
}
