import { describe, expect, it } from 'vitest';

import {
  AVATARS,
  createProfile,
  DISPLAY_NAME_MAX,
  getAvatar,
  getTheme,
  isProfileComplete,
  THEMES,
  validateDisplayName,
} from '../src/domain/avatar';
import type { Profile } from '../src/domain/types';

describe('avatar catalogue', () => {
  it('ships a usable set of avatars and auras', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(6);
    expect(THEMES.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(AVATARS.map((avatar) => avatar.id));
    expect(ids.size).toBe(AVATARS.length);
  });

  it('falls back to the first avatar and theme for unknown ids', () => {
    expect(getAvatar('does-not-exist').id).toBe(AVATARS[0].id);
    expect(getTheme('nope').id).toBe(THEMES[0].id);
  });
});

describe('validateDisplayName', () => {
  it('accepts normal nicknames', () => {
    for (const name of ['NightOwl', 'Priya_99', 'moss', 'A B', 'sam.k', 'kai-2']) {
      expect(validateDisplayName(name).ok, name).toBe(true);
    }
  });

  it('trims before counting length', () => {
    expect(validateDisplayName('   ').ok).toBe(false);
    expect(validateDisplayName('  ab  ').ok).toBe(true);
  });

  it('rejects empty, too short and too long names', () => {
    expect(validateDisplayName('').error).toBeTruthy();
    expect(validateDisplayName('a').ok).toBe(false);
    expect(validateDisplayName('x'.repeat(DISPLAY_NAME_MAX + 1)).ok).toBe(false);
    expect(validateDisplayName('x'.repeat(DISPLAY_NAME_MAX)).ok).toBe(true);
  });

  it('blocks handles, links and phone numbers so trust cannot be skipped', () => {
    expect(validateDisplayName('@nightowl').ok).toBe(false);
    expect(validateDisplayName('insta.com/me').ok).toBe(false);
    expect(validateDisplayName('https://x').ok).toBe(false);
    expect(validateDisplayName('+1 416 555 0134').ok).toBe(false);
    expect(validateDisplayName('4165550134').ok).toBe(false);
  });

  it('rejects emoji and other punctuation', () => {
    expect(validateDisplayName('night 🔥').ok).toBe(false);
    expect(validateDisplayName('a;drop table').ok).toBe(false);
  });
});

describe('createProfile', () => {
  const base = {
    id: 'p1',
    displayName: '  NightOwl  ',
    avatarId: 'comet',
    themeId: 'gold',
    voiceProfile: 'mid' as const,
    verifiedAt: 1_700_000_000_000,
  };

  it('normalises the name and keeps the chosen look', () => {
    const profile = createProfile(base);
    expect(profile.displayName).toBe('NightOwl');
    expect(profile.avatarId).toBe('comet');
    expect(profile.themeId).toBe('gold');
    expect(profile.coins).toBe(0);
    expect(profile.unlockedPeers).toEqual([]);
  });

  it('coerces unknown avatar/theme ids to a real one', () => {
    const profile = createProfile({ ...base, avatarId: 'ghost', themeId: 'ghost' });
    expect(profile.avatarId).toBe(AVATARS[0].id);
    expect(profile.themeId).toBe(THEMES[0].id);
  });

  it('refuses to build a profile with an invalid name', () => {
    expect(() => createProfile({ ...base, displayName: '@handle' })).toThrowError(/unlock/i);
  });
});

describe('isProfileComplete', () => {
  const profile: Profile = createProfile({
    id: 'p',
    displayName: 'Moss',
    avatarId: 'moss',
    themeId: 'mint',
    voiceProfile: 'lower',
    verifiedAt: 123,
  });

  it('requires a completed voice check', () => {
    expect(isProfileComplete(profile)).toBe(true);
    expect(isProfileComplete({ ...profile, verifiedAt: 0 })).toBe(false);
    expect(isProfileComplete(null)).toBe(false);
  });
});
