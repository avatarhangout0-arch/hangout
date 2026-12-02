/**
 * Progressive trust.
 *
 * Photos and social handles stay blurred until two things are true:
 *   1. you have spent a minimum number of voice minutes together, and
 *   2. both people explicitly agree to unlock.
 *
 * Minutes are counted from real time on a mic together, never from messages or
 * profile views. This is the guard rail that stops the app turning into another
 * photo-hunting feed.
 */

export const UNLOCK_MINUTES = 15;

export type UnlockStatus = 'locked' | 'me-waiting' | 'peer-waiting' | 'unlocked';
export type UnlockSide = 'me' | 'peer';

export interface TrustLedger {
  /** Voice minutes spent with each peer. */
  minutes: Record<string, number>;
  /** Which sides have asked to unlock, per peer. */
  requests: Record<string, UnlockSide[]>;
}

export interface TrustPeer {
  id: string;
  name: string;
  avatarId: string;
  themeId: string;
  /** Handle only ever shown after a mutual unlock. */
  handle: string;
  /** One-line context, e.g. where you met. */
  metIn: string;
  /** Seeded minutes for the demo room history. */
  seededMinutes: number;
  seededRequest?: UnlockSide;
}

export const TRUST_PEERS: TrustPeer[] = [
  {
    id: 'guest-ada',
    name: 'Ada',
    avatarId: 'nova',
    themeId: 'mint',
    handle: '@ada.makes',
    metIn: '2000s Music Trivia',
    seededMinutes: 14,
  },
  {
    id: 'guest-ravi',
    name: 'Ravi',
    avatarId: 'pixel',
    themeId: 'gold',
    handle: '@raviruns',
    metIn: 'Premier League Debates',
    seededMinutes: 22,
    seededRequest: 'peer',
  },
  {
    id: 'guest-sam',
    name: 'Sam',
    avatarId: 'orbit',
    themeId: 'ice',
    handle: '@sam.orbit',
    metIn: 'Late Night Immigrant Stories',
    seededMinutes: 4,
  },
  {
    id: 'guest-lena',
    name: 'Lena',
    avatarId: 'harbour',
    themeId: 'rose',
    handle: '@lena.h',
    metIn: 'Career Venting Hour',
    seededMinutes: 31,
  },
];

export function createTrustLedger(peers: TrustPeer[] = TRUST_PEERS): TrustLedger {
  const minutes: Record<string, number> = {};
  const requests: Record<string, UnlockSide[]> = {};

  for (const peer of peers) {
    minutes[peer.id] = peer.seededMinutes;
    requests[peer.id] = peer.seededRequest ? [peer.seededRequest] : [];
  }

  return { minutes, requests };
}

export function minutesWith(ledger: TrustLedger, peerId: string): number {
  return ledger.minutes[peerId] ?? 0;
}

export function remainingMinutes(ledger: TrustLedger, peerId: string): number {
  return Math.max(0, UNLOCK_MINUTES - minutesWith(ledger, peerId));
}

export function progressToUnlock(ledger: TrustLedger, peerId: string): number {
  return Math.min(1, minutesWith(ledger, peerId) / UNLOCK_MINUTES);
}

export function hasEnoughMinutes(ledger: TrustLedger, peerId: string): boolean {
  return minutesWith(ledger, peerId) >= UNLOCK_MINUTES;
}

export function unlockStatus(ledger: TrustLedger, peerId: string): UnlockStatus {
  const sides = ledger.requests[peerId] ?? [];
  if (sides.includes('me') && sides.includes('peer')) return 'unlocked';
  if (sides.includes('me')) return 'me-waiting';
  if (sides.includes('peer')) return 'peer-waiting';
  return 'locked';
}

export function mediaVisibility(ledger: TrustLedger, peerId: string): 'blurred' | 'unlocked' {
  return unlockStatus(ledger, peerId) === 'unlocked' ? 'unlocked' : 'blurred';
}

/** Adds voice minutes; ignores non-positive amounts so a timer glitch can't inflate trust. */
export function accrueMinutes(ledger: TrustLedger, peerId: string, minutes: number): TrustLedger {
  if (!Number.isFinite(minutes) || minutes <= 0) return ledger;
  return {
    ...ledger,
    minutes: { ...ledger.minutes, [peerId]: (ledger.minutes[peerId] ?? 0) + minutes },
  };
}

export interface UnlockAttempt {
  ledger: TrustLedger;
  ok: boolean;
  status: UnlockStatus;
  error?: 'need-minutes' | 'already-requested' | 'already-unlocked' | 'peer-asked-first';
  message: string;
}

/** "I'd like to unlock with you." Fails until the voice-minute threshold is met. */
export function requestUnlock(ledger: TrustLedger, peerId: string): UnlockAttempt {
  const status = unlockStatus(ledger, peerId);

  if (status === 'unlocked') {
    return { ledger, ok: false, status, error: 'already-unlocked', message: 'Already unlocked.' };
  }
  if (status === 'me-waiting') {
    return {
      ledger,
      ok: false,
      status,
      error: 'already-requested',
      message: 'Request already sent.',
    };
  }
  if (status === 'peer-waiting') {
    return {
      ledger,
      ok: false,
      status,
      error: 'peer-asked-first',
      message: 'They asked you first — accept instead.',
    };
  }
  if (!hasEnoughMinutes(ledger, peerId)) {
    return {
      ledger,
      ok: false,
      status,
      error: 'need-minutes',
      message: `Talk ${remainingMinutes(ledger, peerId)} more min together first.`,
    };
  }

  return {
    ledger: {
      ...ledger,
      requests: { ...ledger.requests, [peerId]: ['me'] },
    },
    ok: true,
    status: 'me-waiting',
    message: 'Request sent. Photos unlock when they agree.',
  };
}

/** Accepts the other side's request, completing the mutual unlock. */
export function acceptUnlockRequest(ledger: TrustLedger, peerId: string): UnlockAttempt {
  const status = unlockStatus(ledger, peerId);

  if (status === 'unlocked') {
    return { ledger, ok: false, status, error: 'already-unlocked', message: 'Already unlocked.' };
  }
  if (status !== 'peer-waiting') {
    return {
      ledger,
      ok: false,
      status,
      error: 'need-minutes',
      message: 'Nothing to accept yet.',
    };
  }
  if (!hasEnoughMinutes(ledger, peerId)) {
    return {
      ledger,
      ok: false,
      status,
      error: 'need-minutes',
      message: `You need ${remainingMinutes(ledger, peerId)} more min together.`,
    };
  }

  return {
    ledger: {
      ...ledger,
      requests: { ...ledger.requests, [peerId]: ['peer', 'me'] },
    },
    ok: true,
    status: 'unlocked',
    message: 'Unlocked. Be decent about it.',
  };
}

/** Simulates the peer agreeing, so the full flow is demoable on one device. */
export function peerAccepts(ledger: TrustLedger, peerId: string): TrustLedger {
  const sides = ledger.requests[peerId] ?? [];
  return {
    ...ledger,
    requests: {
      ...ledger.requests,
      [peerId]: Array.from(new Set<UnlockSide>([...sides, 'peer'])),
    },
  };
}

export function unlockedPeerIds(ledger: TrustLedger): string[] {
  return Object.keys(ledger.requests).filter(
    (peerId) => unlockStatus(ledger, peerId) === 'unlocked',
  );
}
