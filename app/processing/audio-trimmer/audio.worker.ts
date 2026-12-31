import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { ffmpegCoreUrls } from '../video-mute/assets'
import { wasmBytesFromHostedPayload } from '../video-mute/wasmPayload'
import { copyPcm, plainPcm, slicePcm } from './pcm'
import { audioFormats, desktopLimit, exportPlan, inputArgs, inputPath, mobileLimit, outputPath, parseSource, toleranceMs, type Reply, type Request } from './audio'

// The site's pinned single-thread core exposes Emscripten's read-only Blob mount.
interface Core {
  reset: () => void
  exec: (...args: string[]) => number
  ffprobe: (...args: string[]) => number
  FS: {
    filesystems: { WORKERFS: unknown }
    mkdir: (path: string) => void
    mount: (type: unknown, options: { blobs: { name: string, data: Blob }[] }, path: string) => void
    readFile: (path: string, options: { encoding: 'utf8' }) => string
    lookupPath: (path: string) => { node: { contents: Uint8Array<ArrayBuffer>, usedBytes: number } }
  }
}

async function load(file: File): Promise<Core> {
  const { coreURL, wasmURL } = ffmpegCoreUrls(location.origin)
  const [module, response] = await Promise.all([import(/* @vite-ignore */ coreURL), fetch(wasmURL)])
  if (!response.ok) throw Error('engine')
  const wasmBinary = await wasmBytesFromHostedPayload(new Uint8Array(await response.arrayBuffer()))
  const core: Core = await module.default({ wasmBinary })
  core.FS.mkdir('/media')
  core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: 'input', data: file }] }, '/media')
  return core
}

function probe(core: Core, path: string) {
  core.reset()
  const report = path === inputPath ? 'source.json' : 'result.json'
  const code = core.ffprobe('-v', 'error', ...inputArgs, '-show_entries',
    'format=format_name,duration:stream=codec_type,codec_name,channels,sample_rate:stream_disposition=attached_pic',
    '-of', 'json', path, '-o', report)
  // As in video-trimmer, the pinned ffprobe can return -1 with a complete JSON report.
  if ((code !== 0 && code !== -1) || core.FS.lookupPath(report).node.usedBytes > 128 * 1024) throw Error('input')
  return parseSource(JSON.parse(core.FS.readFile(report, { encoding: 'utf8' })))
}

function run(core: Core, ...args: string[]) {
  core.reset()
  if (core.exec(...args)) throw Error('processing')
}

let engine: Core | undefined
async function processAudio(request: Request): Promise<Reply> {
  const { limit, file } = request
  if (![mobileLimit, desktopLimit].includes(limit) || !file.size || file.size > limit) throw Error('size')
  if (request.job === 'export' && copyPcm(request.source, request.settings)) {
    return slicePcm(file, request.source, request.settings)
  }
  const core = engine ??= await load(file).catch(() => { throw Error('engine') })
  if (request.job === 'inspect') {
    const source = probe(core, inputPath)
    run(core, '-v', 'error', '-xerror', ...inputArgs, '-i', inputPath, '-map', '0:a:0', '-t', '0.2', '-f', 's16le', 'sample')
    if (!core.FS.lookupPath('sample').node.usedBytes) throw Error('input')
    source.plainPcm = await plainPcm(file, source)
    return { source }
  }
  const { source } = request
  if (request.job === 'wave') {
    // Fold decoded audio into peak levels in the Worker. Never keep the PCM track.
    const samples = Math.max(1, Math.ceil(source.duration * 8 / 4096))
    const filter = `aresample=8000,asetnsamples=n=${samples}:p=0,astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=Peak_level,ametadata=print:key=lavfi.astats.Overall.Peak_level:file=levels`
    run(core, '-v', 'error', ...inputArgs, '-i', inputPath, '-map', '0:a:0', '-af', filter, '-frames:a', '4096', '-f', 'null', '-')
    const values = core.FS.readFile('levels', { encoding: 'utf8' }).matchAll(/Peak_level=([\d.+-]+|-inf)/g)
    return { peaks: Array.from(values, ([, db]) => Math.min(1, 10 ** (Number(db) / 20) || 0)) }
  }
  const plan = exportPlan(source, request.settings, limit)
  if (plan.bytes > limit) throw Error('outputSize')
  run(core, ...plan.args)
  const node = core.FS.lookupPath(outputPath).node
  if (!node.usedBytes || node.usedBytes > limit) throw Error('outputSize')
  const result = probe(core, outputPath)
  if (result.format !== request.settings.format || result.channels !== source.channels
    || Math.abs(result.duration - plan.duration) > toleranceMs) throw Error('output')
  // Snapshot MEMFS directly into a Blob, avoiding readFile and main-thread copies.
  const output = new Blob([node.contents.subarray(0, node.usedBytes)], { type: audioFormats[result.format] })
  return { output, duration: result.duration }
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest<Request>>) => {
  if (data.type !== 'process') return
  const { payload, jobId } = data
  try {
    const result = await processAudio(payload)
    self.postMessage({ type: 'result', jobId, result } satisfies WorkerResponse<Reply>)
  }
  catch (error) {
    const code = error instanceof Error && error.message === 'engine' ? 'worker-error'
      : payload.job === 'inspect' ? 'invalid-input' : 'processing-failed'
    self.postMessage({ type: 'error', jobId, error: { code, message: 'audio' } } satisfies WorkerResponse)
  }
}
