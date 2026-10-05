# Local processing

Pure TypeScript boundary: `Tool UI → Processor → Browser API / Worker / future WASM`.
No Vue imports, registry entries, scheduling, or Worker creation at module scope.

```ts
const controller = new AbortController()
const processor = new SomeProcessor() // A future tool's implementation.
const result = await processor.process(input, {
  signal: controller.signal,
  onProgress: progress => console.log(Math.round(progress.value * 100)),
})
// To cancel while processing is pending: controller.abort()
```

Implement `Processor<Input, Output>` using browser APIs directly, or delegate to
`WorkerClient<Input, Output>.run(input, context)`. The latter gives the path
`ToolProcessor → WorkerClient → dedicated Worker`; the UI contract stays the same.
Create that tool's Worker only in a client-side action or mount hook:

```ts
const worker = new Worker(new URL('./example.worker.ts', import.meta.url), { type: 'module' })
const client = new WorkerClient<Input, Output>(worker)
const processor: Processor<Input, Output> = {
  process: (input, context) => client.run(input, context),
}
// The owning tool/processor calls client.dispose() when it is finished with the Worker.
```

This is illustrative; no example Worker or tool is registered. Import types from
`./types` and `WorkerClient` from `./worker-client`. Importing the modules is SSR-safe.
The client owns its supplied Worker, reuses it across calls, and terminates it on
dispose or a fatal `error`/`messageerror`. Those events reject all pending jobs;
future calls reject too. A per-job error or failed `postMessage` only rejects that job.
Dispose uses `cancelled`; transport failures use `worker-error`.

Progress is a fraction in `[0, 1]`; direct processors can use `clampProgress`, and
the client clamps Worker progress automatically. `stage` and `message` are optional.
Progress callbacks should not throw.

Processors should call `throwIfProcessingAborted(signal)` at entry and cooperative
checkpoints (including after awaits), yielding `ProcessingError` with code
`cancelled` and the signal reason as its local cause. An already-aborted Worker call
posts nothing. Aborting an active call sends `{ type: 'cancel', jobId }`, rejects
immediately, removes the pending entry and abort listener, and ignores late replies.
Cancel delivery is best effort; the Worker must implement cooperative cancellation
and yield to its event loop to receive it. This does not interrupt synchronous CPU work.

Workers receive `WorkerRequest<Input>` and return `WorkerResponse<Output>` with the
same `jobId`. Use `serializeProcessingError(error)` for plain `{ code, message }`
errors; pass `true` as the second argument only when development stacks are wanted.
Causes and Error instances never cross this protocol. The client restores a
`ProcessingError`. The protocol assumes a dedicated Worker using these message types.

`run(input, { ...context, transfer: [arrayBuffer] })` forwards an explicit transfer
list without detection. Transfer gives up caller ownership; cancellation cannot
restore transferred objects. Job IDs prefer `crypto.randomUUID()` with an in-memory
counter fallback when unavailable. They only correlate messages and cleanup.

Tests use the existing Node runner with a test-only EventTarget transport; they do
not simulate actual browser structured cloning, transfer detachment, or CPU execution.
