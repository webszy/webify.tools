const PROBE_EDGE = 8

/**
 * Cheap "did anything actually decode?" check.
 *
 * A video element that has not presented a frame draws nothing, which leaves
 * the scratch canvas fully transparent. A legitimately black frame is opaque,
 * so this never rejects valid dark content — it only catches empty captures.
 *
 * Shared by every tool that draws a video frame onto a canvas.
 */
export function createFrameProbe(): (video: CanvasImageSource) => boolean {
  const canvas = document.createElement('canvas')
  canvas.width = PROBE_EDGE
  canvas.height = PROBE_EDGE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return () => true
  return (video: CanvasImageSource) => {
    try {
      context.clearRect(0, 0, PROBE_EDGE, PROBE_EDGE)
      context.drawImage(video, 0, 0, PROBE_EDGE, PROBE_EDGE)
      const { data } = context.getImageData(0, 0, PROBE_EDGE, PROBE_EDGE)
      for (let index = 3; index < data.length; index += 4) {
        if (data[index] !== 0) return true
      }
      return false
    }
    catch {
      // A throwing probe (e.g. tainted canvas) must not fail a working capture.
      return true
    }
  }
}
