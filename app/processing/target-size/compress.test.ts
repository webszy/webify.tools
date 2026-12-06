import assert from 'node:assert/strict'
import test from 'node:test'
import { ProcessingError } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { compressToTarget, type TargetSizeSource } from './compress'
import { assertEncodableDimensions, resizeCandidates } from './dimensions'
import { targetSizeFilename } from './filename'
import { nextQualityProbe, selectMeeting, selectSmallest } from './search'
import { imageMayContainTransparency, webpMayContainTransparency } from './transparency'
import { MAX_QUALITY_PROBES } from './constants'
import { assertTargetBytes, decimalSizeParts, parseTargetSize, targetSizeToken } from './units'
import type { EncodeRequest } from './paint'

function blob(size: number, type = 'image/jpeg'): Blob {
  return new Blob([new Uint8Array(size)], { type })
}

function parsed(amount: string, unit: 'kb' | 'mb' = 'kb') {
  const target = parseTargetSize(amount, unit)
  if (typeof target === 'string') throw new Error(target)
  return target
}

function source(size: number, mimeType: ImageCompressionMimeType = 'image/jpeg', width = 200, height = 200): TargetSizeSource {
  return { blob: blob(size, mimeType), mimeType, width, height }
}

test('an original at or below the target is returned unchanged', async () => {
  let encoded = 0
  const input = source(5_000)
  const result = await compressToTarget(input, {
    target: parsed('100'), outputFormat: 'keep', allowResize: true, background: '#ffffff',
  }, {
    encode: async () => { encoded += 1; return blob(1) },
    optimizePng: async () => new Uint8Array(1),
  })
  assert.equal(encoded, 0)
  assert.equal(result.blob, input.blob)
  assert.equal(result.targetAchieved, true)
  assert.equal(result.preservedOriginalBytes, true)
  assert.equal(result.resized, false)
  assert.equal(result.quality, null)
  assert.equal(result.outputFormat, 'image/jpeg')
})

test('changing format does not pass the original through', async () => {
  const requests: EncodeRequest[] = []
  const result = await compressToTarget(source(500, 'image/png'), {
    target: parsed('100'), outputFormat: 'image/webp', allowResize: false, background: '#112233',
  }, {
    encode: async (request) => { requests.push(request); return blob(100, request.mimeType) },
    optimizePng: async () => new Uint8Array(),
  })
  assert.equal(requests.length, 1)
  assert.equal(requests[0]?.mimeType, 'image/webp')
  assert.equal(requests[0]?.quality, 100)
  assert.equal(result.targetAchieved, true)
  assert.equal(result.preservedOriginalBytes, false)
  assert.equal(result.outputFormat, 'image/webp')
})

test('jpeg search keeps the highest measured quality that fits and ignores a non-monotonic pocket', async () => {
  const probes: number[] = []
  const result = await compressToTarget(source(300_000), {
    target: parsed('100'), outputFormat: 'keep', allowResize: false, background: '#abcdef',
  }, {
    encode: async (request) => {
      probes.push(request.quality ?? -1)
      assert.equal(request.background, '#abcdef')
      assert.equal(request.width, 200)
      const fits = (request.quality ?? 0) >= 82 && (request.quality ?? 0) <= 90
      return blob(fits ? 80_000 : 180_000)
    },
    optimizePng: async () => { throw new Error('png') },
  })
  assert.ok(probes.length <= MAX_QUALITY_PROBES)
  assert.ok((result.quality ?? 0) >= 85)
  assert.equal(result.outputSize, 80_000)
  assert.equal(result.targetAchieved, true)
  assert.equal(result.resized, false)
  assert.ok(!probes.includes(40) || (result.quality ?? 0) !== 40)
})

test('resize stops at the largest size that fits and does not encode a smaller one', async () => {
  const widths: number[] = []
  const result = await compressToTarget(source(40_000, 'image/jpeg', 200, 200), {
    target: parsed('20'), outputFormat: 'keep', allowResize: true, background: '#ffffff',
  }, {
    encode: async (request) => {
      widths.push(request.width)
      return blob(request.width * request.height, 'image/jpeg')
    },
    optimizePng: async () => new Uint8Array(),
  })
  assert.equal(result.targetAchieved, true)
  assert.equal(result.outputWidth, 140)
  assert.equal(result.outputHeight, 140)
  assert.equal(result.quality, 100)
  assert.equal(result.resized, true)
  assert.ok(widths.includes(140))
  assert.equal(widths.some(width => width < 140), false)
})

test('png lossless success does not re-encode the original', async () => {
  let encoded = 0
  const result = await compressToTarget(source(20_000, 'image/png'), {
    target: parsed('10'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    encode: async () => { encoded += 1; return blob(1, 'image/png') },
    optimizePng: async () => new Uint8Array(5_000),
  })
  assert.equal(encoded, 0)
  assert.equal(result.outputSize, 5_000)
  assert.equal(result.targetAchieved, true)
  assert.equal(result.outputFormat, 'image/png')
  assert.equal(result.preservedOriginalBytes, false)
})

test('png lossless miss stays png and does not encode when resize is off', async () => {
  let encoded = 0
  const result = await compressToTarget(source(20_000, 'image/png'), {
    target: parsed('10'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    encode: async () => { encoded += 1; return blob(1, 'image/png') },
    optimizePng: async () => new Uint8Array(15_000),
  })
  assert.equal(encoded, 0)
  assert.equal(result.targetAchieved, false)
  assert.equal(result.failureReason, 'png-lossless')
  assert.equal(result.outputSize, 15_000)
  assert.equal(result.outputFormat, 'image/png')
})

test('a larger png optimization falls back to the original bytes', async () => {
  const input = source(8_000, 'image/png')
  const result = await compressToTarget(input, {
    target: parsed('5'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    encode: async () => blob(1, 'image/png'),
    optimizePng: async () => new Uint8Array(9_000),
  })
  assert.equal(result.blob, input.blob)
  assert.equal(result.preservedOriginalBytes, true)
  assert.equal(result.targetAchieved, false)
  assert.equal(result.failureReason, 'png-lossless')
})

test('png resize tries smaller dimensions and stops when one fits', async () => {
  const widths: number[] = []
  const result = await compressToTarget(source(100_000, 'image/png', 200, 100), {
    target: parsed('20'), outputFormat: 'keep', allowResize: true, background: '#ffffff',
  }, {
    encode: async (request) => {
      widths.push(request.width)
      return blob(50_000, 'image/png')
    },
    optimizePng: async (_bytes, width) => new Uint8Array(width <= 140 ? 10_000 : 40_000),
  })
  assert.deepEqual(widths, [170, 140])
  assert.equal(result.targetAchieved, true)
  assert.equal(result.outputWidth, 140)
  assert.equal(result.outputHeight, 70)
  assert.equal(result.resized, true)
})

test('lossy results above the original are not offered when the format stays the same', async () => {
  const input = source(12_000)
  const result = await compressToTarget(input, {
    target: parsed('1'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    encode: async () => blob(20_000),
    optimizePng: async () => new Uint8Array(),
  })
  assert.equal(result.blob, input.blob)
  assert.equal(result.targetAchieved, false)
  assert.equal(result.failureReason, 'quality-floor')
  assert.equal(result.preservedOriginalBytes, true)
})

test('a format change never returns the original when every encode misses', async () => {
  const result = await compressToTarget(source(5_000, 'image/png'), {
    target: parsed('1'), outputFormat: 'image/jpeg', allowResize: false, background: '#000000',
  }, {
    encode: async (request) => {
      assert.equal(request.background, '#000000')
      return blob(8_000, 'image/jpeg')
    },
    optimizePng: async () => new Uint8Array(),
  })
  assert.equal(result.outputFormat, 'image/jpeg')
  assert.equal(result.outputSize, 8_000)
  assert.equal(result.preservedOriginalBytes, false)
  assert.equal(result.targetAchieved, false)
  assert.equal(result.failureReason, 'quality-floor')
})

test('quality 100 stops the search when it already fits', async () => {
  let probes = 0
  const result = await compressToTarget(source(150_000), {
    target: parsed('100'), outputFormat: 'image/jpeg', allowResize: true, background: '#ffffff',
  }, {
    encode: async () => { probes += 1; return blob(40_000, 'image/jpeg') },
    optimizePng: async () => new Uint8Array(),
  })
  assert.equal(probes, 1)
  assert.equal(result.quality, 100)
  assert.equal(result.resized, false)
})

test('abort before the search and during an encode', async () => {
  const early = new AbortController()
  early.abort()
  await assert.rejects(() => compressToTarget(source(50_000), {
    target: parsed('1'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    signal: early.signal,
    encode: async () => blob(1),
    optimizePng: async () => new Uint8Array(),
  }), (error: unknown) => error instanceof ProcessingError && error.code === 'cancelled')

  const later = new AbortController()
  await assert.rejects(() => compressToTarget(source(50_000), {
    target: parsed('1'), outputFormat: 'keep', allowResize: false, background: '#ffffff',
  }, {
    signal: later.signal,
    encode: async () => { later.abort(); return blob(80_000) },
    optimizePng: async () => new Uint8Array(),
  }), (error: unknown) => error instanceof ProcessingError && error.code === 'cancelled')
})

test('target parsing uses decimal units and rejects invalid values', () => {
  assert.equal(parsed('1.5', 'mb').bytes, 1_500_000)
  assert.equal(parsed('1.5', 'mb').token, '1.5mb')
  assert.equal(parsed('0.001', 'mb').bytes, 1_000)
  assert.equal(targetSizeToken(100, 'kb'), '100kb')
  assert.equal(parseTargetSize('0', 'kb'), 'invalid')
  assert.equal(parseTargetSize('0.999', 'kb'), 'too-small')
  assert.equal(parseTargetSize('-1', 'kb'), 'invalid')
  assert.equal(parseTargetSize('NaN', 'kb'), 'invalid')
  assert.equal(parseTargetSize('1e2', 'kb'), 'invalid')
  assert.equal(parseTargetSize('', 'kb'), 'invalid')
  assert.equal(parseTargetSize('1.2345', 'kb'), 'invalid')
  assert.equal(parseTargetSize('20.001', 'mb'), 'too-large')
  assert.equal(parseTargetSize('999999999999999999', 'mb'), 'too-large')
  assert.equal(parsed('20', 'mb').bytes, 20_000_000)
  assert.throws(() => assertTargetBytes(999), (error: unknown) => error instanceof ProcessingError && error.message === 'Enter a target size of at least 1 KB.')
  assert.throws(() => assertTargetBytes(20_000_001), (error: unknown) => error instanceof ProcessingError && error.message === 'Enter a target size of 20 MB or less.')
  const parts = decimalSizeParts(100_000, 'en')
  assert.equal(parts.unit, 'KB')
  assert.equal(parts.bytes, '100,000')
})

test('filenames follow the target token and the encoded extension', () => {
  assert.equal(targetSizeFilename('photo.final.JPEG', 'image/jpeg', '100kb'), 'photo.final-compressed-100kb.jpg')
  assert.equal(targetSizeFilename('a/b?.png', 'image/webp', '1.5mb'), 'a_b_-compressed-1.5mb.webp')
  assert.equal(targetSizeFilename('...', 'image/png', '20kb'), 'image-compressed-20kb.png')
})

test('dimensions above the browser limit are rejected before encoding', () => {
  assert.throws(() => assertEncodableDimensions(32_768, 1), /too large for your browser/)
  assert.throws(() => assertEncodableDimensions(8193, 8192), /too large for your browser/)
  assert.doesNotThrow(() => assertEncodableDimensions(8192, 8192))
})

test('resize candidates keep the aspect ratio, skip upscaling, and skip edges under 64', () => {
  assert.deepEqual(resizeCandidates(200, 100).map(item => [item.width, item.height]), [[170, 85], [140, 70]])
  assert.deepEqual(resizeCandidates(70, 70), [])
  assert.equal(resizeCandidates(100, 40).length, 0)
})

test('quality probes stay inside the cap and prefer the larger fitting image', () => {
  const samples: { quality: number, bytes: number }[] = []
  const seen = new Set<number>()
  for (let index = 0; index < 12; index += 1) {
    const next = nextQualityProbe(samples, 1_000)
    if (next == null) break
    assert.equal(seen.has(next), false)
    seen.add(next)
    samples.push({ quality: next, bytes: 2_000 })
  }
  assert.ok(samples.length <= MAX_QUALITY_PROBES)
  assert.equal(selectMeeting([
    { bytes: 900, width: 100, height: 100, quality: 70 },
    { bytes: 800, width: 140, height: 140, quality: 40 },
  ], 1_000)?.width, 140)
  assert.equal(selectSmallest([
    { bytes: 2_000, width: 10, height: 10, quality: 40 },
    { bytes: 1_500, width: 20, height: 20, quality: 100 },
  ])?.bytes, 1_500)
})

test('transparency checks read png and webp headers', async () => {
  const webp = new Uint8Array(21)
  webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58])
  assert.equal(webpMayContainTransparency(webp), false)
  webp[20] = 0x10
  assert.equal(webpMayContainTransparency(webp), true)
  const png = new Uint8Array(26)
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  png.set([0, 0, 0, 13], 8)
  png.set([0x49, 0x48, 0x44, 0x52], 12)
  png[25] = 6
  assert.equal(await imageMayContainTransparency(new Blob([png]), 'image/png'), true)
  png[25] = 2
  assert.equal(await imageMayContainTransparency(new Blob([png]), 'image/png'), false)
})

test('PNG transparency detection skips large chunks without reading the whole file', async () => {
  const bytes = new Uint8Array(150_000)
  const view = new DataView(bytes.buffer)
  const header = (offset: number, type: string, length: number) => {
    view.setUint32(offset, length)
    bytes.set(new TextEncoder().encode(type), offset + 4)
  }
  header(8, 'IHDR', 13)
  bytes[25] = 3
  header(33, 'iCCP', 100_000)
  class SlicedPng extends Blob {
    override arrayBuffer(): Promise<ArrayBuffer> { throw new Error('Unexpected whole-file read') }
  }
  for (const type of ['tRNS', 'IDAT']) {
    header(100_045, type, 10)
    assert.equal(await imageMayContainTransparency(new SlicedPng([bytes]), 'image/png'), type === 'tRNS')
  }
})
