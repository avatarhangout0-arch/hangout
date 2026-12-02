import { describe, expect, it } from 'vitest';

import { reducer, type AppState } from '../src/state/store';
import { createEconomy } from '../src/domain/economy';
import { DEFAULT_SAFETY } from '../src/domain/safety';
import { accrueMinutes, createTrustLedger, unlockStatus } from '../src/domain/trust';

const start: AppState = {
  route: 'onboarding',
  draft: { displayName: '', avatarId: 'aurora', themeId: 'violet' },
  profile: null,
  activeRoomId: null,
  trust: createTrustLedger(),
  safety: DEFAULT_SAFETY,
  economy: createEconomy(),
  notice: null,
};

describe('onboarding reducer', () => {
  it('collects the draft without creating a profile yet', () => {
    let state = reducer(start, { type: 'draft/name', name: 'Kai' });
    state = reducer(state, { type: 'draft/avatar', avatarId: 'comet' });
    state = reducer(state, { type: 'draft/theme', themeId: 'gold' });

    expect(state.draft).toEqual({ displayName: 'Kai', avatarId: 'comet', themeId: 'gold' });
    expect(state.profile).toBeNull();
    expect(state.route).toBe('onboarding');
  });

  it('creates a profile and lands in the lobby after the voice check', () => {
    let state = reducer(start, { type: 'draft/name', name: 'Kai' });
    state = reducer(state, { type: 'draft/avatar', avatarId: 'comet' });
    state = reducer(state, { type: 'profile/verify', voiceProfile: 'lower', at: 4242 });

    expect(state.route).toBe('lobby');
    expect(state.profile?.displayName).toBe('Kai');
    expect(state.profile?.avatarId).toBe('comet');
    expect(state.profile?.voiceProfile).toBe('lower');
    expect(state.profile?.verifiedAt).toBe(4242);
  });

  it('updates the register on a re-check without losing progress', () => {
    let state = reducer(start, { type: 'draft/name', name: 'Kai' });
    state = reducer(state, { type: 'profile/verify', voiceProfile: 'mid', at: 1 });
    const withCoins = { ...state, economy: { ...state.economy, coins: 40 } };
    const updated = reducer(withCoins, { type: 'profile/verify', voiceProfile: 'higher', at: 2 });

    expect(updated.economy.coins).toBe(40);
    expect(updated.profile?.voiceProfile).toBe('higher');
    expect(updated.route).toBe('lobby');
  });

  it('opens a room and returns to the lobby', () => {
    let state = reducer(start, { type: 'route/room', roomId: 'room-2000s-music-trivia' });
    expect(state.route).toBe('room');
    expect(state.activeRoomId).toBe('room-2000s-music-trivia');

    state = reducer(state, { type: 'route/lobby' });
    expect(state.route).toBe('lobby');
    expect(state.activeRoomId).toBeNull();
  });

  it('accrues trust minutes and walks the unlock flow', () => {
    let state = { ...start, trust: accrueMinutes(start.trust, 'guest-ada', 1) };
    expect(unlockStatus(state.trust, 'guest-ada')).toBe('locked');

    state = reducer(state, { type: 'trust/request', peerId: 'guest-ada' });
    expect(unlockStatus(state.trust, 'guest-ada')).toBe('me-waiting');
    expect(state.notice).toMatch(/Request sent/i);

    state = reducer(state, { type: 'trust/peer-accept', peerId: 'guest-ada' });
    expect(unlockStatus(state.trust, 'guest-ada')).toBe('unlocked');

    state = reducer(state, { type: 'notice/clear' });
    expect(state.notice).toBeNull();
  });

  it('accepts an incoming trust request from the store', () => {
    const state = reducer(start, { type: 'trust/accept', peerId: 'guest-ravi' });
    expect(unlockStatus(state.trust, 'guest-ravi')).toBe('unlocked');
    expect(state.notice).toMatch(/unlocked/i);
  });

  it('buys coins, sends gifts and buys cosmetics through the store', () => {
    let state = reducer(start, { type: 'coins/buy', packId: 'pack-night' });
    const afterBuy = state.economy.coins;
    expect(state.notice).toMatch(/coins added/i);

    state = reducer(state, { type: 'gift/send', giftId: 'crown' });
    expect(state.economy.coins).toBe(afterBuy - 100);
    expect(state.economy.hostEarnings).toBe(55);

    state = reducer(state, { type: 'cosmetic/buy', cosmeticId: 'double-turn' });
    expect(state.economy.ownedCosmetics).toContain('double-turn');
  });

  it('buys a priority pass and routes to matching', () => {
    let state = reducer(start, { type: 'pass/buy', now: 1_000 });
    expect(state.economy.priorityUntil).toBe(1_000 + 30 * 60_000);

    state = reducer(state, { type: 'route/match' });
    expect(state.route).toBe('match');
  });

  it('toggles safety settings', () => {
    const state = reducer(start, { type: 'safety/toggle', key: 'hostReview' });
    expect(state.safety.hostReview).toBe(false);
    expect(state.safety.faceBlur).toBe(true);
  });

  it('opens the profile screen', () => {
    const state = reducer(start, { type: 'route/you' });
    expect(state.route).toBe('you');
    expect(state.activeRoomId).toBeNull();
  });

  it('leaves unknown actions untouched', () => {
    // @ts-expect-error deliberately invalid action
    expect(reducer(start, { type: 'nope' })).toBe(start);
  });
});
