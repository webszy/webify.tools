import { DESKTOP_VIDEO_BYTE_LIMIT, MOBILE_VIDEO_BYTE_LIMIT } from '../../processing/video-mute/byte-limits'
import { MAX_TIME_MS } from '../../processing/video-trimmer/range'

// Expose only keep-range re-encoding. Fast copy can move the start to an earlier keyframe.
export const videoTrimmerDefinition = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes',
    'formControls', 'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'videoDecode', 'boundedWait', 'cancelOperation',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1,
      maxBytes: DESKTOP_VIDEO_BYTE_LIMIT, conservativeMaxBytes: MOBILE_VIDEO_BYTE_LIMIT, readLimit: 'byteLimit',
      mimeTypes: ['video/mp4', 'video/webm'], videoCodecs: { mp4: ['h264'], webm: ['vp8', 'vp9'] },
      audioCodecs: ['aac', 'opus', 'vorbis', 'mp3'], maxPixels: 3840 * 2160, minFps: 1, maxFps: 120,
    },
  },
  parameters: {
    range: {
      type: 'timeRange', unit: 'milliseconds', integer: true, required: true, min: 0, max: MAX_TIME_MS,
      startBeforeEnd: true, endAtMost: 'durationMs', inputFormat: 'HH:MM:SS.mmm',
    },
    selection: { fixed: 'free' },
    action: { fixed: 'keep' },
    mode: { fixed: 'precise', fallback: false },
  },
  steps: [
    { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'pixels', 'durationMs', 'time', 'outputBytes'] },
    { action: 'navigate', redirects: false, timeoutMs: 45000 },
    { action: 'wait_for', state: 'idle', require: ['uniqueRoot', 'knownVersion', 'agentMode', 'noResult'], remember: ['workspace', 'inputRevision', 'executionId'], timeoutMs: 30000 },
    { action: 'select_files', target: 'source-file', input: 'file' },
    { action: 'wait_for', state: 'ready', require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'], remember: ['durationMs'], cancelTarget: 'cancel', timeoutMs: 60000 },
    { action: 'verify', require: ['rangeWithinDuration', 'preciseEncoderAvailable'] },
    { action: 'set_parameter', target: 'selection-free', parameter: 'selection', commit: 'check' },
    { action: 'set_parameter', target: 'action-keep', parameter: 'action', commit: 'check' },
    { action: 'set_parameter', target: 'mode-precise', parameter: 'mode', commit: 'check' },
    { action: 'set_parameter', target: 'start', parameter: 'range.start', commit: 'fill' },
    { action: 'set_parameter', target: 'end', parameter: 'range.end', commit: 'fill' },
    { action: 'verify', readBack: ['start', 'end', 'effectiveStartMs', 'effectiveEndMs', 'effectiveAction', 'effectiveMode', 'effectiveSelection'] },
    { action: 'click', target: 'submit', count: 1, require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters'] },
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 180000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedStartMs', 'appliedEndMs', 'appliedMode', 'appliedAction', 'outcome'] },
    { action: 'download', target: 'download', recheckCurrentResult: true, listenBeforeClick: true, count: 1, timeoutMs: 30000 },
    { action: 'verify_file', require: ['downloadCompleted', 'exclusiveSave', 'diskReadBack', 'decodedAudioVideo', 'matchingTracks', 'matchingDuration', 'matchingSourceRange', 'sourceIntact'] },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'trimmed', mimeType: 'video/mp4',
    videoCodec: 'h264', audio: 'firstDefaultOrFirstIfPresentAsAac', durationToleranceMs: 100, frameAccurate: false,
  },
} as const
