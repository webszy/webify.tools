/* MediaPipe 0.10.21 loads WASM with importScripts in Workers. This is a classic worker. */
const wasmPath = '/wasm/mediapipe/0.10.21'
const modelPath = '/models/face-detector/1/blaze_face_short_range.tflite'
const pending = new Map()
let detector

async function openDetector() {
  if (!detector) {
    detector = (async () => {
      if (typeof OffscreenCanvas === 'undefined') throw new Error('worker')
      const canvas = new OffscreenCanvas(1, 1)
      if (!canvas.getContext('webgl2')) throw new Error('worker')
      const { FaceDetector, FilesetResolver } = await import(`${wasmPath}/vision_bundle.mjs`)
      const fileset = await FilesetResolver.forVisionTasks(wasmPath)
      return FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
        canvas,
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.45,
      })
    })().catch((error) => {
      detector = undefined
      throw error
    })
  }
  return detector
}

self.addEventListener('message', async ({ data }) => {
  const { type, jobId, payload } = data
  if (type === 'cancel') {
    pending.get(jobId)?.close()
    pending.delete(jobId)
    return
  }
  if (type !== 'process') return
  const bitmap = payload.bitmap
  pending.set(jobId, bitmap)
  let stage = 'model'
  try {
    self.postMessage({ type: 'progress', jobId, progress: { value: 0, stage } })
    const model = await openDetector()
    if (!pending.has(jobId)) return
    stage = 'detection'
    self.postMessage({ type: 'progress', jobId, progress: { value: 0.5, stage } })
    const boxes = model.detect(bitmap).detections.flatMap(item => item.boundingBox ? [item.boundingBox] : [])
    self.postMessage({ type: 'result', jobId, result: boxes })
  }
  catch (error) {
    if (pending.has(jobId)) {
      const unavailable = error instanceof Error && /worker|webgl|gl context/i.test(error.message)
      self.postMessage({ type: 'error', jobId, error: { code: unavailable ? 'worker-error' : 'processing-failed', message: stage } })
    }
  }
  finally {
    pending.get(jobId)?.close()
    pending.delete(jobId)
  }
})
