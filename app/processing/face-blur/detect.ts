import type { BoundingBox, FaceDetector } from '@mediapipe/tasks-vision'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { NormalizedRect } from '../screenshot-redactor/geometry'
import { WorkerClient } from '../worker-client'
import { type FaceBlurImage, scaledSize } from './image'

const wasmPath = '/wasm/mediapipe/0.10.21'
const modelPath = '/models/face-detector/1/blaze_face_short_range.tflite'
const detectionLimit = 768
export type DetectionStage = 'model' | 'detection'

/** Map detector pixels to the oriented source and leave margin around detected faces. */
export function normalizeFaceBox(box: BoundingBox, width: number, height: number): NormalizedRect | undefined {
  const { originX, originY } = box
  if (![originX, originY, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0) return
  if (originX >= width || originY >= height || originX + box.width <= 0 || originY + box.height <= 0) return
  const paddingX = box.width * 0.16
  const paddingY = box.height * 0.2
  const x = Math.max(0, originX - paddingX) / width
  const y = Math.max(0, originY - paddingY) / height
  const right = Math.min(width, originX + box.width + paddingX) / width
  const bottom = Math.min(height, originY + box.height + paddingY) / height
  return { x, y, width: right - x, height: bottom - y }
}

export class FaceDetectionSession {
  private worker?: WorkerClient<{ bitmap: ImageBitmap }, BoundingBox[]>
  private useWorker = true
  private model?: Promise<FaceDetector>
  private mainCanvas?: HTMLCanvasElement
  private disposed = false

  async detect(source: FaceBlurImage, signal: AbortSignal, onStage: (stage: DetectionStage) => void) {
    throwIfProcessingAborted(signal)
    const canvas = document.createElement('canvas')
    const { width, height } = scaledSize(source.width, source.height, detectionLimit)
    canvas.width = width
    canvas.height = height
    try {
      const context = canvas.getContext('2d')
      if (!context) throw new ProcessingError('processing-failed', 'detection')
      context.drawImage(source.image, 0, 0, width, height)
      const boxes = await this.detectBoxes(canvas, signal, onStage)
      throwIfProcessingAborted(signal)
      return boxes.map(box => normalizeFaceBox(box, width, height)).filter(box => box !== undefined)
    }
    finally {
      canvas.width = canvas.height = 0
    }
  }

  private async detectBoxes(canvas: HTMLCanvasElement, signal: AbortSignal, onStage: (stage: DetectionStage) => void) {
    if (this.useWorker && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
      let bitmap: ImageBitmap | undefined
      const timeout = new AbortController()
      const wait = setTimeout(() => timeout.abort(), 45_000)
      try {
        const worker = this.worker ??= new WorkerClient(new Worker('/face-blur-worker.js'))
        bitmap = await createImageBitmap(canvas)
        throwIfProcessingAborted(signal)
        return await worker.run({ bitmap }, {
          signal: AbortSignal.any([signal, timeout.signal]),
          transfer: [bitmap],
          onProgress: ({ stage }) => onStage(stage === 'detection' ? 'detection' : 'model'),
        })
      }
      catch (error) {
        throwIfProcessingAborted(signal)
        if (timeout.signal.aborted) {
          this.worker?.dispose()
          this.worker = undefined
          throw new ProcessingError('processing-failed', 'model')
        }
        if (error instanceof ProcessingError && error.code !== 'worker-error') throw error
        this.worker?.dispose()
        this.worker = undefined
        this.useWorker = false
      }
      finally {
        clearTimeout(wait)
        // A successfully transferred bitmap belongs to the worker.
        if (bitmap?.width) bitmap.close()
      }
    }

    onStage('model')
    const model = await this.openMainModel(signal)
    throwIfProcessingAborted(signal)
    onStage('detection')
    // Let the loading state paint before running the synchronous inference on a reduced image.
    await new Promise(resolve => setTimeout(resolve, 40))
    throwIfProcessingAborted(signal)
    try {
      return model.detect(canvas).detections.flatMap(item => item.boundingBox ? [item.boundingBox] : [])
    }
    catch {
      throw new ProcessingError('processing-failed', 'detection')
    }
  }

  private async openMainModel(signal: AbortSignal) {
    if (typeof WebAssembly === 'undefined') throw new ProcessingError('processing-failed', 'model')
    this.model ??= (async () => {
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const fileset = await FilesetResolver.forVisionTasks(wasmPath)
      if (this.disposed) throw new ProcessingError('cancelled')
      const canvas = document.createElement('canvas')
      this.mainCanvas = canvas
      const detector = await FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
        canvas,
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.45,
      })
      if (this.disposed) {
        detector.close()
        canvas.width = canvas.height = 0
        throw new ProcessingError('cancelled')
      }
      return detector
    })().catch(() => {
      this.model = undefined
      if (this.mainCanvas) this.mainCanvas.width = this.mainCanvas.height = 0
      this.mainCanvas = undefined
      throw new ProcessingError('processing-failed', 'model')
    })
    // A delayed load can still be reused by a replacement image. This request may stop waiting.
    const model = this.model
    return await new Promise<FaceDetector>((resolve, reject) => {
      function cleanup() {
        clearTimeout(timeout)
        signal.removeEventListener('abort', stop)
      }
      function stop() {
        cleanup()
        reject(new ProcessingError('processing-failed', 'model'))
      }
      const timeout = setTimeout(stop, 45_000)
      signal.addEventListener('abort', stop, { once: true })
      if (signal.aborted) stop()
      void model.then(resolve, reject).finally(cleanup)
    })
  }

  dispose() {
    this.disposed = true
    this.worker?.dispose()
    this.worker = undefined
    void this.model?.then(detector => detector.close()).catch(() => {}).finally(() => {
      if (this.mainCanvas) this.mainCanvas.width = this.mainCanvas.height = 0
      this.mainCanvas = undefined
    })
  }
}
