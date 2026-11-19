interface DockGlassTile {
  column: number
  row: number
  href: string
}

interface DockGlassMap {
  tileSize: number
  scale: number
  tiles: DockGlassTile[]
}

const maps = new Map<string, Promise<DockGlassMap>>()

async function buildDockGlassMap(radius: number, rim: number): Promise<DockGlassMap> {
  const tileSize = Math.ceil(Math.max(radius, rim))
  const size = tileSize * 2 + 1
  const halfSize = size / 2
  const straightHalfSize = halfSize - radius
  const maxOffset = 1.1 * rim
  const scale = maxOffset * 2
  const source = document.createElement('canvas')
  source.width = source.height = size
  const tile = document.createElement('canvas')
  const sourceContext = source.getContext('2d', { willReadFrequently: true })
  const tileContext = tile.getContext('2d')
  if (!sourceContext || !tileContext) throw new Error('Canvas rendering unavailable')
  const image = sourceContext.createImageData(size, size)

  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const deltaX = column + .5 - halfSize
      const deltaY = row + .5 - halfSize
      const edgeX = Math.abs(deltaX) - straightHalfSize
      const edgeY = Math.abs(deltaY) - straightHalfSize
      const cornerX = Math.max(0, edgeX)
      const cornerY = Math.max(0, edgeY)
      const cornerDistance = Math.hypot(cornerX, cornerY)
      const distance = Math.max(0, radius - (cornerDistance || Math.max(edgeX, edgeY)))
      const falloff = Math.max(0, 1 - distance / rim) ** 2.6
      const normalX = cornerDistance ? cornerX / cornerDistance : Number(edgeX > edgeY)
      const normalY = cornerDistance ? cornerY / cornerDistance : Number(edgeY >= edgeX)
      const index = (row * size + column) * 4
      image.data[index] = 127.5 - Math.sign(deltaX) * normalX * falloff * 127.5
      image.data[index + 1] = 127.5 - Math.sign(deltaY) * normalY * falloff * 127.5
      image.data[index + 2] = 128
      image.data[index + 3] = 255
    }
  }
  sourceContext.putImageData(image, 0, 0)

  const offsets = [0, tileSize, tileSize + 1]
  const lengths = [tileSize, 1, tileSize]
  const tiles: DockGlassTile[] = []
  for (const [row, top] of offsets.entries()) {
    for (const [column, left] of offsets.entries()) {
      if (row === 1 && column === 1) continue
      tile.width = lengths[column]!
      tile.height = lengths[row]!
      tileContext.putImageData(sourceContext.getImageData(left, top, tile.width, tile.height), 0, 0)
      tiles.push({ row, column, href: tile.toDataURL() })
    }
  }
  await Promise.all(tiles.map(({ href }) => {
    const image = new Image()
    image.src = href
    return image.decode()
  }))
  return { tileSize, scale, tiles }
}

export function getDockGlassMap(radius: number, rim: number) {
  const key = `${radius}:${rim}`
  const cached = maps.get(key)
  if (cached) return cached
  const map = buildDockGlassMap(radius, rim).catch((error: unknown) => {
    maps.delete(key)
    throw error
  })
  maps.set(key, map)
  return map
}
