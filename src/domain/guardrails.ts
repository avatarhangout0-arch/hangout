/**
 * Abuse guard rails.
 *
 * Progressive trust creates an incentive to farm minutes: two colluding
 * accounts, one long call, unlocked photos. These rules cap how fast trust can
 * grow and require more than one separate call before a request is allowed.
 */

export interface VoiceSession {
  id: string;
  peerId: string;
  minutes: number;
  at: number;
}

/** Maximum trust minutes one peer pair can earn per UTC day. */
export const DAILY_CAP_MINUTES = 60;
/** An unlock needs time spread across at least this many separate calls. */
export const MIN_DISTINCT_SESSIONS = 2;

export const GIFT_RATE_WINDOW_MS = 60_000;
export const GIFT_RATE_MAX = 5;

export function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

export function minutesToday(sessions: VoiceSession[], peerId: string, at: number): number {
  const today = dayKey(at);
  return sessions
    .filter((session) => session.peerId === peerId && dayKey(session.at) === today)
    .reduce((sum, session) => sum + session.minutes, 0);
}

export function remainingDailyAllowance(sessions: VoiceSession[], peerId: string, at: number): number {
  return Math.max(0, DAILY_CAP_MINUTES - minutesToday(sessions, peerId, at));
}

export interface AccrualDecision {
  allowed: boolean;
  /** Minutes actually granted, clamped to the daily allowance. */
  granted: number;
  reason?: 'daily-cap';
}

/**
 * Clamps an accrual to the remaining daily allowance. Returns granted = 0 at the
 * cap instead of throwing, so a room timer can keep ticking harmlessly.
 */
export function accrueWithGuardrail(
  sessions: VoiceSession[],
  peerId: string,
  requested: number,
  at: number,
): AccrualDecision {
  if (!Number.isFinite(requested) || requested <= 0) {
    return { allowed: false, granted: 0, reason: 'daily-cap' };
  }
  const allowance = remainingDailyAllowance(sessions, peerId, at);
  if (allowance <= 0) {
    return { allowed: false, granted: 0, reason: 'daily-cap' };
  }
  const granted = Math.min(requested, allowance);
  return { allowed: true, granted };
}

/** Distinct UTC days on which you actually spoke with this peer. */
export function distinctSessionDays(sessions: VoiceSession[], peerId: string): number {
  const days = new Set(
    sessions.filter((session) => session.peerId === peerId && session.minutes > 0).map((session) => dayKey(session.at)),
  );
  return days.size;
}

export function hasDistinctSessions(
  sessions: VoiceSession[],
  peerId: string,
  required = MIN_DISTINCT_SESSIONS,
): boolean {
  return distinctSessionDays(sessions, peerId) >= required;
}

export type UnlockGuard = { ok: true } | { ok: false; reason: 'need-sessions'; message: string };

/** Gate that sits in front of `requestUnlock`. */
export function unlockGuard(sessions: VoiceSession[], peerId: string): UnlockGuard {
  if (hasDistinctSessions(sessions, peerId)) return { ok: true };
  return {
    ok: false,
    reason: 'need-sessions',
    message: 'Talk on two separate calls before unlocking — one long call is not enough.',
  };
}

/** Deterministic history for the seeded peers, spread across separate days. */
export function seededSessions(
  peers: { id: string; seededMinutes: number }[],
  now = Date.now(),
): VoiceSession[] {
  const sessions: VoiceSession[] = [];
  const day = 24 * 60 * 60 * 1000;

  for (const peer of peers) {
    if (peer.seededMinutes <= 0) continue;
    const first = Math.floor(peer.seededMinutes / 2);
    const second = peer.seededMinutes - first;
    sessions.push({ id: `seed-${peer.id}-1`, peerId: peer.id, minutes: first, at: now - 3 * day });
    if (second > 0) {
      sessions.push({ id: `seed-${peer.id}-2`, peerId: peer.id, minutes: second, at: now - day });
    }
  }

  return sessions;
}

export function recordSession(
  sessions: VoiceSession[],
  input: { peerId: string; minutes: number; at: number; id?: string },
): VoiceSession[] {
  if (input.minutes <= 0) return sessions;
  return [
    ...sessions,
    { id: input.id ?? `${input.peerId}-${input.at}`, peerId: input.peerId, minutes: input.minutes, at: input.at },
  ];
}

/** Simple burst limiter for gifts, so a stolen card cannot drain a wallet in one minute. */
export function giftRateAllowed(timestamps: number[], at: number): boolean {
  const recent = timestamps.filter((time) => at - time < GIFT_RATE_WINDOW_MS && at >= time);
  return recent.length < GIFT_RATE_MAX;
}

export function nextGiftTimestamps(timestamps: number[], at: number): number[] {
  return [...timestamps.filter((time) => at - time < GIFT_RATE_WINDOW_MS && at >= time), at];
}
