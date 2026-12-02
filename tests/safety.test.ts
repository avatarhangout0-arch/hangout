import { describe, expect, it } from 'vitest';

import {
  applyModeration,
  assessMessage,
  DEFAULT_SAFETY,
  toggleSafety,
  videoFilterFor,
} from '../src/domain/safety';

describe('assessMessage', () => {
  it('allows ordinary conversation', () => {
    const result = assessMessage('That was a great point, I never thought of it that way.');
    expect(result.flagged).toBe(false);
    expect(result.action).toBe('allow');
    expect(result.score).toBe(0);
    expect(result.categories).toEqual([]);
  });

  it('flags insults as harassment and warns', () => {
    const result = assessMessage('You are such a loser, nobody wants you here.');
    expect(result.flagged).toBe(true);
    expect(result.categories).toContain('harassment');
    expect(result.action).toBe('warn');
    expect(result.score).toBeGreaterThanOrEqual(0.3);
  });

  it('scores threats highest', () => {
    const threat = assessMessage('I will find you after this and beat you.');
    const insult = assessMessage('you are stupid');
    expect(threat.score).toBeGreaterThan(insult.score);
    expect(threat.categories).toContain('threat');
  });

  it('detects phone numbers and addresses as doxxing', () => {
    expect(assessMessage('call me on +1 416 555 0134').categories).toContain('doxxing');
    expect(assessMessage('I live at 42 Queen Street').categories).toContain('doxxing');
  });

  it('detects links as spam', () => {
    const result = assessMessage('free coins at https://scam.example');
    expect(result.categories).toContain('spam');
    expect(result.flagged).toBe(true);
  });

  it('escalates shouts but never beyond 1', () => {
    const calm = assessMessage('hello there');
    const shouty = assessMessage('hello there!!!');
    expect(shouty.score).toBeGreaterThan(calm.score);
    expect(shouty.score).toBeLessThanOrEqual(1);
  });

  it('reserves the mute action for severe lines, leaving escalation to strikes', () => {
    expect(assessMessage('you are such a loser').action).toBe('warn');
    expect(assessMessage('I will hurt you.').action).toBe('mute');
  });
});

describe('applyModeration', () => {
  const flagged = assessMessage('you are such a loser');

  it('does nothing for clean messages', () => {
    const clean = assessMessage('nice one');
    expect(applyModeration(0, clean)).toEqual({ strikes: 0, action: 'allow', message: 'Fine.' });
  });

  it('warns, then mutes, then removes', () => {
    const first = applyModeration(0, flagged);
    expect(first.strikes).toBe(1);
    expect(first.action).toBe('warn');

    const second = applyModeration(first.strikes, flagged);
    expect(second.strikes).toBe(2);
    expect(second.action).toBe('mute');

    const third = applyModeration(second.strikes, flagged);
    expect(third.strikes).toBe(3);
    expect(third.action).toBe('remove');
    expect(third.message).toMatch(/removed/i);
  });
});

describe('safety settings', () => {
  it('defaults to the privacy-first configuration', () => {
    expect(DEFAULT_SAFETY).toEqual({
      faceBlur: true,
      voiceModeration: true,
      autoMute: true,
      hostReview: true,
    });
  });

  it('toggles a single setting without mutating the original', () => {
    const next = toggleSafety(DEFAULT_SAFETY, 'hostReview');
    expect(next.hostReview).toBe(false);
    expect(DEFAULT_SAFETY.hostReview).toBe(true);
    expect(next.faceBlur).toBe(true);
  });

  it('always blurs live rooms, and only relaxes in an unlocked 1-on-1', () => {
    expect(videoFilterFor(DEFAULT_SAFETY, 'unlocked-1on1')).toBe('blur');
    expect(videoFilterFor(DEFAULT_SAFETY, 'audience')).toBe('blur');

    const relaxed = { ...DEFAULT_SAFETY, faceBlur: false };
    expect(videoFilterFor(relaxed, 'unlocked-1on1')).toBe('none');
    expect(videoFilterFor(relaxed, 'audience')).toBe('blur');
  });
});
