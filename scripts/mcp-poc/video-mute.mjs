import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { labLimits } from './local-session.mjs'
import { expectAttributes, expectNoResult, waitForState } from './recipe-dom.mjs'
import { authorizeTracks, inspectVideo, verifyVideo, videoFixture } from './video-verify.mjs'

async function checkReplacements(ctx, clip, source, ready, submit, complete, button, agent) {
  const { control, root, input } = ctx
  const replace = control('replace-input')
  const rejected = [
    ['empty', 'invalid_input', { name: 'MCP_SYNTH_empty.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) }],
    ['unsupported', 'unsupported_format', { name: 'MCP_SYNTH_plain.txt', mimeType: 'text/plain', buffer: Buffer.from('test') }],
  ]
  // Both early exits used to leave the previous download alive. Regenerate
  // between the two cases, then exercise the detached button against a new job.
  let revision = 1
  let id = 1
  async function replaceAndCheckPreview(file) {
    const player = await root.locator('video').elementHandle()
    try {
      assert.ok(await player.getAttribute('src'))
      await replace.setInputFiles(file)
      assert.equal(await player.getAttribute('src'), null, 'Stop loading the previous preview before revoking its URL')
    }
    finally { await player.dispose() }
  }
  for (const [failure, error, file] of rejected) {
    const previous = await button.elementHandle()
    try {
      await replaceAndCheckPreview(file)
      await waitForState(ctx, ready, { error })
      await expectNoResult(ctx, {
        failure, 'input-revision': ++revision, 'execution-id': id, 'input-type': null, 'applied-video-stream-index': null,
      })
      assert.ok(await control(submit.target).isDisabled())
      await previous.evaluate(node => node.click())
      await replaceAndCheckPreview(clip.path)
      await waitForState(ctx, ready)
      await expectNoResult(ctx, { ...source, 'input-revision': ++revision, 'execution-id': id })
      await control(submit.target).click()
      await waitForState(ctx, complete)
      await expectAttributes(button, { 'input-revision': revision, 'execution-id': ++id })
      await previous.evaluate(node => node.click())
    }
    finally { await previous.dispose() }
  }

  const regression = { invalidReplacements: rejected.length, reselected: true }
  if (!agent) return regression

  // This fast-start MP4 still has a complete track index, but no media
  // packets. The real probe succeeds and the real output validator fails.
  const mdat = clip.data.indexOf('mdat')
  assert.ok(mdat > clip.data.indexOf('moov'))
  await replace.setInputFiles({ name: 'MCP_SYNTH_no_packets.mp4', mimeType: 'video/mp4', buffer: clip.data.subarray(0, mdat + 4) })
  await waitForState(ctx, ready)
  await expectNoResult(ctx, { ...source, 'input-revision': ++revision, 'execution-id': id })
  await control(submit.target).click()
  await waitForState(ctx, complete, { error: 'processing_failed' })
  await expectNoResult(ctx, { failure: 'output-invalid', 'execution-id': ++id, 'execution-revision': revision })
  await replace.setInputFiles(clip.path)
  await waitForState(ctx, ready)
  await expectNoResult(ctx, { ...source, 'input-revision': ++revision, 'execution-id': id })

  // Cancel at the first processing render. A late callback must not revive
  // the prior result or consume an additional execution number.
  const accepted = await control(submit.target).evaluate(async (node, target) => {
    node.click()
    await Promise.resolve()
    const root = node.closest('[data-agent-tool]')
    const { agentState, agentStage } = root.dataset
    const old = root.querySelectorAll('[data-agent-id="result"], [data-agent-id="download"]').length
    root.querySelector('[data-agent-id="' + target + '"]').click()
    return [agentState, agentStage, old]
  }, complete.cancelTarget)
  assert.deepEqual(accepted, ['processing', 'removing', 0])
  await expectNoResult(ctx, { state: 'cancelled', 'execution-id': ++id, 'execution-revision': revision, error: null })

  await replace.setInputFiles({ name: 'MCP_SYNTH_damaged.mp4', mimeType: 'video/mp4', buffer: clip.data.subarray(0, clip.data.readUInt32BE(0)) })
  await waitForState(ctx, ready, { error: 'input_read_failed' })
  await expectNoResult(ctx, { failure: 'corrupt', 'input-revision': ++revision, 'execution-id': id })
  const noAudio = await videoFixture(input, 'none')
  await replace.setInputFiles(noAudio.path)
  await waitForState(ctx, ready, { error: 'invalid_input' })
  await expectNoResult(ctx, { failure: 'no-audio', 'audio-count': 0, 'input-revision': ++revision, 'execution-id': id })
  assert.ok(await control(submit.target).isDisabled())
  assert.ok((await readFile(noAudio.path)).equals(noAudio.data))
  await expectAttributes(root, { 'execution-revision': revision - 2 })
  return { ...regression, processingFailureRejected: true, cancelled: true, damagedRejected: true, noAudioRejected: true }
}

export async function exerciseMute(ctx) {
  const { root, recipe, control, input, binding, deliver } = ctx
  const [select, ready, probe, submit, complete, result, download, verify] = recipe.steps.slice(3)
  const slot = recipe.inputs[select.input]
  const agent = await root.getAttribute('data-agent-mode') === 'agent'
  const clip = await videoFixture(input, agent ? 'multi' : 'tone')
  const limit = Number(await root.getAttribute('data-agent-byte-limit'))
  assert.ok([slot.maxBytes, slot.conservativeMaxBytes].includes(limit))
  assert.ok(clip.data.length >= slot.minBytes && clip.data.length <= Math.min(limit, labLimits.bytes))
  const source = await inspectVideo(clip.data)
  const mime = 'video/' + source.container
  assert.ok(slot.mimeTypes.includes(mime) && source.width * source.height <= labLimits.pixels)
  const intact = async () => assert.ok((await readFile(clip.path)).equals(clip.data))
  await intact()
  await control(select.target).setInputFiles(clip.path)
  await waitForState(ctx, ready)
  const facts = {
    'input-type': mime, 'duration-ms': Math.round(1000 * source.duration),
    'input-width': source.width, 'input-height': source.height, 'video-stream-index': source.videoStreamIndex,
    'video-count': source.videoCount, 'audio-count': source.audioCount, 'subtitle-count': source.subtitleCount, 'data-count': source.dataCount,
  }
  assert.ok(probe.require.includes('authorizedTrackRemoval'))
  assert.ok(source.audioCount > 0 && source.videoStreamIndex >= 0 && source.videoStreamIndex <= recipe.output.maxVideoStreamIndex)
  await expectNoResult(ctx, { ...facts, 'input-revision': 1, 'execution-id': 0, 'execution-revision': null })
  if (agent) {
    assert.equal(source.audioCount, 2)
    assert.throws(() => authorizeTracks(source), /explicit approval/)
  }
  // Only the synthetic two-track task explicitly authorizes the extra stream at index 1.
  authorizeTracks(source, agent ? [1] : [])
  await intact()
  await expectAttributes(root, { state: 'ready', 'input-revision': 1, 'execution-id': 0 })
  await control(submit.target).click()
  await waitForState(ctx, complete)
  await expectAttributes(root, { ...facts, 'execution-revision': 1 })
  const applied = {
    'input-revision': 1, 'execution-id': 1, 'applied-video-stream-index': source.videoStreamIndex,
    outcome: recipe.output.outcome,
  }
  for (const target of result.targets) await expectAttributes(control(target), applied)
  const button = control(download.target)
  const task = await binding(button)
  assert.ok(verify.require.includes('singleVideoOnly') && verify.require.includes('matchingVideoPackets'))
  let verified
  await deliver(button, 'muted.' + source.container, download, async bytes => {
    assert.equal(bytes.length, Number(task['output-bytes']))
    verified = await verifyVideo(clip.data, bytes)
    assert.equal(verified.audioCount, 0)
    assert.equal(Math.round(verified.duration * 1000), Number(task['output-duration-ms']))
    await intact()
    assert.deepEqual(await binding(button), task)
  })
  const regression = await checkReplacements(ctx, clip, facts, ready, submit, complete, button, agent)
  await intact()
  return { ...verified, inputAudioCount: source.audioCount, sourceIntact: true, ...regression }
}
