import { describe, expect, it } from 'vitest';

import {
  analyseVoiceSamples,
  FRAMES_PER_CHECK,
  MIN_FRAMES,
  recentFrames,
  simulateVoiceSamples,
  voiceProfileFromPitch,
  type VoiceFrame,
} from '../src/domain/voiceCheck';

describe('simulateVoiceSamples', () => {
  it('produces exactly five seconds of frames', () => {
    const frames = simulateVoiceSamples('mid', { seed: 7 });
    expect(frames).toHaveLength(FRAMES_PER_CHECK);
    expect(frames[0].t).toBe(0);
    expect(frames[FRAMES_PER_CHECK - 1].t).toBe(FRAMES_PER_CHECK - 1);
  });

  it('is deterministic for a given seed', () => {
    expect(simulateVoiceSamples('mid', { seed: 99 })).toEqual(simulateVoiceSamples('mid', { seed: 99 }));
  });

  it('moves the register with the requested profile', () => {
    expect(analyseVoiceSamples(simulateVoiceSamples('lower', { seed: 3 })).voiceProfile).toBe('lower');
    expect(analyseVoiceSamples(simulateVoiceSamples('mid', { seed: 3 })).voiceProfile).toBe('mid');
    expect(analyseVoiceSamples(simulateVoiceSamples('higher', { seed: 3 })).voiceProfile).toBe('higher');
  });
});

describe('analyseVoiceSamples', () => {
  it('passes a normal human-sounding capture in every register', () => {
    for (const profile of ['lower', 'mid', 'higher'] as const) {
      const result = analyseVoiceSamples(simulateVoiceSamples(profile, { seed: 12 }));
      expect(result.passed, profile).toBe(true);
      expect(result.humanConfidence).toBeGreaterThanOrEqual(0.5);
      expect(result.voicedRatio).toBeGreaterThan(0.25);
    }
  });

  it('fails silence and explains why', () => {
    const result = analyseVoiceSamples(simulateVoiceSamples('mid', { silent: true }));
    expect(result.passed).toBe(false);
    expect(result.voicedRatio).toBeLessThan(0.25);
    expect(result.reasons.join(' ')).toMatch(/barely heard/i);
  });

  it('fails a flat synthetic tone even when loud', () => {
    const robotic: VoiceFrame[] = Array.from({ length: FRAMES_PER_CHECK }, (_, i) => ({
      t: i,
      amplitude: 0.7,
      pitchHz: 190,
    }));
    const result = analyseVoiceSamples(robotic);
    expect(result.passed).toBe(false);
    expect(result.humanConfidence).toBeLessThan(0.5);
    expect(result.reasons.join(' ')).toMatch(/natural speech/i);
  });

  it('rejects a capture that is too short to judge', () => {
    const result = analyseVoiceSamples(simulateVoiceSamples('mid').slice(0, MIN_FRAMES - 1));
    expect(result.passed).toBe(false);
    expect(result.reasons[0]).toMatch(/longer/i);
  });

  it('rejects pitch outside the human band', () => {
    const chipmunk: VoiceFrame[] = Array.from({ length: FRAMES_PER_CHECK }, (_, i) => ({
      t: i,
      amplitude: 0.35 + (i % 5) * 0.05,
      pitchHz: 900 + (i % 7) * 30,
    }));
    const result = analyseVoiceSamples(chipmunk);
    expect(result.passed).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/outside the human voice range/i);
  });

  it('reports a rounded median pitch and ratio', () => {
    const result = analyseVoiceSamples(simulateVoiceSamples('mid', { seed: 5 }));
    expect(Number.isInteger(result.medianPitchHz)).toBe(true);
    expect(result.voicedRatio).toBeGreaterThan(0);
    expect(result.voicedRatio).toBeLessThanOrEqual(1);
  });
});

describe('voiceProfileFromPitch', () => {
  it('splits registers at the documented boundaries', () => {
    expect(voiceProfileFromPitch(154)).toBe('lower');
    expect(voiceProfileFromPitch(155)).toBe('mid');
    expect(voiceProfileFromPitch(215)).toBe('mid');
    expect(voiceProfileFromPitch(216)).toBe('higher');
  });
});

describe('recentFrames', () => {
  it('returns the tail of the capture', () => {
    const frames = simulateVoiceSamples('mid');
    expect(recentFrames(frames, 10)).toHaveLength(10);
    expect(recentFrames(frames, 10)[0]).toEqual(frames[frames.length - 10]);
    expect(recentFrames(frames, 10_000)).toHaveLength(FRAMES_PER_CHECK);
  });
});
