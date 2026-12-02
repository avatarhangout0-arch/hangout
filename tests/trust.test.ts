import { describe, expect, it } from 'vitest';

import {
  acceptUnlockRequest,
  accrueMinutes,
  createTrustLedger,
  mediaVisibility,
  minutesWith,
  peerAccepts,
  progressToUnlock,
  remainingMinutes,
  requestUnlock,
  TRUST_PEERS,
  UNLOCK_MINUTES,
  unlockedPeerIds,
  unlockStatus,
} from '../src/domain/trust';

describe('trust ledger', () => {
  it('seeds voice minutes and pending requests', () => {
    const ledger = createTrustLedger();
    expect(minutesWith(ledger, 'guest-ada')).toBe(14);
    expect(unlockStatus(ledger, 'guest-ravi')).toBe('peer-waiting');
    expect(unlockStatus(ledger, 'guest-ada')).toBe('locked');
    expect(unlockedPeerIds(ledger)).toEqual([]);
    expect(TRUST_PEERS.length).toBeGreaterThanOrEqual(3);
  });

  it('accrues positive minutes only', () => {
    const ledger = createTrustLedger();
    const plus = accrueMinutes(ledger, 'guest-ada', 2);
    expect(minutesWith(plus, 'guest-ada')).toBe(16);
    expect(accrueMinutes(ledger, 'guest-ada', 0)).toBe(ledger);
    expect(accrueMinutes(ledger, 'guest-ada', -5)).toBe(ledger);
    expect(accrueMinutes(ledger, 'guest-ada', Number.NaN)).toBe(ledger);
  });

  it('reports progress and remaining minutes', () => {
    const ledger = createTrustLedger();
    expect(progressToUnlock(ledger, 'guest-ada')).toBeCloseTo(14 / UNLOCK_MINUTES);
    expect(remainingMinutes(ledger, 'guest-ada')).toBe(1);
    expect(remainingMinutes(ledger, 'guest-lena')).toBe(0);
    expect(progressToUnlock(ledger, 'guest-lena')).toBe(1);
  });
});

describe('requestUnlock', () => {
  it('blocks a request until the voice-minute threshold is met', () => {
    const ledger = createTrustLedger();
    const attempt = requestUnlock(ledger, 'guest-ada');

    expect(attempt.ok).toBe(false);
    expect(attempt.error).toBe('need-minutes');
    expect(attempt.message).toMatch(/1 more min/);
    expect(attempt.ledger).toBe(ledger);
  });

  it('sends a request once enough minutes are shared', () => {
    const ledger = accrueMinutes(createTrustLedger(), 'guest-ada', 1);
    const attempt = requestUnlock(ledger, 'guest-ada');

    expect(attempt.ok).toBe(true);
    expect(attempt.status).toBe('me-waiting');
    expect(unlockStatus(attempt.ledger, 'guest-ada')).toBe('me-waiting');
    expect(mediaVisibility(attempt.ledger, 'guest-ada')).toBe('blurred');
  });

  it('refuses duplicate requests and asks you to accept theirs instead', () => {
    const ledger = accrueMinutes(createTrustLedger(), 'guest-ada', 5);
    const first = requestUnlock(ledger, 'guest-ada');
    expect(requestUnlock(first.ledger, 'guest-ada').error).toBe('already-requested');

    const incoming = requestUnlock(createTrustLedger(), 'guest-ravi');
    expect(incoming.error).toBe('peer-asked-first');
  });
});

describe('mutual unlock', () => {
  it('unlocks only after both sides agree', () => {
    const withMinutes = accrueMinutes(createTrustLedger(), 'guest-ada', 1);
    const requested = requestUnlock(withMinutes, 'guest-ada');
    expect(unlockStatus(requested.ledger, 'guest-ada')).toBe('me-waiting');

    const mutual = peerAccepts(requested.ledger, 'guest-ada');
    expect(unlockStatus(mutual, 'guest-ada')).toBe('unlocked');
    expect(mediaVisibility(mutual, 'guest-ada')).toBe('unlocked');
    expect(unlockedPeerIds(mutual)).toContain('guest-ada');
  });

  it('accepts an incoming request and completes the unlock', () => {
    const ledger = createTrustLedger(); // Ravi already asked, 22 min shared
    const attempt = acceptUnlockRequest(ledger, 'guest-ravi');

    expect(attempt.ok).toBe(true);
    expect(attempt.status).toBe('unlocked');
    expect(unlockStatus(attempt.ledger, 'guest-ravi')).toBe('unlocked');
    expect(acceptUnlockRequest(attempt.ledger, 'guest-ravi').error).toBe('already-unlocked');
  });

  it('cannot accept when nobody asked', () => {
    expect(acceptUnlockRequest(createTrustLedger(), 'guest-sam').ok).toBe(false);
  });

  it('keeps handles hidden until mutual agreement', () => {
    const ledger = createTrustLedger();
    for (const peer of TRUST_PEERS) {
      if (unlockStatus(ledger, peer.id) !== 'unlocked') {
        expect(mediaVisibility(ledger, peer.id)).toBe('blurred');
      }
    }
  });
});
