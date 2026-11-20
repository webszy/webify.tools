import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { adbExecutable, buildPackageScript, connectionCommand, parseAdbPort, parseIpAddress, type AdbSettings } from './adb'
import { classifyPackage, packageRoles } from './package-catalog'
import { isPackageName, maxPackageCount, maxPackageListLength, parsePackageList } from './package-list'

const windows = { system: 'windows', location: 'folder' } as const
const macos = { system: 'macos', location: 'folder' } as const
const linux = { system: 'linux', location: 'folder' } as const
const approved = { high: true, unknown: true }

test('uses native ADB executable syntax for each computer system and location', () => {
  assert.equal(`${adbExecutable(windows)} version`, '.\\adb.exe version')
  assert.equal(`${adbExecutable(macos)} version`, './adb version')
  assert.equal(`${adbExecutable(linux)} version`, './adb version')
  for (const settings of [windows, macos, linux]) {
    assert.equal(`${adbExecutable({ ...settings, location: 'path' })} version`, 'adb version')
  }
  assert.throws(() => adbExecutable({ ...windows, location: 'adb & echo test' } as unknown as AdbSettings), /location/)
  assert.throws(() => adbExecutable({ ...windows, system: 'unrecognized' } as unknown as AdbSettings), /system/)
})

test('builds separate commands for pairing, connecting and legacy TCP with validated endpoints', () => {
  assert.equal(connectionCommand(windows, 'pair', ' 192.168.1.40 ', '38729'), '.\\adb.exe pair 192.168.1.40:38729')
  assert.equal(connectionCommand(windows, 'connect', '192.168.1.40', '33491'), '.\\adb.exe connect 192.168.1.40:33491')
  assert.equal(connectionCommand(macos, 'connect', '192.168.1.40', '5555'), './adb connect 192.168.1.40:5555')
  assert.equal(connectionCommand(linux, 'connect', '2001:0DB8:0::2', '00555'), './adb connect "[2001:db8::2]:555"')
  assert.equal(connectionCommand(windows, 'pair', '[2001:db8::2]', '12345'), '.\\adb.exe pair "[2001:db8::2]:12345"')
  assert.equal(parseIpAddress('::ffff:192.0.2.5'), '[::ffff:c000:205]')
  assert.equal(parseAdbPort('1'), 1)
  assert.equal(parseAdbPort('65535'), 65_535)
})

test('rejects malformed and shell-significant addresses and ports', () => {
  for (const address of [
    '', '256.1.2.3', '192.168.1', '192.168.01.40', '0x7f.0.0.1', 'tv.local', '192.168.1.40:5555',
    '192.168.1.40\r\n5555', '192.168.1.40 & echo test', '192.168.1.40$(echo test)', '[::1]:55',
    '[::1\n]', '::gg', ':::1', 'fe80::1%en0', 'https://192.168.1.40', 'user@192.168.1.40',
  ]) {
    assert.equal(parseIpAddress(address), undefined, JSON.stringify(address))
    assert.equal(connectionCommand(windows, 'connect', address, '5555'), undefined)
  }
  for (const port of ['0', '-1', '+42', '65536', '1.0', '5e3', '123456', '55 55', '5555&echo', '５５５５', '5555\n1234']) {
    assert.equal(parseAdbPort(port), undefined, port)
    assert.equal(connectionCommand(linux, 'pair', '192.168.1.40', port), undefined)
  }
})

test('parses pm output, keeps the first occurrence and reports invalid and unrelated lines', () => {
  const parsed = parsePackageList([
    '\uFEFF  package: android ', '  package:com.google.android.youtube.tv  ', '  ', 'package:com.google.android.youtube.tv',
    'List of devices attached', 'package:com..bad', 'package:/data/app/base.apk=com.example.app', 'package: com.vendor.Television_2', 'package:',
    'package:com.bad;echo', 'package:com.google.android.katniss',
  ].join('\r\n'))
  assert.deepEqual(parsed, {
    status: 'parsed',
    result: {
      packages: [
        { name: 'android', risk: 'critical', role: 'framework' },
        { name: 'com.google.android.youtube.tv', risk: 'low', role: 'streaming' },
        { name: 'com.vendor.Television_2', risk: 'unknown' },
        { name: 'com.google.android.katniss', risk: 'caution', role: 'voiceSearch' },
      ],
      duplicates: 1,
      ignored: 1,
      invalid: 4,
      invalidLines: [6, 7, 9, 10],
    },
  })
  const invalid = parsePackageList('package:com..bad\n'.repeat(10))
  assert.equal(invalid.status, 'parsed')
  assert.equal(invalid.result.packages.length, 0)
  assert.equal(invalid.result.invalid, 10)
  assert.deepEqual(invalid.result.invalidLines, [1, 2, 3, 4, 5, 6, 7, 8])
})

test('rejects lists above either documented limit without returning partial results', () => {
  assert.deepEqual(parsePackageList(' '.repeat(maxPackageListLength + 1)), { status: 'textLimit' })
  const lines = Array.from({ length: maxPackageCount + 1 }, (_, index) => `package:com.example.app${index}`)
  assert.equal(parsePackageList(lines.slice(1).join('\n')).status, 'parsed')
  assert.deepEqual(parsePackageList(lines.join('\n')), { status: 'packageLimit' })
})

test('classifies exact verified IDs and protects known startup, networking, input and package management components', () => {
  const rows = Object.values(packageRoles).flatMap(({ names }) => [...names])
  assert.equal(new Set(rows).size, rows.length)
  assert.ok(rows.every(isPackageName))
  for (const name of ['com.example.safe.advertising', 'com.android.systemui.vendor', 'com.example.youtube', 'COM.GOOGLE.ANDROID.YOUTUBE.TV']) {
    assert.deepEqual(classifyPackage(name), { name, risk: 'unknown' })
  }
  for (const name of rows.filter(name => classifyPackage(name).risk === 'critical')) {
    assert.throws(() => buildPackageScript('disable', [name], windows, approved), /Protected package/)
    assert.throws(() => buildPackageScript('restore', [name], linux), /Protected package/)
  }
  assert.equal(classifyPackage('com.google.android.gms').risk, 'high')
  assert.equal(classifyPackage('com.google.android.apps.mediashell').risk, 'caution')
})

test('requires independent approval for high risk and Unknown packages before building the disable script', () => {
  const packages = ['com.google.android.gms', 'com.vendor.unlisted']
  assert.throws(() => buildPackageScript('disable', packages, windows, { high: true, unknown: false }), /Unconfirmed/)
  assert.throws(() => buildPackageScript('disable', packages, windows, { high: false, unknown: true }), /Unconfirmed/)
  assert.doesNotThrow(() => buildPackageScript('restore', packages, windows))
  assert.doesNotThrow(() => buildPackageScript('disable', packages, windows, approved))
})

test('builds matching ordered package operations and native script line endings', () => {
  const packages = ['com.google.android.youtube.tv', 'com.netflix.ninja', 'com.google.android.youtube.tv']
  for (const settings of [windows, macos, linux, { ...windows, location: 'path' } as const]) {
    const extension = settings.system === 'windows' ? 'bat' : 'sh'
    const disable = buildPackageScript('disable', packages, settings)
    const restore = buildPackageScript('restore', packages, settings)
    assert.equal(disable.filename, `android-tv-disable.${extension}`)
    assert.equal(restore.filename, `android-tv-restore.${extension}`)
    const packageCommands = (content: string) => content.split(/\r?\n/).filter(line => line.includes(' shell pm '))
    assert.deepEqual(packageCommands(disable.content), packages.slice(0, 2).map(name => `${adbExecutable(settings)} shell pm disable-user --user 0 ${name}`))
    assert.deepEqual(packageCommands(restore.content).map(line => line.replace(' || status=1', '')), packages.slice(0, 2).map(name => `${adbExecutable(settings)} shell pm enable --user 0 ${name}`))
    assert.equal(disable.content.includes('\r\n'), extension === 'bat')
    assert.equal(restore.content.includes('\r\n'), extension === 'bat')
    assert.doesNotMatch(disable.content + restore.content, /\b(?:uninstall|root|remount|rm)\b/)
  }
})

test('rejects invalid package input at the script boundary, even with risk approval', () => {
  const names = [
    '', 'com..bad', 'com.bad.', 'com.0bad', 'com.bad-name', 'com.bad/other', 'com.bad\u0000', 'com.bad\n', ' com.bad',
    'com.bad\r\ncom.other', 'com.bad & echo test', 'com.bad;%PATH%', 'com.bad|echo', 'com.bad$(echo test)', 'com.bad"test',
    'com.example.\u03b1', 'com.' + 'a'.repeat(252),
  ]
  for (const name of names) {
    assert.equal(isPackageName(name), false, JSON.stringify(name))
    assert.throws(() => buildPackageScript('disable', ['com.netflix.ninja', name], windows, approved), /Invalid package name/)
    assert.throws(() => buildPackageScript('restore', [name], linux), /Invalid package name/)
  }
  assert.throws(() => buildPackageScript('restore', [], windows), /Invalid package count/)
})

test('POSIX disable stops on an ADB error while restore attempts the full batch', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'webify-tv-adb-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'adb'), '#!/bin/sh\nprintf "%s\\n" "$*"\ncase "$*" in *com.netflix.ninja) exit 7;; esac\n', { mode: 0o700 })
  const packages = ['com.netflix.ninja', 'com.google.android.youtube.tv']
  const disable = buildPackageScript('disable', packages, linux).content
  const restore = buildPackageScript('restore', packages, linux).content
  const disabled = spawnSync('sh', { cwd: directory, input: disable, encoding: 'utf8' })
  const restored = spawnSync('sh', { cwd: directory, input: restore, encoding: 'utf8' })
  assert.equal(disabled.status, 7)
  assert.equal(disabled.stdout, 'shell pm disable-user --user 0 com.netflix.ninja\n')
  assert.equal(restored.status, 1)
  assert.equal(restored.stdout, 'shell pm enable --user 0 com.netflix.ninja\nshell pm enable --user 0 com.google.android.youtube.tv\n')
})
