import type { Avatar, AvatarTheme, Profile } from './types';

/**
 * Avatar catalogue.
 *
 * Onboarding never asks for a selfie, a legal name or a phone number. The
 * identity a user shows is an avatar + a self-chosen display name, which is
 * the core of the "no appearance pressure" bet.
 */
export const AVATARS: Avatar[] = [
  { id: 'aurora', name: 'Aurora', sigil: '🪐', blurb: 'Soft-spoken night owl', vibe: ['chill', 'music'] },
  { id: 'ember', name: 'Ember', sigil: '🔥', blurb: 'Debate club energy', vibe: ['debate'] },
  { id: 'moss', name: 'Moss', sigil: '🌿', blurb: 'Slow living, warm voice', vibe: ['chill', 'venting'] },
  { id: 'comet', name: 'Comet', sigil: '☄️', blurb: 'Trivia gremlin', vibe: ['trivia'] },
  { id: 'nova', name: 'Nova', sigil: '✨', blurb: 'Hype person for strangers', vibe: ['music', 'trivia'] },
  { id: 'orbit', name: 'Orbit', sigil: '🛰️', blurb: 'Newcomer storyteller', vibe: ['venting', 'debate'] },
  { id: 'pixel', name: 'Pixel', sigil: '🎮', blurb: 'Game night regular', vibe: ['trivia'] },
  { id: 'harbour', name: 'Harbour', sigil: '🌊', blurb: 'Late-night confessions', vibe: ['venting', 'chill'] },
];

export const THEMES: AvatarTheme[] = [
  { id: 'violet', name: 'Violet', colors: ['#7C5CFF', '#3B1F8A'], ring: '#B7A5FF' },
  { id: 'sunset', name: 'Sunset', colors: ['#FF7A59', '#B3245C'], ring: '#FFB59F' },
  { id: 'mint', name: 'Mint', colors: ['#43E0B5', '#12705C'], ring: '#9CF3DC' },
  { id: 'ice', name: 'Ice', colors: ['#59C2FF', '#1B4B9E'], ring: '#A9DFFF' },
  { id: 'gold', name: 'Gold', colors: ['#FFC24B', '#8A5200'], ring: '#FFE1A3' },
  { id: 'rose', name: 'Rose', colors: ['#FF5C9D', '#7A1745'], ring: '#FFB3D0' },
];

export const DEFAULT_AVATAR_ID = 'aurora';
export const DEFAULT_THEME_ID = 'violet';

export function getAvatar(id: string): Avatar {
  return AVATARS.find((avatar) => avatar.id === id) ?? AVATARS[0];
}

export function getTheme(id: string): AvatarTheme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 18;

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

/**
 * Display names are intentionally not real names. Handles, URLs and phone
 * numbers are blocked so nobody can shortcut the progressive-trust unlock by
 * pasting their Instagram in the first minute.
 */
export function validateDisplayName(rawName: string): ValidationResult {
  const name = rawName.trim();

  if (name.length === 0) {
    return { ok: false, error: 'Pick a name people can call you.' };
  }
  if (name.length < DISPLAY_NAME_MIN) {
    return { ok: false, error: `At least ${DISPLAY_NAME_MIN} characters.` };
  }
  if (name.length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `Keep it under ${DISPLAY_NAME_MAX} characters.` };
  }
  if (name.includes('@')) {
    return { ok: false, error: 'Social handles unlock later, once you both agree.' };
  }
  if (/(https?:\/\/|www\.|\.com|\.ca|\.in)/i.test(name)) {
    return { ok: false, error: 'Links are not allowed in display names.' };
  }
  if (/^\+?[\d\s()-]{6,}$/.test(name)) {
    return { ok: false, error: 'Phone numbers are not allowed in display names.' };
  }
  if (!/^[\p{L}\p{N} ._-]+$/u.test(name)) {
    return { ok: false, error: 'Letters, numbers, spaces, dots, dashes and underscores only.' };
  }

  return { ok: true };
}

export function isProfileComplete(profile: Profile | null): boolean {
  if (!profile) return false;
  return (
    validateDisplayName(profile.displayName).ok &&
    AVATARS.some((avatar) => avatar.id === profile.avatarId) &&
    THEMES.some((theme) => theme.id === profile.themeId) &&
    profile.verifiedAt > 0
  );
}

export function createProfile(input: {
  id: string;
  displayName: string;
  avatarId: string;
  themeId: string;
  voiceProfile: Profile['voiceProfile'];
  verifiedAt: number;
}): Profile {
  const nameCheck = validateDisplayName(input.displayName);
  if (!nameCheck.ok) {
    throw new Error(nameCheck.error);
  }

  return {
    id: input.id,
    displayName: input.displayName.trim(),
    avatarId: getAvatar(input.avatarId).id,
    themeId: getTheme(input.themeId).id,
    voiceProfile: input.voiceProfile,
    verifiedAt: input.verifiedAt,
    coins: 0,
    voiceMinutes: {},
    unlockedPeers: [],
  };
}
