import exifr from 'exifr'

/** Keep only the display orientation; do not copy GPS, thumbnails or other EXIF. */
export async function jpegOrientation(bytes: Uint8Array): Promise<number> {
  try {
    const value = await exifr.orientation(bytes)
    return value && Number.isInteger(value) && value >= 1 && value <= 8 ? value : 1
  }
  catch { return 1 }
}

export function retainJpegOrientation(bytes: Uint8Array, value: number): Uint8Array {
  if (value === 1) return bytes
  // APP1 containing a little-endian TIFF IFD with just Orientation (SHORT).
  const tag = new Uint8Array([
    0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0,
    73, 73, 42, 0, 8, 0, 0, 0, 1, 0,
    18, 1, 3, 0, 1, 0, 0, 0, value, 0, 0, 0, 0, 0, 0, 0,
  ])
  const output = new Uint8Array(bytes.length + tag.length)
  output.set(bytes.subarray(0, 2))
  output.set(tag, 2)
  output.set(bytes.subarray(2), 2 + tag.length)
  return output
}
