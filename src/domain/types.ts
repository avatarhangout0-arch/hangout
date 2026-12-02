/** Shared domain types. Pure TypeScript so every rule here is unit-testable. */

export type VoiceProfile = 'lower' | 'mid' | 'higher';

export interface AvatarTheme {
  id: string;
  name: string;
  /** Two-stop gradient used for the avatar orb. */
  colors: [string, string];
  ring: string;
}

export interface Avatar {
  id: string;
  name: string;
  /** Emoji sigil so avatars render without any photo asset. */
  sigil: string;
  blurb: string;
  vibe: string[];
}

export interface Profile {
  id: string;
  displayName: string;
  avatarId: string;
  themeId: string;
  voiceProfile: VoiceProfile;
  /** Epoch ms when the 5-second voice check passed. */
  verifiedAt: number;
  coins: number;
  /** Voice minutes spent with each peer id, keyed by peer. */
  voiceMinutes: Record<string, number>;
  /** Peers who mutually agreed to unlock photos/handles. */
  unlockedPeers: string[];
}

export interface RoomHost {
  id: string;
  name: string;
  avatarId: string;
  themeId: string;
  tagline: string;
}

export interface Room {
  id: string;
  title: string;
  topic: string;
  /** Community wedge this room belongs to (diaspora, campus, general). */
  community: 'diaspora' | 'campus' | 'general';
  language: string;
  host: RoomHost;
  listenerCount: number;
  stageSeats: number;
  /** Freeform tags used by the lobby filters. */
  tags: string[];
  /** Room mood shown as a coloured accent. */
  vibe: 'chill' | 'debate' | 'trivia' | 'venting' | 'music';
}
