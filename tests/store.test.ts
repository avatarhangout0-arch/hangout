import { describe, expect, it } from 'vitest';

import { reducer, type AppState } from '../src/state/store';

const start: AppState = {
  route: 'onboarding',
  draft: { displayName: '', avatarId: 'aurora', themeId: 'violet' },
  profile: null,
  activeRoomId: null,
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
    const withCoins = { ...state, profile: { ...state.profile!, coins: 40 } };
    const updated = reducer(withCoins, { type: 'profile/verify', voiceProfile: 'higher', at: 2 });

    expect(updated.profile?.coins).toBe(40);
    expect(updated.profile?.voiceProfile).toBe('higher');
    expect(updated.route).toBe('lobby');
  });

  it('opens a room and returns to the lobby', () => {
    let state = reducer(start, { type: 'route/room', roomId: 'room-2000s-music-trivia' });
    expect(state.route).toBe('room');
    expect(state.activeRoomId).toBe('room-2000s-music-trivia');

    state = reducer(state, { type: 'route/back' });
    expect(state.route).toBe('lobby');
    expect(state.activeRoomId).toBeNull();
  });

  it('leaves unknown actions untouched', () => {
    // @ts-expect-error deliberately invalid action
    expect(reducer(start, { type: 'nope' })).toBe(start);
  });
});
