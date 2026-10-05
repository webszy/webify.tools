# Video Frame Extractor v1

Canonical route: `/en/video-tools/video-frame-extractor` (also available under
other supported locale prefixes). The old `extract-video-frames` route redirects
with 301 while preserving the locale. The existing registry entry is reused.

## Processing contract

`VideoFrameExtractorProcessor` implements the existing `Processor<Input, Output>`.
Input is a `File` plus either `{ mode: 'count', frameCount }` or
`{ mode: 'interval', intervalSeconds }`. Output contains video metadata and
`{ index, timestamp, blob, width, height }[]`; it never contains object URLs.

The main thread creates a detached video, reads metadata, seeks sequentially and
calls `createImageBitmap(video)`. The existing `WorkerClient` transfers ownership
using `run(payload, { signal, transfer: [bitmap] })`. One dedicated worker per
session draws and encodes each frame with OffscreenCanvas, returning a JPEG Blob
at quality 0.92. No changes to the shared WorkerClient/protocol were needed.

The first worker job probes 2D context and JPEG `convertToBlob` support inside the
actual worker. Missing Worker, OffscreenCanvas or createImageBitmap support, or
an unavailable worker encoder, uses `canvas.drawImage(video)` + `toBlob` in the
same processor. The UI has no worker/fallback switch. Real processing failures
are reported through ProcessingError and nontechnical page messages.

Count mode accepts 1–100 frames; one frame uses the midpoint. Interval mode accepts
at least 0.1 seconds and rejects settings exceeding 100 frames. Times never seek
to the exact duration endpoint. Browser decoding determines the frame closest to
an intended timestamp; this is not a frame-accurate demuxer.

## Ownership and cancellation

- The processor and metadata helper each own their video URL, revoking it in
  cleanup after success, failure or cancellation, and clearing the video source.
- Seek waits clean up all video/abort listeners and have a 15-second deadline.
  Zero/already-current time works without relying on another `seeked` event.
- The main thread closes bitmaps that failed to transfer. Transferred bitmaps
  are detached; the worker closes its owned bitmap in `finally` and clears canvas
  dimensions. Session teardown terminates the worker, including during encoding
  that cannot be physically interrupted by an AbortSignal.
- The shared cancellation request marks worker jobs cancelled; late responses are
  ignored. The processor checks cancellation around awaits and before progress or
  result publication. Cancellation retains ProcessingError code `cancelled`.
- The page owns preview URLs and revokes them before rerun, replace, clear and
  unmount. Its generation guard prevents an old session from publishing results.
- Downloads use existing preview blob URLs and stable, sortable JPEG filenames.
  No video/image data is sent to a server.

## Verification

Run `pnpm test:video`, `pnpm test:components`, `pnpm test:unit`, `pnpm typecheck`,
`pnpm lint` and `pnpm build`. No additional test framework is installed.

The local browser acceptance used a temporary 6-second 320×180 H.264 MP4 fixture
outside the repository. The temporary harness was also excluded from production:

- Actual worker JPEG encoding, transferable detachment, changing frame contents
  and exact progress fractions were checked.
- Count and interval extraction, cancellation during a worker job, capture/send/
  OffscreenCanvas encoding failures, unsupported video and main-thread fallback
  success/failure passed.
- Ten sequential sessions left zero tracked source URLs, live workers, owned
  main-thread bitmaps or video event listeners.
- The real Nuxt page passed select, metadata, rerun, cancel, replace during work,
  validation, ImageLoader ready state, category navigation and legacy redirect.
- An individual download produced a valid 320×180 JPEG on disk.
- At 375px, 768px and 1280px the result grid uses 1, 2 and 3 columns respectively,
  without horizontal overflow. Main controls have 44px minimum touch targets.

V1 intentionally excludes FFmpeg/WASM, WebCodecs/demuxers, worker pools, ZIP,
Download All, smart selection, scene detection and batch videos. Codec support
is limited to what the browser can decode. Real Safari/Firefox and mobile-device
codec coverage remains a follow-up; responsive viewport checks are not device tests.
