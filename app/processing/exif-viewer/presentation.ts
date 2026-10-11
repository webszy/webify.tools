import { formatImageBytes } from '../image-compression/image'

export interface MetadataField { key: string, label: string, value: string }
export interface MetadataSection { id: string, title: string, fields: MetadataField[] }
export interface MetadataFileFacts { name: string, type: string, size: number, width: number, height: number }
export interface NormalizedMetadata {
  sections: MetadataSection[]
  allFields: MetadataField[]
  hasLocation: boolean
  hasMetadata: boolean
}

const MAX_TEXT = 4000
const MAX_ITEMS = 32

function cap(value: string): string {
  const cleaned = value.replaceAll('\0', '').trim()
  if (!cleaned) return ''
  return cleaned.length > MAX_TEXT ? `${cleaned.slice(0, MAX_TEXT)}…` : cleaned
}

function trimNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

function isBinary(value: unknown): boolean {
  return (typeof ArrayBuffer !== 'undefined' && (value instanceof ArrayBuffer || ArrayBuffer.isView(value)))
    || (typeof Blob !== 'undefined' && value instanceof Blob)
}

function formatText(value: string): string | null {
  const cleaned = cap(value)
  if (!cleaned) return null
  // EXIF datetimes have no timezone; do not invent one.
  const naive = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(cleaned)
  return naive ? `${naive[1]}-${naive[2]}-${naive[3]} ${naive[4]}` : cleaned
}

function formatValue(value: unknown, seen: WeakSet<object>, depth = 0): string | null {
  if (value == null || typeof value === 'function' || typeof value === 'symbol') return null
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null
  if (typeof value === 'string') return formatText(value)
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString()
  if (isBinary(value) || typeof value !== 'object' || seen.has(value) || depth > 4) return null
  seen.add(value)
  if (Array.isArray(value)) {
    if (value.length > MAX_ITEMS) return null
    const parts = value.map(item => formatValue(item, seen, depth + 1)).filter(item => item != null)
    seen.delete(value)
    return parts.length ? cap(parts.join(', ')) : null
  }
  if (![Object.prototype, null].includes(Object.getPrototypeOf(value))) return null
  const entries = Object.entries(value)
  if (entries.length > MAX_ITEMS) return null
  const parts = entries.flatMap(([key, item]) => {
    if (/thumb|makernote|previewimage|^_/i.test(key)) return []
    const formatted = formatValue(item, seen, depth + 1)
    return formatted ? [`${key}: ${formatted}`] : []
  })
  seen.delete(value)
  return parts.length ? cap(parts.join('; ')) : null
}

/** Human-readable text. Binary, functions, cycles, and huge values are dropped. */
export function formatMetadataValue(value: unknown): string | null {
  return formatValue(value, new WeakSet())
}

function formatExposure(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return null
    if (/\d\s*\/\s*\d|\bs\b|sec/i.test(text)) return text
    const numeric = Number(text)
    return Number.isFinite(numeric) ? formatExposure(numeric) : text
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  if (value >= 1) return `${trimNumber(value)} s`
  const reciprocal = Math.round(1 / value)
  return reciprocal > 0 && Math.abs(1 / value - reciprocal) <= (1 / value) * 1e-6 ? `1/${reciprocal} s` : `${value} s`
}

function formatAperture(value: unknown): string | null {
  if (typeof value === 'string' && /^f\//i.test(value.trim())) return value.trim()
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? `f/${trimNumber(numeric)}` : formatMetadataValue(value)
}

function formatGps(value: number): string | null {
  if (!Number.isFinite(value)) return null
  const rounded = Math.round(value * 1e6) / 1e6
  const [whole, fraction = ''] = Math.abs(rounded).toFixed(6).split('.')
  const trimmed = fraction.replace(/0+$/, '')
  return `${rounded < 0 ? '-' : ''}${trimmed ? `${whole}.${trimmed}` : whole}`
}

function coordinate(raw: Record<string, unknown>, axis: 'lat' | 'lng'): number | null {
  const direct = axis === 'lat' ? raw.latitude : raw.longitude
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct
  const dms = axis === 'lat' ? raw.GPSLatitude : raw.GPSLongitude
  const ref = axis === 'lat' ? raw.GPSLatitudeRef : raw.GPSLongitudeRef
  if (typeof dms === 'number' && Number.isFinite(dms)) return typeof ref === 'string' && /^[sw]/i.test(ref.trim()) ? -Math.abs(dms) : dms
  if (!Array.isArray(dms) || dms.length < 3 || dms.some(item => typeof item !== 'number' || !Number.isFinite(item))) return null
  const [degrees = 0, minutes = 0, seconds = 0] = dms as number[]
  const decimal = Math.abs(degrees) + minutes / 60 + seconds / 3600
  return typeof ref === 'string' && /^[sw]/i.test(ref.trim()) || !ref && degrees < 0 ? -decimal : decimal
}

function add(fields: MetadataField[], key: string, label: string, value: unknown, format: (value: unknown) => string | null = formatMetadataValue) {
  const text = value == null ? null : format(value)
  if (text) fields.push({ key, label, value: text })
}

function formatColor(value: unknown): string | null {
  if (value === 1 || value === '1') return 'sRGB'
  if (value === 65535 || value === '65535') return 'Uncalibrated'
  return formatMetadataValue(value)
}

function formatFocal(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return `${trimNumber(value)} mm`
  return formatMetadataValue(value)
}

function formatIso(value: unknown): string | null {
  const source = Array.isArray(value) ? value[0] : value
  if (typeof source === 'number' && Number.isFinite(source)) return String(Math.round(source))
  return formatMetadataValue(source)
}

/** Group parsed tags for display. Raw records are not mutated. */
export function normalizeMetadata(raw: Record<string, unknown>, fileFacts: MetadataFileFacts): NormalizedMetadata {
  const file: MetadataField[] = [
    { key: 'FileName', label: 'Name', value: fileFacts.name },
    { key: 'FileType', label: 'Type', value: fileFacts.type },
    { key: 'FileSize', label: 'Size', value: formatImageBytes(fileFacts.size) },
  ]
  if (fileFacts.width > 0 && fileFacts.height > 0) file.push({ key: 'Dimensions', label: 'Dimensions', value: `${fileFacts.width} × ${fileFacts.height}` })

  const image: MetadataField[] = []
  if (fileFacts.width > 0 && fileFacts.height > 0) {
    add(image, 'ImageWidth', 'Width', fileFacts.width, value => String(value))
    add(image, 'ImageHeight', 'Height', fileFacts.height, value => String(value))
  }
  add(image, 'Orientation', 'Orientation', raw.Orientation)
  add(image, 'ColorSpace', 'Color space', raw.ColorSpace, formatColor)
  add(image, 'BitDepth', 'Bit depth', raw.BitDepth)
  add(image, 'BitsPerSample', 'Bits per sample', raw.BitsPerSample)
  add(image, 'ColorType', 'Color type', raw.ColorType)
  const x = typeof raw.XResolution === 'number' ? raw.XResolution : null
  const y = typeof raw.YResolution === 'number' ? raw.YResolution : null
  if (x != null || y != null) {
    const unit = raw.ResolutionUnit === 2 || typeof raw.ResolutionUnit === 'string' && /inch/i.test(raw.ResolutionUnit) ? ' ppi'
      : raw.ResolutionUnit === 3 || typeof raw.ResolutionUnit === 'string' && /cm|centimet/i.test(raw.ResolutionUnit) ? ' px/cm' : ''
    const body = x != null && y != null && x !== y ? `${trimNumber(x)} × ${trimNumber(y)}` : trimNumber((x ?? y)!)
    image.push({ key: 'Resolution', label: 'Resolution', value: `${body}${unit}` })
  }

  const camera: MetadataField[] = []
  add(camera, 'Make', 'Camera make', raw.Make)
  add(camera, 'Model', 'Camera model', raw.Model)
  add(camera, 'LensMake', 'Lens make', raw.LensMake)
  add(camera, 'LensModel', 'Lens', raw.LensModel ?? raw.Lens)
  add(camera, 'Software', 'Software', raw.Software)

  const capture: MetadataField[] = []
  const dateText = (key: string, offsetKey: string) => {
    const date = formatMetadataValue(raw[key])
    const offset = raw[offsetKey]
    return date && typeof offset === 'string' && /^[+-]\d{2}:\d{2}$/.test(offset) && !/(?:Z|[+-]\d{2}:\d{2})$/.test(date) ? `${date} ${offset}` : date
  }
  add(capture, 'DateTimeOriginal', 'Date taken', dateText('DateTimeOriginal', 'OffsetTimeOriginal'))
  add(capture, 'CreateDate', 'Digitized', dateText('CreateDate', 'OffsetTimeDigitized'))
  add(capture, 'ModifyDate', 'Date modified', dateText('ModifyDate', 'OffsetTime'))
  add(capture, 'ExposureTime', 'Exposure time', raw.ExposureTime, formatExposure)
  const aperture = raw.FNumber ?? (typeof raw.ApertureValue === 'number' ? 2 ** (raw.ApertureValue / 2) : undefined)
  add(capture, 'FNumber', 'Aperture', aperture, formatAperture)
  add(capture, 'ISO', 'ISO', raw.ISO ?? raw.ISOSpeedRatings ?? raw.PhotographicSensitivity, formatIso)
  add(capture, 'FocalLength', 'Focal length', raw.FocalLength, formatFocal)
  add(capture, 'ExposureCompensation', 'Exposure bias', raw.ExposureCompensation ?? raw.ExposureBiasValue)
  add(capture, 'Flash', 'Flash', raw.Flash)
  add(capture, 'MeteringMode', 'Metering mode', raw.MeteringMode)
  add(capture, 'WhiteBalance', 'White balance', raw.WhiteBalance)

  const latitude = coordinate(raw, 'lat')
  const longitude = coordinate(raw, 'lng')
  const validCoordinates = latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
  const location: MetadataField[] = []
  if (validCoordinates) {
    add(location, 'latitude', 'Latitude', latitude, value => formatGps(value as number))
    add(location, 'longitude', 'Longitude', longitude, value => formatGps(value as number))
  }
  const altitudeRef = ArrayBuffer.isView(raw.GPSAltitudeRef) ? (raw.GPSAltitudeRef as Uint8Array)[0] : raw.GPSAltitudeRef
  const altitude = typeof raw.GPSAltitude === 'number' && altitudeRef === 1 ? -Math.abs(raw.GPSAltitude) : raw.GPSAltitude
  add(location, 'GPSAltitude', 'Altitude', altitude, value => typeof value === 'number' && Number.isFinite(value) ? `${trimNumber(value)} m` : formatMetadataValue(value))
  const directionRef = raw.GPSImgDirectionRef === 'T' ? ' (true north)' : raw.GPSImgDirectionRef === 'M' ? ' (magnetic north)' : ''
  add(location, 'GPSImgDirection', 'Direction', raw.GPSImgDirection, value => typeof value === 'number' && Number.isFinite(value) ? `${trimNumber(value)}°${directionRef}` : formatMetadataValue(value))

  const technical: MetadataField[] = []
  for (const key of ['Compression', 'PhotometricInterpretation', 'ExifVersion', 'ComponentsConfiguration', 'SensingMethod', 'FileSource', 'SceneType', 'CustomRendered']) {
    add(technical, key, key.replaceAll(/([a-z])([A-Z])/g, '$1 $2'), raw[key])
  }

  const other: MetadataField[] = []
  add(other, 'Artist', 'Artist', raw.Artist)
  add(other, 'Copyright', 'Copyright', raw.Copyright)
  add(other, 'ImageDescription', 'Description', raw.ImageDescription)
  add(other, 'UserComment', 'Comment', raw.UserComment ?? raw.Comment)

  const sections = [
    { id: 'file', title: 'File', fields: file },
    { id: 'image', title: 'Image', fields: image },
    { id: 'camera', title: 'Camera', fields: camera },
    { id: 'capture', title: 'Capture', fields: capture },
    { id: 'location', title: 'Location', fields: location },
    { id: 'technical', title: 'Technical', fields: technical },
    { id: 'other', title: 'Other metadata', fields: other },
  ].filter(section => section.fields.length > 0)

  const allFields: MetadataField[] = []
  for (const [key, value] of Object.entries(raw)) {
    if (/^(errors|xmp)$/i.test(key) || key.startsWith('_') || /thumb|makernote|previewimage/i.test(key)) continue
    if (typeof value === 'function' || isBinary(value)) continue
    const text = formatMetadataValue(value)
    if (text) allFields.push({ key, label: key, value: text })
  }

  const containerKeys = new Set(['ImageWidth', 'ImageHeight', 'BitDepth', 'ColorType', 'Compression', 'Filter', 'Interlace'])
  const hasLocation = allFields.some(field => /^(GPS|latitude$|longitude$)/.test(field.key))
  return { sections, allFields, hasLocation, hasMetadata: allFields.some(field => !containerKeys.has(field.key)) }
}
