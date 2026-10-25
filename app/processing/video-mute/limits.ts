/** Conservative product caps, not the theoretical FFmpeg.wasm ceiling. */
export const DESKTOP_VIDEO_BYTE_LIMIT = 100 * 1024 * 1024
export const MOBILE_VIDEO_BYTE_LIMIT = 50 * 1024 * 1024

export interface DeviceHints {
  /** `navigator.deviceMemory` in gibibytes, when the browser exposes it. */
  deviceMemory?: number
  /** Structured client hint. This is not a User-Agent string parse. */
  mobile?: boolean
  /** Coarse pointer and a narrow viewport, used only as a supporting signal. */
  coarseSmallScreen?: boolean
}

/**
 * Desktop browsers that identify themselves and report more than 4 GiB get the
 * larger cap. Phones, low-memory devices, and anything unrecognized stay on
 * the smaller cap. Safari desktop usually lands on the smaller cap because it
 * exposes neither hint.
 */
export function videoByteLimit(hints: DeviceHints): number {
  if (hints.mobile === true || hints.coarseSmallScreen) return MOBILE_VIDEO_BYTE_LIMIT
  if (typeof hints.deviceMemory === 'number' && Number.isFinite(hints.deviceMemory)) {
    return hints.deviceMemory <= 4 ? MOBILE_VIDEO_BYTE_LIMIT : DESKTOP_VIDEO_BYTE_LIMIT
  }
  if (hints.mobile === false) return DESKTOP_VIDEO_BYTE_LIMIT
  return MOBILE_VIDEO_BYTE_LIMIT
}

export function readDeviceHints(): DeviceHints {
  if (typeof navigator === 'undefined') return {}
  const nav = navigator as Navigator & { deviceMemory?: number, userAgentData?: { mobile?: boolean } }
  const coarseSmallScreen = typeof matchMedia === 'function'
    && matchMedia('(pointer: coarse) and (max-width: 767px)').matches
  return {
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    mobile: typeof nav.userAgentData?.mobile === 'boolean' ? nav.userAgentData.mobile : undefined,
    coarseSmallScreen,
  }
}
