import type { VoiceProfile } from './types';

/**
 * 5-second voice verification.
 *
 * The goal is not biometric identification — it is to confirm "there is a real
 * human speaking here" and to estimate a voice register, so the app can match
 * people by voice without ever asking for a face.
 *
 * A real client feeds metered frames from the recorder into
 * `analyseVoiceSamples`. In this build the frames come from
 * `simulateVoiceSamples` (see `VoiceCheckSampler` in the app) because no audio
 * device is available, but every rule below runs exactly the same way.
 */

export const VOICE_CHECK_MS = 5000;
export const FRAME_MS = 100;
export const FRAMES_PER_CHECK = VOICE_CHECK_MS / FRAME_MS;

/** Amplitude below this is treated as silence (room noise / dead air). */
export const VOICED_THRESHOLD = 0.12;
/** A check with less voiced audio than this is rejected. */
export const MIN_VOICED_RATIO = 0.25;
/** Human speech is never a flat tone; bots and held notes score low here. */
export const MIN_HUMAN_CONFIDENCE = 0.5;
/** Below this frame count we do not have enough signal to judge. */
export const MIN_FRAMES = 20;

export const HUMAN_PITCH_MIN_HZ = 80;
export const HUMAN_PITCH_MAX_HZ = 320;

export interface VoiceFrame {
  /** Frame index inside the 5s window. */
  t: number;
  /** Normalised 0..1 loudness. */
  amplitude: number;
  /** Estimated fundamental frequency. */
  pitchHz: number;
}

export interface VoiceCheckResult {
  passed: boolean;
  /** 0..1 — how speech-like (non-synthetic) the capture looks. */
  humanConfidence: number;
  voiceProfile: VoiceProfile;
  voicedRatio: number;
  medianPitchHz: number;
  reasons: string[];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stddev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function voiceProfileFromPitch(pitchHz: number): VoiceProfile {
  if (pitchHz < 155) return 'lower';
  if (pitchHz <= 215) return 'mid';
  return 'higher';
}

/**
 * Scores a capture. Rules, in order:
 * 1. enough frames to judge at all
 * 2. enough actual talking (not silence, not a whisper of room noise)
 * 3. pitch inside the human speech band
 * 4. enough pitch movement to be speech rather than a synthetic tone
 */
export function analyseVoiceSamples(frames: VoiceFrame[]): VoiceCheckResult {
  const reasons: string[] = [];
  const voiced = frames.filter((frame) => frame.amplitude >= VOICED_THRESHOLD);
  const voicedRatio = frames.length === 0 ? 0 : voiced.length / frames.length;

  if (frames.length < MIN_FRAMES) {
    return {
      passed: false,
      humanConfidence: 0,
      voiceProfile: 'mid',
      voicedRatio,
      medianPitchHz: 0,
      reasons: ['Hold the button a little longer and speak up.'],
    };
  }

  if (voicedRatio < MIN_VOICED_RATIO) {
    return {
      passed: false,
      humanConfidence: 0,
      voiceProfile: 'mid',
      voicedRatio,
      medianPitchHz: 0,
      reasons: ['We barely heard you. Try again somewhere quieter.'],
    };
  }

  const pitch = median(voiced.map((frame) => frame.pitchHz));
  const spread = stddev(voiced.map((frame) => frame.pitchHz));
  const amplitudeSpread = stddev(voiced.map((frame) => frame.amplitude));

  const inBand = pitch >= HUMAN_PITCH_MIN_HZ && pitch <= HUMAN_PITCH_MAX_HZ;
  if (!inBand) {
    reasons.push('That pitch is outside the human voice range.');
  }

  // Speech has natural pitch drift; a flat synth tone has almost none.
  const pitchScore = Math.min(1, spread / 22);
  const amplitudeScore = Math.min(1, amplitudeSpread / 0.08);
  const coverageScore = Math.min(1, voicedRatio / 0.6);
  const humanConfidence = Number((pitchScore * 0.5 + amplitudeScore * 0.3 + coverageScore * 0.2).toFixed(3));

  if (humanConfidence < MIN_HUMAN_CONFIDENCE) {
    reasons.push('That did not sound like natural speech.');
  }

  const passed = inBand && humanConfidence >= MIN_HUMAN_CONFIDENCE && voicedRatio >= MIN_VOICED_RATIO;
  if (passed) {
    reasons.push('Voice verified — a real human, no face needed.');
  }

  return {
    passed,
    humanConfidence,
    voiceProfile: voiceProfileFromPitch(pitch),
    voicedRatio: Number(voicedRatio.toFixed(3)),
    medianPitchHz: Math.round(pitch),
    reasons,
  };
}

/** Small deterministic PRNG so simulated captures are reproducible in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PITCH_CENTRE: Record<VoiceProfile, number> = {
  lower: 122,
  mid: 186,
  higher: 248,
};

/**
 * Builds a 5-second capture that looks like a person saying a short sentence:
 * a ramp in, words separated by short gaps, a ramp out.
 */
export function simulateVoiceSamples(
  profile: VoiceProfile = 'mid',
  options: { seed?: number; silent?: boolean; robotic?: boolean } = {},
): VoiceFrame[] {
  const random = mulberry32(options.seed ?? 42);
  const frames: VoiceFrame[] = [];
  const centre = PITCH_CENTRE[profile];

  for (let i = 0; i < FRAMES_PER_CHECK; i += 1) {
    const phase = i / FRAMES_PER_CHECK;
    // Fade in/out so the start and end of the clip are quiet.
    const envelope = Math.min(1, phase * 6, (1 - phase) * 6);
    // Rough syllable rhythm: ~4Hz modulation with gaps.
    const syllable = Math.max(0, Math.sin(i * 0.55) * 0.5 + 0.5);
    const noise = (random() - 0.5) * 0.12;

    const amplitude = options.silent
      ? 0.02 + Math.abs(noise) * 0.2
      : Math.max(0, Math.min(1, envelope * (0.55 + syllable * 0.4) + noise));

    const pitchJitter = options.robotic ? 0 : (random() - 0.5) * 26;
    const pitchHz = options.robotic ? centre : centre + Math.sin(i * 0.3) * 14 + pitchJitter;

    frames.push({ t: i, amplitude: Number(amplitude.toFixed(3)), pitchHz: Number(pitchHz.toFixed(1)) });
  }

  return frames;
}

/** Splits a capture into the last N frames, so a live waveform can be drawn. */
export function recentFrames(frames: VoiceFrame[], count: number): VoiceFrame[] {
  return frames.slice(Math.max(0, frames.length - count));
}
