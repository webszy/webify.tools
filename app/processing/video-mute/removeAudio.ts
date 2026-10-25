import { VideoMuteError } from './errors'
import type { ManagedVirtualFile } from './names'

const REENCODE = /libx264|libx265|libvpx|libaom|aac|opus|anullsrc|-vf|-af|-b:v|-r\b|-s\b|volume=/i

/**
 * Copy the chosen video stream and drop audio, subtitles, and data streams.
 * The stream index is the FFprobe index of the first real video stream, so an
 * attached cover image is not selected by accident.
 */
export function removeAudioArgs(inputName: ManagedVirtualFile, outputName: ManagedVirtualFile, videoStreamIndex: number): string[] {
  if (!Number.isInteger(videoStreamIndex) || videoStreamIndex < 0 || videoStreamIndex > 31) {
    throw new VideoMuteError('process-failed')
  }
  const args = [
    '-i', inputName,
    '-map', `0:${videoStreamIndex}`,
    '-c:v', 'copy',
    '-an',
    '-sn',
    '-dn',
    outputName,
  ]
  if (args.some(arg => REENCODE.test(arg))) throw new VideoMuteError('unsupported-codec')
  return args
}
