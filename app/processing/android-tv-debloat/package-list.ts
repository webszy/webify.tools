import { classifyPackage, type ReviewedPackage } from './package-catalog'

export const maxPackageListLength = 256_000
export const maxPackageCount = 2_000
const maxPackageNameLength = 255
const packageNamePattern = /^(?:android|[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+)$/

export function isPackageName(name: string): boolean {
  return name.length <= maxPackageNameLength && packageNamePattern.exec(name)?.[0] === name
}

export interface ParsedPackageList {
  packages: ReviewedPackage[]
  duplicates: number
  ignored: number
  invalid: number
  invalidLines: number[]
}

export type PackageListResult =
  | { status: 'parsed', result: ParsedPackageList }
  | { status: 'textLimit' | 'packageLimit' }

export function parsePackageList(text: string): PackageListResult {
  if (text.length > maxPackageListLength) return { status: 'textLimit' }

  const names = new Set<string>()
  const result: ParsedPackageList = { packages: [], duplicates: 0, ignored: 0, invalid: 0, invalidLines: [] }
  const lines = text.split(/\r\n?|\n/)
  for (const [index, line] of lines.entries()) {
    const entry = line.trim()
    if (!entry) continue
    if (!entry.startsWith('package:')) {
      result.ignored++
      continue
    }

    const name = entry.slice('package:'.length).trim()
    if (!isPackageName(name)) {
      result.invalid++
      if (result.invalidLines.length < 8) result.invalidLines.push(index + 1)
    }
    else if (names.has(name)) {
      result.duplicates++
    }
    else {
      if (names.size === maxPackageCount) return { status: 'packageLimit' }
      names.add(name)
      result.packages.push(classifyPackage(name))
    }
  }

  return { status: 'parsed', result }
}
