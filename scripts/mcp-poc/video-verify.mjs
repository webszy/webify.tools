import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DIRECTION_TOLERANCE_LU, DURATION_TOLERANCE_MS, MAX_DURATION_SECONDS, TARGET_TOLERANCE_LU, TARGET_TRUE_PEAK } from '../../app/processing/video-loudness/constraints.ts'
import { durationsMatch } from '../../app/processing/video-mute/validateVideoOutput.ts'

// Same limits as the isolated SDK lab. Do not include media tags, private
// paths or native tool logs in reports, even when a decoder fails.
function run(binary, args) {
  const result = spawnSync(binary, args, { encoding: 'utf8', timeout: 15000, maxBuffer: 256 * 1024 })
  assert.equal(result.status, 0, binary + ' failed or unavailable')
  return result
}

export function checkVideoHost() {
  for (const binary of ['ffmpeg', 'ffprobe']) run(binary, ['-version'])
}

export async function videoFixture(input, variant = 'tone') {
  const tones = {
    tone: 'sine=frequency=440:sample_rate=48000:duration=6,volume=3dB',
    silent: 'anullsrc=r=48000:cl=mono:d=6',
    peak: "aevalsrc='0.02*sin(2*PI*440*t)+if(lt(mod(t,1),0.002),0.8,0)':s=48000:d=6",
    none: null,
    multi: 'sine=frequency=440:sample_rate=48000:duration=6',
  }
  assert.ok(Object.hasOwn(tones, variant))
  const path = join(await mkdtemp(join(input, 'clip-')), 'MCP_SYNTH_' + variant + '.mp4')
  // Continuous red and green ramps give every frame an independent time marker.
  run('ffmpeg', [
    '-nostdin', '-n', '-v', 'error', '-f', 'lavfi', '-i',
    "nullsrc=s=320x180:r=24:d=6,format=gbrp,geq=r='30+30*T':g='200-25*T':b='70'",
    ...(tones[variant] ? ['-f', 'lavfi', '-i', tones[variant]] : []),
    ...(variant === 'multi' ? ['-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=48000:duration=6',
      '-map', '0:v', '-map', '1:a', '-map', '2:a', '-disposition:a:0', '0', '-disposition:a:1', 'default'] : []),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', '10', '-c:a', 'aac', '-movflags', '+faststart', path,
  ])
  const data = await readFile(path)
  assert.ok(data.length > 0 && data.length <= 2 * 1024 * 1024)
  return { path, data, width: 320, height: 180, duration: 6 }
}

// Seekable private copies for MP4 files with a trailing moov atom. Pin the
// demuxer, disable external data references and disallow network protocols.
async function inspect(data, decode, measure) {
  assert.ok(Buffer.isBuffer(data) && data.length > 12 && data.length <= 2 * 1024 * 1024)
  const mp4 = data.toString('latin1', 4, 8) === 'ftyp'
  if (!mp4) assert.ok(data.readUInt32BE() === 0x1a45dfa3 && data.subarray(0, 80).includes(Buffer.from('4282847765626d', 'hex')))
  const directory = await mkdtemp(join(tmpdir(), 'webify-media-'))
  try {
    const path = join(directory, 'media')
    await writeFile(path, data, { mode: 0o400, flag: 'wx' })
    const options = ['-protocol_whitelist', 'file', '-f', ...(mp4 ? ['mov', '-enable_drefs', '0'] : ['matroska']), '-i', path]
    const { streams, format } = JSON.parse(run('ffprobe', [
      '-v', 'error', '-show_entries',
      'stream=index,codec_type,codec_name,width,height,duration,sample_rate:stream_disposition=attached_pic,default:format=format_name,duration:format_tags=major_brand',
      '-of', 'json', ...options,
    ]).stdout)
    const container = mp4 ? 'mp4' : 'webm'
    assert.ok(format.format_name.split(',').includes(container))
    assert.notEqual(format.tags?.major_brand?.trim().toLowerCase(), 'qt')
    const videos = streams.filter(s => s.codec_type === 'video' && !s.disposition?.attached_pic && s.width && s.height && s.codec_name)
    const audio = streams.filter(s => s.codec_type === 'audio')
    const primary = audio.find(s => s.disposition?.default) ?? audio[0]
    const video = videos[0]
    assert.ok(video && video.width * video.height <= 1024 * 1024)
    const duration = Number(video.duration ?? format.duration)
    assert.ok(duration > 0 && duration <= MAX_DURATION_SECONDS)
    if (measure) {
      assert.ok(primary, 'Missing audio track')
      for (const item of [format, ...streams.filter(s => ['audio', 'video'].includes(s.codec_type))]) {
        if (item.duration !== undefined) assert.ok(Number(item.duration) > 0 && Number(item.duration) <= MAX_DURATION_SECONDS)
      }
    }
    const result = {
      width: video.width, height: video.height, duration, container, codec: video.codec_name,
      videoStreamIndex: video.index, primaryAudioStreamIndex: primary?.index,
      videoCount: videos.length, audioCount: audio.length, audioCodec: primary?.codec_name, sampleRate: Number(primary?.sample_rate),
      subtitleCount: streams.filter(s => s.codec_type === 'subtitle').length,
      dataCount: streams.filter(s => s.codec_type === 'data').length,
      extraTracks: streams.filter(s => s !== primary && s !== video).map(s => s.index),
    }
    if (decode) {
      const videoMap = ['-map', '0:' + video.index]
      // Compare compressed packet payloads AND decode the complete stream.
      const { stdout, stderr } = run('ffmpeg', [
        '-hide_banner', '-nostdin', '-nostats', '-xerror', ...options,
        ...videoMap, '-c:v', 'copy', '-f', 'hash', 'pipe:1',
        ...videoMap, ...(measure ? ['-map', '0:' + primary.index, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json'] : []), '-f', 'null', '-',
      ])
      assert.match(stdout, /^SHA256=[a-f0-9]{64}\s*$/)
      assert.match(stderr, /frame=\s*[1-9]\d*/)
      result.payload = stdout
      if (measure) {
        const reading = JSON.parse(stderr.match(/\{\s*"input_i"[\s\S]*?\}/)?.[0] ?? '{}')
        result.lufs = Number(reading.input_i)
        result.truePeak = Number(reading.input_tp)
        assert.ok(Number.isFinite(result.lufs) && Number.isFinite(result.truePeak))
      }
    }
    return result
  }
  finally { await rm(directory, { recursive: true, force: true }) }
}

export function inspectVideo(data) {
  return inspect(data, false, false)
}

export function authorizeTracks(source, approved = []) {
  assert.deepEqual(approved, source.extraTracks, 'Extra track removal requires explicit approval')
}

export async function verifyVideo(original, bytes, adjustment) {
  const source = await inspect(original, true, Boolean(adjustment))
  const output = await inspect(bytes, true, Boolean(adjustment))
  for (const key of ['width', 'height', 'codec', 'container']) assert.equal(output[key], source[key])
  assert.ok(source.audioCount > 0 && output.payload === source.payload, 'Video payload mismatch')
  assert.equal(output.audioCount, adjustment ? 1 : 0)
  assert.deepEqual(output.extraTracks, [])
  const { width, height, container, codec, duration, audioCount } = output
  const validated = { width, height, container, codec, duration, audioCount, videoCopied: true }
  if (!adjustment) {
    assert.ok(durationsMatch(source.duration, duration))
    return validated
  }
  assert.ok(Math.abs(source.duration - duration) * 1000 <= DURATION_TOLERANCE_MS)
  assert.equal(output.audioCodec, container === 'mp4' ? 'aac' : 'opus')
  assert.equal(output.sampleRate, 48000)
  const { direction, target, originalLufs, outputLufs, truePeak } = adjustment
  assert.ok(['increase', 'decrease'].includes(direction))
  const sign = direction === 'increase' ? 1 : -1
  assert.ok(sign * (target - source.lufs) > DIRECTION_TOLERANCE_LU)
  assert.ok(sign * (output.lufs - source.lufs) > 0, 'Wrong loudness direction')
  assert.ok(Math.abs(target - output.lufs) <= TARGET_TOLERANCE_LU && output.truePeak <= TARGET_TRUE_PEAK)
  assert.ok(Math.abs(source.lufs - originalLufs) <= 0.1 && Math.abs(output.lufs - outputLufs) <= 0.1 && Math.abs(output.truePeak - truePeak) <= 0.1)
  return { ...validated, audioCodec: output.audioCodec, originalLufs: source.lufs, outputLufs: output.lufs, truePeak: output.truePeak, target }
}
