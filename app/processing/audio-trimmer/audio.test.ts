import assert from 'node:assert/strict'
import test from 'node:test'
import { audioLimit, desktopLimit, exportPlan, mobileLimit, parseSource, type Settings } from './audio'

const stream = { codec_type: 'audio', codec_name: 'pcm_s16le', sample_rate: '48000', channels: 2 }
const format = { format_name: 'wav', duration: '5.0' }
const source = parseSource({ format, streams: [stream] })
const settings: Settings = { action: 'keep', range: { start: 1200, end: 4500 }, bitrate: 192, format: 'wav', gain: 100, fadeIn: false, fadeOut: false }

test('touch devices and mobile hints keep the smaller cap', () => {
  assert.equal(audioLimit(false, false), 200 * 1024 ** 2)
  assert.equal(audioLimit(undefined, false), desktopLimit)
  for (const hint of [true, false, undefined]) assert.equal(audioLimit(hint, true), 100 * 1024 ** 2)
  assert.equal(audioLimit(true, false), mobileLimit)
})

test('probe checks actual codecs, duration and tracks, ignoring attached artwork', () => {
  assert.equal(source.duration, 5000)
  assert.equal(parseSource({ format, streams: [stream, { ...stream, codec_type: 'video', disposition: { attached_pic: 1 } }] }).format, 'wav')
  for (const streams of [[], [stream, stream], [{ ...stream, codec_name: 'aac' }], [{ ...stream, channels: 6 }], [{ ...stream, sample_rate: 'Infinity' }], [stream, { ...stream, codec_type: 'video' }]]) {
    assert.throws(() => parseSource({ format, streams }))
  }
  for (const duration of ['0', '', 'NaN', '-1', '360000']) assert.throws(() => parseSource({ format: { ...format, duration }, streams: [stream] }))
})

test('seek retained parts independently, preserve order and apply fades to the joined clip', () => {
  const keep = exportPlan(source, settings, desktopLimit)
  assert.equal(keep.duration, 3300)
  assert.equal(keep.bytes, 3300 * 192 + 78)
  const remove = exportPlan(source, { ...settings, action: 'remove', fadeOut: true }, mobileLimit)
  assert.equal(remove.duration, 1700)
  assert.deepEqual(remove.args.flatMap((arg, i) => arg === '-ss' ? [remove.args[i + 1]] : []), ['0.000', '4.500'])
  assert.match(remove.args.join(' '), /concat=n=2:v=0:a=1,volume=1,afade=t=out:st=0.850:d=0.850/)
  assert.ok(exportPlan({ ...source, duration: 3600000 }, { ...settings, range: { start: 0, end: 3600000 } }, desktopLimit).bytes > desktopLimit)
  for (const range of [{ start: 0, end: 5000 }, { start: 500, end: 300 }, { start: 5, end: 5001 }]) {
    assert.throws(() => exportPlan(source, { ...settings, action: 'remove', range }, mobileLimit))
  }
})

test('canonical 16-bit PCM uses only the header and retained slices, including the exact end', async () => {
  const { plainPcm, slicePcm } = await import('./pcm')
  const samples = new Uint8Array(192 * 5 + 4)
  samples.fill(21, 0, 192)
  samples.fill(42, 192, 192 * 3)
  samples.fill(84, 192 * 3)
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.write('WAVEfmt ', 8)
  header.write('data', 36)
  for (const [offset, n] of [[4, samples.length + 36], [16, 16], [24, 48000], [28, 192000], [40, samples.length]]) header.writeUInt32LE(n!, offset!)
  for (const [offset, n] of [[20, 1], [22, 2], [32, 4], [34, 16]]) header.writeUInt16LE(n!, offset!)
  const blob = new Blob([header, samples])
  const info = { ...source, duration: 5, plainPcm: true }
  assert.equal(await plainPcm(blob, info), true)
  const result = await slicePcm(blob, info, { ...settings, range: { start: 1, end: 3 }, action: 'remove' })
  const bytes = Buffer.from(await result.output.arrayBuffer())
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8)
  assert.equal(bytes.readUInt32LE(40), bytes.length - 44)
  assert.deepEqual(bytes.subarray(44), Buffer.concat([samples.subarray(0, 192), samples.subarray(192 * 3)]))
  assert.equal(await plainPcm(blob.slice(0, -4), info), false)
  await assert.rejects(slicePcm(blob, info, { ...settings, fadeOut: true }))
})
