export const trimSourceLimits = {
  videoCodecs: { mp4: ['h264'], webm: ['vp8', 'vp9'] },
  audioCodecs: ['aac', 'opus', 'vorbis', 'mp3'],
  maxPixels: 3840 * 2160,
  minFps: 1,
  maxFps: 120,
} as const

export const preciseTrimOutput = {
  container: 'mp4',
  videoCodec: 'h264',
  audioCodec: 'aac',
  durationToleranceMs: 100,
} as const
