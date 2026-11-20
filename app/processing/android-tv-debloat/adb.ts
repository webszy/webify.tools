import { classifyPackage } from './package-catalog'
import { isPackageName, maxPackageCount } from './package-list'

export const computerSystems = ['windows', 'macos', 'linux'] as const
export type ComputerSystem = typeof computerSystems[number]
export type AdbLocation = 'folder' | 'path'

export interface AdbSettings {
  system: ComputerSystem
  location: AdbLocation
}

export function adbExecutable({ system, location }: AdbSettings): string {
  if (!computerSystems.includes(system)) throw new TypeError('Unsupported computer system')
  if (location === 'path') return 'adb'
  if (location === 'folder') return system === 'windows' ? '.\\adb.exe' : './adb'
  throw new TypeError('Unsupported ADB location')
}

export function parseIpAddress(input: string): string | undefined {
  const address = input.trim()
  if (address.length > 47) return
  if (/^(?:0|[1-9][0-9]{0,2})(?:\.(?:0|[1-9][0-9]{0,2})){3}$/.test(address)
    && address.split('.').every(octet => Number(octet) <= 255)) {
    return address
  }

  const literal = address.startsWith('[') && address.endsWith(']') ? address.slice(1, -1) : address
  if (!literal.includes(':') || /[^0-9A-Fa-f:.]/.test(literal)) return
  try {
    return new URL(`http://[${literal}]/`).hostname
  }
  catch {
    return undefined
  }
}

export function parseAdbPort(input: string): number | undefined {
  const text = input.trim()
  if (!/^[0-9]{1,5}$/.test(text)) return
  const port = Number(text)
  if (port > 0 && port <= 65_535) return port
}

export function connectionCommand(settings: AdbSettings, action: 'pair' | 'connect', address: string, port: string): string | undefined {
  if (action !== 'pair' && action !== 'connect') throw new TypeError('Unsupported connection command')
  const host = parseIpAddress(address)
  const targetPort = parseAdbPort(port)
  if (!host || targetPort === undefined) return
  const endpoint = `${host}:${targetPort}`
  return `${adbExecutable(settings)} ${action} ${host.startsWith('[') ? `"${endpoint}"` : endpoint}`
}

export type ScriptOperation = 'disable' | 'restore'
export interface DisableApproval { high: boolean, unknown: boolean }
export interface PackageScript { filename: string, content: string }

export function buildPackageScript(
  operation: ScriptOperation,
  packages: readonly string[],
  settings: AdbSettings,
  approval?: DisableApproval,
): PackageScript {
  if (operation !== 'disable' && operation !== 'restore') throw new TypeError('Unsupported package operation')
  if (!packages.length || packages.length > maxPackageCount) throw new RangeError('Invalid package count')

  const disabling = operation === 'disable'
  const executable = adbExecutable(settings)
  const verb = disabling ? 'disable-user' : 'enable'
  const commands = Array.from(new Set(packages), (name) => {
    if (!isPackageName(name)) throw new TypeError('Invalid package name')
    const { risk } = classifyPackage(name)
    if (risk === 'critical') throw new TypeError('Protected package')
    if (disabling && ((risk === 'high' && approval?.high !== true) || (risk === 'unknown' && approval?.unknown !== true))) {
      throw new TypeError('Unconfirmed package risk')
    }
    return `${executable} shell pm ${verb} --user 0 ${name}`
  })

  if (settings.system === 'windows') {
    const lines = ['@echo off', 'setlocal']
    if (!disabling) lines.push('set "failed=0"')
    for (const command of commands) {
      lines.push(command, disabling ? 'if errorlevel 1 exit /b 1' : 'if errorlevel 1 set "failed=1"')
    }
    lines.push(disabling ? 'exit /b 0' : 'exit /b %failed%', '')
    return { filename: `android-tv-${operation}.bat`, content: lines.join('\r\n') }
  }

  const lines = disabling
    ? ['#!/bin/sh', 'set -e', ...commands]
    : ['#!/bin/sh', 'status=0', ...commands.map(command => `${command} || status=1`), 'exit "$status"']
  return { filename: `android-tv-${operation}.sh`, content: `${lines.join('\n')}\n` }
}
