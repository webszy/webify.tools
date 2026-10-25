import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { Processor, ProcessorContext } from '../types'
import { createFrameProbe } from '../video-frames/frame-probe'
import { openVideo } from '../video-frames/open'
import { calculateSampleTimes, formatSheetTimestamp } from '../video-frames/sampling'
import { seekVideoFrame } from '../video-frames/seek'
import { encodeContactSheet } from './encode'
import { ContactSheetError } from './errors'
import {
  assertContactSheetSettings,
  contactSheetLayout,
  contactSheetLayoutKey,
  type ContactSheetLayout,
} from './layout'
import { paintBackground, paintFrame } from './renderer'
import type { ContactSheetFormat, ContactSheetFrame, VideoContactSheetInput, VideoContactSheetResult } from './types'

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}

/** Give the browser one chance to paint progress before a long synchronous encode. */
function yieldToUi() {
  return new Promise<void>(resolve => { setTimeout(resolve, 0) })
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  let canvas: HTMLCanvasElement
  try {
    canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
  }
  catch (cause) {
    throw new ContactSheetError('canvas', 'This browser could not create the contact sheet canvas.', { cause })
  }
  // Some browsers silently clamp oversized canvases; a clamped sheet would be cropped.
  if (canvas.width !== width || canvas.height !== height) {
    releaseCanvas(canvas)
    throw new ContactSheetError('too-large', 'This contact sheet is too large for your browser to render.')
  }
  return canvas
}

/**
 * Turns a local video into one contact sheet image.
 *
 * Frames are captured serially from a private video element and drawn straight
 * into the final canvas — no per-frame blobs, no frame cache — then the canvas is
 * encoded once. The canvas is kept after success so a format or quality change
 * can be re-encoded without seeking the video again.
 */
export class VideoContactSheetProcessor implements Processor<VideoContactSheetInput, VideoContactSheetResult> {
  private canvas?: HTMLCanvasElement
  private layoutKey = ''
  private snapshot?: Omit<VideoContactSheetResult, 'blob' | 'mimeType'>

  /** True when the retained canvas already matches this layout. */
  hasCanvas(layoutKey: string): boolean {
    return Boolean(this.canvas) && this.layoutKey === layoutKey
  }

  dispose(): void {
    if (this.canvas) releaseCanvas(this.canvas)
    this.canvas = undefined
    this.layoutKey = ''
    this.snapshot = undefined
  }

  /**
   * Re-encode the retained canvas without touching the video again. Used when
   * only the output format or the JPG quality changed.
   */
  async reencode(
    format: ContactSheetFormat,
    quality: number,
    context: ProcessorContext = {},
  ): Promise<VideoContactSheetResult> {
    const canvas = this.canvas
    const snapshot = this.snapshot
    throwIfProcessingAborted(context.signal)
    if (!canvas || !snapshot) {
      throw new ContactSheetError('canvas', 'The contact sheet canvas is no longer available.')
    }
    if (format !== 'png' && format !== 'jpg') {
      throw new ContactSheetError('invalid-settings', 'Choose PNG or JPG.')
    }
    if (format === 'jpg' && (!Number.isFinite(quality) || quality < 1 || quality > 100)) {
      throw new ContactSheetError('invalid-settings', 'Choose a JPG quality from 1% to 100%.')
    }
    context.onProgress?.({ value: 1, stage: 'exporting', message: 'Exporting image…' })
    const encoded = await encodeContactSheet(canvas, format, quality, context.signal)
    throwIfProcessingAborted(context.signal)
    return { ...snapshot, blob: encoded.blob, mimeType: encoded.mimeType }
  }

  async process(input: VideoContactSheetInput, context: ProcessorContext = {}): Promise<VideoContactSheetResult> {
    const { signal, onProgress } = context
    throwIfProcessingAborted(signal)
    const { settings, format, quality } = input
    assertContactSheetSettings(settings, format, quality)

    const source = await openVideo(input.file, signal, { attach: true })
    let canvas: HTMLCanvasElement | undefined
    try {
      const { duration, videoWidth, videoHeight } = source.metadata
      const times = calculateSampleTimes(duration, settings.frames)
      const layout = contactSheetLayout({
        frames: settings.frames,
        columns: settings.columns,
        aspectRatio: videoWidth / videoHeight,
        spacing: settings.spacing,
        showTimestamps: settings.showTimestamps,
        sourceWidth: videoWidth,
        sourceHeight: videoHeight,
      })

      onProgress?.({ value: 0, stage: 'extracting', message: `Extracting frame 0 of ${times.length}` })
      canvas = createCanvas(layout.width, layout.height)
      const context2d = canvas.getContext('2d', { alpha: false })
      if (!context2d) throw new ContactSheetError('canvas', 'This browser could not draw the contact sheet.')
      paintBackground(context2d, layout, settings.background)

      const frames = await this.captureFrames(source.video, times, layout, context2d, input, signal, onProgress)

      throwIfProcessingAborted(signal)
      onProgress?.({ value: 1, stage: 'composing', message: 'Composing contact sheet…' })
      await yieldToUi()
      const encoded = await encodeContactSheet(canvas, format, quality, signal)
      throwIfProcessingAborted(signal)
      onProgress?.({ value: 1, stage: 'exporting', message: 'Exporting image…' })

      this.dispose()
      this.canvas = canvas
      this.layoutKey = contactSheetLayoutKey(settings)
      this.snapshot = {
        width: encoded.width,
        height: encoded.height,
        frameWidth: layout.frameWidth,
        frameHeight: layout.frameHeight,
        frames,
        layoutKey: this.layoutKey,
      }
      return { ...this.snapshot, blob: encoded.blob, mimeType: encoded.mimeType }
    }
    catch (cause) {
      if (canvas && canvas !== this.canvas) releaseCanvas(canvas)
      if (cause instanceof ProcessingError) throw cause
      throw new ContactSheetError('draw', 'Unable to generate the contact sheet.', { cause })
    }
    finally {
      source.dispose()
    }
  }

  /** Serial seek → verify → draw. The video element is reused for every frame. */
  private async captureFrames(
    video: HTMLVideoElement,
    times: number[],
    layout: ContactSheetLayout,
    context: CanvasRenderingContext2D,
    input: VideoContactSheetInput,
    signal: AbortSignal | undefined,
    onProgress: ProcessorContext['onProgress'],
  ): Promise<ContactSheetFrame[]> {
    const probe = createFrameProbe()
    // Only pay for presented-frame confirmation on browsers that actually deliver it.
    let confirmPresented = typeof (video as HTMLVideoElement & { requestVideoFrameCallback?: unknown }).requestVideoFrameCallback === 'function'
    const frames: ContactSheetFrame[] = []
    for (const [index, time] of times.entries()) {
      throwIfProcessingAborted(signal)
      try {
        const seek = await seekVideoFrame(video, time, { signal, waitForPresentedFrame: confirmPresented })
        if (seek.presented === false) confirmPresented = false
      }
      catch (cause) {
        if (cause instanceof ProcessingError && cause.code === 'cancelled') throw cause
        if (cause instanceof ProcessingError && cause.code === 'unsupported-format') throw cause
        throw new ContactSheetError('seek', 'Unable to seek in this video. Try another video.', { cause })
      }
      throwIfProcessingAborted(signal)
      if (!probe(video)) {
        throw new ContactSheetError('frame', 'Unable to read a video frame. Try another video.')
      }
      const label = formatSheetTimestamp(time)
      paintFrame(context, video, layout.cells[index]!, layout, {
        number: index + 1,
        label,
        background: input.settings.background,
        showNumbers: input.settings.showNumbers,
        showTimestamps: input.settings.showTimestamps,
      })
      frames.push({ index, time, label })
      onProgress?.({ value: (index + 1) / times.length, stage: 'extracting', message: `Extracting frame ${index + 1} of ${times.length}` })
    }
    return frames
  }
}
