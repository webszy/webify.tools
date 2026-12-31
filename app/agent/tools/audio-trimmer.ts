import { audioFormats, audioLimits, desktopLimit, mobileLimit, toleranceMs } from '../../processing/audio-trimmer/audio'
import { MAX_TIME_MS } from '../../processing/video-trimmer/range'
import { downloadCurrent, openVideoPage, selectSourceFile, submitParameters } from '../steps'

// Fixed PCM delivery makes the retained audio independently verifiable without a second lossy encode.
export const audioTrimmerDefinition = {
  requiredCapabilities: [
    'isolatedLocalBrowser', 'restrictedNetwork', 'authorizedFileSelection', 'domAttributes', 'formControls',
    'downloadEvents', 'exclusiveLocalSave', 'fileReadBack', 'audioDecode', 'boundedWait', 'cancelOperation', 'stagedDownload',
  ],
  inputs: {
    file: {
      type: 'authorizedLocalFile', count: 1, minBytes: 1, maxBytes: desktopLimit, conservativeMaxBytes: mobileLimit,
      readLimit: 'byteLimit', mimeTypes: Object.values(audioFormats), ...audioLimits, audioTracks: 1,
      codecs: ['mp3', 'aac', 'pcm_u8', 'pcm_s16le', 'pcm_s24le', 'pcm_s32le', 'pcm_f32le'],
    },
  },
  parameters: {
    range: {
      type: 'timeRange', unit: 'milliseconds', integer: true, required: true, min: 0, max: MAX_TIME_MS,
      startBeforeEnd: true, endAtMost: 'durationMs', inputFormat: 'HH:MM:SS.mmm',
    },
    action: { type: 'enum', options: ['keep', 'remove'], targets: ['action-keep', 'action-remove'], required: true },
    format: { fixed: 'wav' }, gain: { fixed: 100 }, fadeIn: { fixed: false }, fadeOut: { fixed: false },
  },
  steps: [
    { action: 'check_permissions', input: 'file', output: 'separateDirectory', budgets: ['bytes', 'durationMs', 'time', 'outputBytes'] },
    ...openVideoPage, selectSourceFile,
    { action: 'wait_for', state: 'ready', require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult'], remember: ['durationMs'], cancelTarget: 'cancel', timeoutMs: 60000 },
    { action: 'verify', require: ['rangeWithinDuration', 'nonEmptyRetainedAudio', 'pcmFitsByteLimit'] },
    { action: 'set_parameter', target: 'start', parameter: 'range.start', commit: 'fill' },
    { action: 'set_parameter', target: 'end', parameter: 'range.end', commit: 'fill' },
    { action: 'set_parameter', parameter: 'action', commit: 'check' },
    { action: 'set_parameter', target: 'format', parameter: 'format', commit: 'select' },
    { action: 'verify', readBack: ['start', 'end', 'effectiveStartMs', 'effectiveEndMs', 'effectiveAction', 'effectiveFormat', 'effectiveGain', 'effectiveFadeIn', 'effectiveFadeOut'], absent: ['effectiveBitrate'] },
    submitParameters,
    {
      action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 180000,
      require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
    },
    { action: 'verify', targets: ['result', 'download'], matchRoot: ['inputRevision', 'executionId', 'appliedStartMs', 'appliedEndMs', 'appliedAction', 'appliedFormat', 'appliedGain', 'appliedFadeIn', 'appliedFadeOut', 'outputDurationMs', 'outputBytes', 'outcome'] },
    downloadCurrent,
    { action: 'verify_file', require: ['downloadCompleted', 'matchingOutputBytes', 'decodedPcm16', 'matchingChannels', 'matchingSampleRate', 'matchingDuration', 'matchingRetainedAudio', 'exclusiveSave', 'diskReadBack', 'sourceIntact'] },
  ],
  output: {
    type: 'local-file', count: 1, overwrite: false, outcome: 'trimmed', mimeType: audioFormats.wav,
    codec: 'pcm_s16le', durationToleranceMs: toleranceMs, maxBytesFrom: 'byteLimit',
  },
} as const
