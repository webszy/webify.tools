import { REDACTION_LIMITS as limits, RedactionError } from '../validation'

/** Bound OLE chains before legacy parsers allocate or chase attacker-owned links. */
export function preflightCompound(bytes: Uint8Array): void {
  const fail = () => { throw new RedactionError('unsafeOffice') }
  try {
    if (bytes.length < 512 || bytes.length > limits.fileBytes || ![0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((value, index) => bytes[index] === value)) return fail()
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const version = view.getUint16(26, true), shift = view.getUint16(30, true)
    if (!((version === 3 && shift === 9) || (version === 4 && shift === 12)) || view.getUint16(32, true) !== 6 || view.getUint32(56, true) !== 4096) return fail()
    const sectorSize = 2 ** shift, count = bytes.length / sectorSize - 1
    if (!Number.isSafeInteger(count) || count < 1) return fail()
    const valid = (id: number) => Number.isSafeInteger(id) && id >= 0 && id < count
    const sectorOffset = (id: number) => { if (!valid(id)) return fail(); return (id + 1) * sectorSize }
    const fatCount = view.getUint32(44, true), difCount = view.getUint32(72, true)
    if (!fatCount || fatCount > count || difCount > count) return fail()
    const fat: number[] = [], dif = new Set<number>(), fatSeen = new Set<number>()
    const addFat = (id: number) => {
      if (id === -1) return
      if (!valid(id) || fatSeen.has(id) || fat.length >= fatCount) return fail()
      fatSeen.add(id); fat.push(id)
    }
    for (let i = 0; i < 109; i++) addFat(view.getInt32(76 + i * 4, true))
    let nextDif = view.getInt32(68, true)
    for (let i = 0; i < difCount; i++) {
      if (!valid(nextDif) || dif.has(nextDif) || fatSeen.has(nextDif)) return fail()
      dif.add(nextDif)
      const offset = sectorOffset(nextDif)
      for (let j = 0; j < sectorSize / 4 - 1; j++) addFat(view.getInt32(offset + j * 4, true))
      nextDif = view.getInt32(offset + sectorSize - 4, true)
    }
    if (fat.length !== fatCount || ![-1, -2].includes(nextDif) || [...dif].some(id => fatSeen.has(id))) return fail()
    const links = new Int32Array(count), incoming = new Uint8Array(count)
    for (let id = 0; id < count; id++) {
      const table = fat[Math.floor(id / (sectorSize / 4))]
      if (table === undefined) return fail()
      const next = view.getInt32(sectorOffset(table) + id % (sectorSize / 4) * 4, true)
      if (next >= 0) { if (!valid(next) || ++incoming[next]! > 1) return fail() }
      else if (![-1, -2, -3, -4].includes(next)) return fail()
      links[id] = next
    }
    const visited = new Uint8Array(count), lengths = new Uint32Array(count)
    for (let id = 0; id < count; id++) {
      if (visited[id]) continue
      const path: number[] = []
      let cursor = id
      while (cursor >= 0 && !visited[cursor]) { visited[cursor] = 1; path.push(cursor); cursor = links[cursor]! }
      if (cursor >= 0 && visited[cursor] === 1) return fail()
      let length = cursor < 0 ? 0 : lengths[cursor]!
      while (path.length) { const current = path.pop()!; lengths[current] = ++length; visited[current] = 2 }
    }
    const directoryStart = view.getInt32(48, true)
    if (!valid(directoryStart)) return fail()
    // CFB materializes sector-chain suffixes. Bound that work even for a valid
    // but deliberately reverse-ordered chain that would amplify memory usage.
    visited.fill(0)
    let copyBytes = 0
    for (let i = 0; i < count; i++) {
      let cursor = (i + directoryStart) % count
      if (visited[cursor]) continue
      copyBytes += lengths[cursor]! * sectorSize
      if (copyBytes > limits.zipTotalBytes) return fail()
      while (cursor >= 0 && !visited[cursor]) { visited[cursor] = 1; cursor = links[cursor]! }
    }
    function chain(start: number): number[] {
      const result: number[] = []
      let cursor = start
      while (cursor >= 0) { if (!valid(cursor)) return fail(); result.push(cursor); cursor = links[cursor]! }
      if (cursor !== -2) return fail()
      return result
    }
    const directory = chain(directoryStart)
    if (directory.length * sectorSize / 128 > limits.zipEntries) return fail()
    const entries: Array<{ type: number, children: number[], start: number, size: number }> = []
    let total = 0
    for (const sector of directory) for (let i = 0; i < sectorSize; i += 128) {
      const offset = sectorOffset(sector) + i, type = bytes[offset + 66]!
      const size = view.getUint32(offset + 120, true), high = view.getUint32(offset + 124, true)
      if (type && (![1, 2, 5].includes(type) || high || size > limits.fileBytes || (total += size) > limits.zipTotalBytes)) return fail()
      entries.push({ type, children: [68, 72, 76].map(field => view.getInt32(offset + field, true)), start: view.getInt32(offset + 116, true), size })
    }
    if (entries[0]?.type !== 5) return fail()
    const colors = new Uint8Array(entries.length), parents = new Uint8Array(entries.length)
    function tree(index: number, depth: number) {
      if (depth > limits.xmlDepth || colors[index] === 1 || !entries[index]?.type) return fail()
      if (colors[index] === 2) return
      colors[index] = 1
      for (const child of entries[index]!.children) {
        if (child === -1) continue
        if (child <= 0 || child >= entries.length || ++parents[child]! > 1) return fail()
        tree(child, depth + 1)
      }
      colors[index] = 2
    }
    for (let i = 0; i < entries.length; i++) if (entries[i]!.type && !colors[i]) tree(i, 0)
    const root = entries[0]!, miniStart = view.getInt32(60, true), miniCount = view.getUint32(64, true)
    if (miniCount > count) return fail()
    const miniSectors = miniCount ? chain(miniStart) : []
    if (miniSectors.length !== miniCount) return fail()
    const miniUsed = new Set<number>()
    for (const entry of entries) {
      if (!entry.type || !entry.size) continue
      if (entry.type === 5 || entry.size >= 4096) {
        if (chain(entry.start).length * sectorSize < entry.size) return fail()
      }
      else if (entry.type === 2) {
        let cursor = entry.start, remaining = entry.size
        while (remaining > 0) {
          const table = miniSectors[Math.floor(cursor * 4 / sectorSize)]
          if (cursor < 0 || cursor * 64 >= root.size || table === undefined || miniUsed.has(cursor)) return fail()
          miniUsed.add(cursor)
          cursor = view.getInt32(sectorOffset(table) + cursor * 4 % sectorSize, true)
          remaining -= 64
        }
        if (cursor !== -2) return fail()
      }
    }
  }
  catch (cause) { if (cause instanceof RedactionError) throw cause; return fail() }
}
