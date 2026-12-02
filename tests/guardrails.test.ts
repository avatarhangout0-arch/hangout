import { describe, expect, it } from 'vitest';

import {
  accrueWithGuardrail,
  DAILY_CAP_MINUTES,
  dayKey,
  distinctSessionDays,
  GIFT_RATE_MAX,
  GIFT_RATE_WINDOW_MS,
  giftRateAllowed,
  hasDistinctSessions,
  minutesToday,
  nextGiftTimestamps,
  recordSession,
  remainingDailyAllowance,
  unlockGuard,
  type VoiceSession,
} from '../src/domain/guardrails';

const DAY = 24 * 60 * 60 * 1000;
const t0 = Date.UTC(2026, 0, 10, 20, 0, 0);

const sessions: VoiceSession[] = [
  { id: 'a', peerId: 'ada', minutes: 20, at: t0 },
  { id: 'b', peerId: 'ada', minutes: 5, at: t0 + 60_000 },
  { id: 'c', peerId: 'ada', minutes: 10, at: t0 + DAY },
  { id: 'd', peerId: 'sam', minutes: 50, at: t0 },
];

describe('daily accounting', () => {
  it('keys days in UTC', () => {
    expect(dayKey(t0)).toBe('2026-01-10');
    expect(dayKey(t0 + DAY)).toBe('2026-01-11');
  });

  it('sums only the peer and the day', () => {
    expect(minutesToday(sessions, 'ada', t0)).toBe(25);
    expect(minutesToday(sessions, 'ada', t0 + DAY)).toBe(10);
    expect(minutesToday(sessions, 'sam', t0)).toBe(50);
    expect(minutesToday(sessions, 'nobody', t0)).toBe(0);
  });

  it('reports the remaining allowance', () => {
    expect(remainingDailyAllowance(sessions, 'ada', t0)).toBe(DAILY_CAP_MINUTES - 25);
    expect(remainingDailyAllowance(sessions, 'sam', t0)).toBe(DAILY_CAP_MINUTES - 50);
  });
});

describe('accrueWithGuardrail', () => {
  it('grants minutes under the cap', () => {
    expect(accrueWithGuardrail(sessions, 'ada', 5, t0)).toEqual({ allowed: true, granted: 5 });
  });

  it('clamps to the remaining allowance', () => {
    expect(accrueWithGuardrail(sessions, 'ada', 200, t0)).toEqual({ allowed: true, granted: 35 });
  });

  it('grants nothing once the cap is reached', () => {
    const capped = [...sessions, { id: 'e', peerId: 'ada', minutes: 35, at: t0 + 1000 }];
    expect(accrueWithGuardrail(capped, 'ada', 5, t0)).toEqual({
      allowed: false,
      granted: 0,
      reason: 'daily-cap',
    });
  });

  it('ignores invalid amounts', () => {
    expect(accrueWithGuardrail(sessions, 'ada', 0, t0).granted).toBe(0);
    expect(accrueWithGuardrail(sessions, 'ada', -3, t0).granted).toBe(0);
  });
});

describe('distinct session requirement', () => {
  it('counts separate days with real minutes', () => {
    expect(distinctSessionDays(sessions, 'ada')).toBe(2);
    expect(hasDistinctSessions(sessions, 'ada')).toBe(true);
    expect(hasDistinctSessions(sessions, 'sam')).toBe(false);
  });

  it('ignores zero-minute sessions', () => {
    const zero = [...sessions, { id: 'z', peerId: 'sam', minutes: 0, at: t0 + DAY }];
    expect(distinctSessionDays(zero, 'sam')).toBe(1);
  });

  it('blocks unlock requests from a single long call', () => {
    const guard = unlockGuard(sessions, 'sam');
    expect(guard.ok).toBe(false);
    if (!guard.ok) expect(guard.reason).toBe('need-sessions');
    expect(unlockGuard(sessions, 'ada').ok).toBe(true);
  });
});

describe('recordSession', () => {
  it('appends positive sessions with a deterministic id', () => {
    const next = recordSession([], { peerId: 'ada', minutes: 3, at: t0 });
    expect(next).toEqual([{ id: `ada-${t0}`, peerId: 'ada', minutes: 3, at: t0 }]);
  });

  it('ignores zero and negative sessions', () => {
    const existing = sessions;
    expect(recordSession(existing, { peerId: 'ada', minutes: 0, at: t0 })).toBe(existing);
    expect(recordSession(existing, { peerId: 'ada', minutes: -1, at: t0 })).toBe(existing);
  });
});

describe('gift rate limiting', () => {
  it('allows a normal burst and blocks beyond the limit', () => {
    let timestamps: number[] = [];
    for (let i = 0; i < GIFT_RATE_MAX; i += 1) {
      expect(giftRateAllowed(timestamps, t0 + i * 100)).toBe(true);
      timestamps = nextGiftTimestamps(timestamps, t0 + i * 100);
    }
    expect(giftRateAllowed(timestamps, t0 + 900)).toBe(false);
  });

  it('frees up once the window passes', () => {
    const timestamps = Array.from({ length: GIFT_RATE_MAX }, (_, i) => t0 + i * 100);
    expect(giftRateAllowed(timestamps, t0 + GIFT_RATE_WINDOW_MS + 1)).toBe(true);
  });

  it('prunes old timestamps when recording', () => {
    const stale = [t0 - GIFT_RATE_WINDOW_MS - 1, t0 - 10];
    const next = nextGiftTimestamps(stale, t0);
    expect(next).toEqual([t0 - 10, t0]);
  });
});
