import type { PrintLayoutItem, PrintLayoutRotation } from './print-layout'

export interface PrintPreviewImage {
  name: string
  previewUrl: string
}

/** Display conversion only: the layout item already describes the rotated box. */
export function getPrintImageDisplay(item: PrintLayoutItem) {
  const quarterTurn = item.rotation === 90 || item.rotation === 270
  const width = quarterTurn ? item.heightMm : item.widthMm
  const height = quarterTurn ? item.widthMm : item.heightMm
  return {
    x: -width / 2,
    y: -height / 2,
    width,
    height,
    // SVG's downward Y axis makes positive rotations clockwise, just like the engine.
    transform: `translate(${item.xMm + item.widthMm / 2} ${item.yMm + item.heightMm / 2}) rotate(${item.rotation})`,
  }
}

/** A final array index, retaining each image and its resources without mutation. */
export function movePrintImage<T extends { id: string }>(images: T[], id: string, toIndex: number): T[] {
  const fromIndex = images.findIndex(image => image.id === id)
  if (fromIndex < 0 || !Number.isInteger(toIndex) || toIndex < 0 || toIndex >= images.length || fromIndex === toIndex) return images
  const next = [...images]
  const [image] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, image!)
  return next
}

export function nextPrintRotation(rotation: PrintLayoutRotation): PrintLayoutRotation {
  return ((rotation + 90) % 360) as PrintLayoutRotation
}
