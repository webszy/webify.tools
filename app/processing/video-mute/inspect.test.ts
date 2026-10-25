import assert from 'node:assert/strict'
import test from 'node:test'
import { detectVideoContainer, formatVideoDuration } from './inspect'

function header(...bytes: number[]) {
  const buffer = new Uint8Array(16)
  buffer.set(bytes)
  return new Blob([buffer])
}

function brand(name: string) {
  const bytes = [...name].map(character => character.charCodeAt(0))
  return new Blob([new Uint8Array([0, 0, 0, 24, ...'ftyp'.split('').map(character => character.charCodeAt(0)), ...bytes, 0, 0, 0, 0])])
}

test('container detection reads file bytes instead of the file name', async () => {
  assert.equal(await detectVideoContainer(brand('isom')), 'MP4')
  assert.equal(await detectVideoContainer(brand('mp42')), 'MP4')
  assert.equal(await detectVideoContainer(brand('qt  ')), 'MOV')
  assert.equal(await detectVideoContainer(header(0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d)), 'WebM')
})

test('container detection reports unknown headers instead of guessing', async () => {
  assert.equal(await detectVideoContainer(header(0, 0, 0, 0)), undefined)
  assert.equal(await detectVideoContainer(new Blob([])), undefined)
  assert.equal(await detectVideoContainer(new Blob([new Uint8Array([0x66, 0x74, 0x79])])), undefined)
  assert.equal(await detectVideoContainer(header(0x1a, 0x45, 0xdf, 0xa3)), undefined, 'EBML magic alone is not WebM')
  const mkv = new TextEncoder().encode('matroska')
  assert.equal(await detectVideoContainer(new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x8b, 0x42, 0x82, 0x88, ...mkv])])), undefined)
})

test('duration uses minutes below an hour and hours above it', () => {
  assert.equal(formatVideoDuration(9.6), '0:10')
  assert.equal(formatVideoDuration(59.4), '0:59')
  assert.equal(formatVideoDuration(60), '1:00')
  assert.equal(formatVideoDuration(3599), '59:59')
  assert.equal(formatVideoDuration(3600), '1:00:00')
  assert.equal(formatVideoDuration(3725.4), '1:02:05')
})

test('duration is unavailable when the browser reports no usable value', () => {
  for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(formatVideoDuration(value), undefined)
  }
})
