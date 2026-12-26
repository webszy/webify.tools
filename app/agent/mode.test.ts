import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales } from '../config/locales'
import { tools } from '../data/tools'
import { resolveAgentMode } from './mode'
import { discoverable } from './registry'

const path = '/en/image-tools/compress-image'
const mode = (address: string) => resolveAgentMode(new URL(address, 'https://webify.tools'))

test('only six registered localized tools opt in, without relying on browser state', () => {
  for (const { code } of supportedLocales) {
    for (const tool of tools) {
      assert.equal(mode(`/${code}${tool.url}?mode=agent`), ['compress-image', 'resize-image', 'convert-image', 'merge-pdf', 'exif-viewer', 'video-trimmer'].includes(tool.id) ? 'agent' : 'normal')
    }
  }
  for (const invalid of ['/fr/image-tools/compress-image', '/image-tools/compress-image', path + '/child', '/en/mcp']) {
    assert.equal(mode(invalid + '?mode=agent'), 'normal')
  }
})

test('require one decoded, case-sensitive mode parameter regardless of order or fragment', () => {
  for (const suffix of ['', '#?mode=agent', '?mode', '?mode=', '?mode=normal', '?mode=Agent', '?mode=agent+',
    '?mode=agent&mode=agent', '?mode=agent&mode=', '?mode&mode=agent', '?mode=other&mode=agent',
    '?mode=agent&m%6Fde=other', '?mode[]=agent', '?MODE=agent', '?mode=agent%26mode%3Dagent']) {
    assert.equal(mode(path + suffix), 'normal', suffix)
  }
  for (const suffix of ['?mode=agent', '?x=1&mode=agent&x=2#mode=other', '?m%6Fde=%61gent']) {
    assert.equal(mode(path + suffix), 'agent', suffix)
  }
})

test('compatibility is an explicit publication gate for both discovery and direct lookup', () => {
  for (const local of [true, false]) {
    assert.equal(discoverable('implemented', local), false)
    assert.equal(discoverable('disabled', local), false)
    assert.equal(discoverable('locally_verified', local), local)
    assert.equal(discoverable('production_verified', local), true)
  }
})
