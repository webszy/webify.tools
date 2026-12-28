import {
  DEFAULT_TARGET_LUFS, DIRECTION_TOLERANCE_LU, DURATION_TOLERANCE_MS, MAX_DURATION_SECONDS, MAX_TARGET_LUFS,
  MIN_TARGET_LUFS, TARGET_STEP_LUFS, TARGET_TOLERANCE_LU, TARGET_TRUE_PEAK, type LoudnessMode,
} from '../../processing/video-loudness/constraints'
import { downloadCurrent, openVideoPage, selectSourceFile, submitParameters } from '../steps'
import { videoCopyInput, videoPermissions } from './video-mute'

function loudnessDefinition<Mode extends LoudnessMode>(mode: Mode) {
  return {
    requiredCapabilities: [...videoCopyInput.requiredCapabilities, 'loudnessMeasurement'],
    inputs: {
      file: {
        ...videoCopyInput.inputs.file,
        videoCodecs: { mp4: ['h264'], webm: ['vp8', 'vp9'] },
        maxDurationMs: MAX_DURATION_SECONDS * 1000, checkDuration: 'containerAndReportedAudioVideoStreams',
        audio: 'measurableNonSilent',
      },
    },
    parameters: {
      direction: { fixed: mode, minExclusiveDeltaLU: DIRECTION_TOLERANCE_LU },
      preset: { type: 'enum', options: ['-14', '-16', '-23', 'custom'], default: String(DEFAULT_TARGET_LUFS), unit: 'LUFS' },
      target: {
        type: 'decimal', when: 'custom', requiredWhenApplicable: true, min: MIN_TARGET_LUFS, max: MAX_TARGET_LUFS,
        step: TARGET_STEP_LUFS, precision: 1, unit: 'LUFS', offStep: 'reject',
      },
    },
    steps: [
      videoPermissions, ...openVideoPage, selectSourceFile,
      {
        action: 'wait_for', state: 'ready', cancelTarget: 'cancel', timeoutMs: 300000,
        require: ['nextInputRevision', 'sameExecutionId', 'matchingMime', 'noResult', 'finiteOriginalLufs'],
        remember: ['originalLufs'],
      },
      {
        action: 'verify', require: ['matchingLocalProbe', 'authorizedTrackRemoval', 'requestedDirectionAndDelta'],
        readBack: ['durationMs', 'inputWidth', 'inputHeight', 'videoCount', 'audioCount', 'subtitleCount', 'dataCount',
          'videoStreamIndex', 'audioStreamIndex', 'originalLufs', 'effectiveDirection'],
      },
      { action: 'set_parameter', target: 'preset', parameter: 'preset', commit: 'select' },
      { action: 'set_parameter', target: 'target', parameter: 'target', when: 'custom', commit: 'fill' },
      {
        action: 'verify', readBack: ['preset', 'effectiveTarget', 'effectiveDirection', 'originalLufs'],
        require: ['sameInputRevision', 'sameExecutionId', 'confirmedParameters', 'exactDecimalSteps', 'noIssue'],
      },
      submitParameters,
      {
        action: 'wait_for', state: 'completed', whileState: 'processing', cancelTarget: 'cancel', timeoutMs: 720000,
        require: ['sameInputRevision', 'nextExecutionId', 'matchingExecutionRevision', 'confirmedParameters', 'matchingAppliedParameters'],
      },
      {
        action: 'verify', targets: ['result', 'download'], require: ['normalizedOnly', 'matchingDirection', 'withinTolerance', 'safePeak'],
        matchRoot: ['inputRevision', 'executionId', 'appliedDirection', 'appliedTarget', 'outputLufs', 'truePeak', 'outputBytes', 'outcome'],
        onLimited: {
          report: ['issue', 'outputLufs', 'truePeak'], deliver: false,
          possibleCauses: ['peakProtection', 'loudnessRange', 'shortOrVariableAudio', 'lossyEncoding'],
        },
      },
      downloadCurrent,
      {
        action: 'verify_file',
        require: ['downloadCompleted', 'matchingOutputBytes', 'sameContainer', 'decodedAudioVideo', 'matchingTracks', 'matchingVideoPackets',
          'matchingDimensions', 'matchingDuration', 'matchingSourceRange', 'independentLoudness', 'matchingDirection', 'withinTolerance',
          'safePeak', 'sourceIntact', 'exclusiveSave', 'diskReadBack'],
      },
    ],
    output: {
      type: 'local-file', count: 1, overwrite: false, outcome: 'normalized', missed: 'stop', sameContainer: true,
      video: 'copyFirstValidNonAttachedVideo', audio: 'firstDefaultOrFirst', audioCodecs: { mp4: 'aac', webm: 'opus' }, sampleRateHz: 48000,
      drop: ['additionalVideo', 'additionalAudio', 'subtitles', 'data', 'attachments', 'chapters', 'globalMetadata'],
      extraTracks: 'stopUnlessExplicitlyAuthorizedByIndex',
      durationToleranceMs: DURATION_TOLERANCE_MS, targetToleranceLU: TARGET_TOLERANCE_LU, maxTruePeakDBTP: TARGET_TRUE_PEAK,
    },
  } as const
}

export const increaseVideoVolumeDefinition = loudnessDefinition('increase')
export const decreaseVideoVolumeDefinition = loudnessDefinition('decrease')
