/**
 * Room invites.
 *
 * The cheapest acquisition loop for a diaspora community is one person dropping
 * a room link into a group chat. Links carry the room and an optional referrer so
 * the host can be credited, and are parsed strictly — this string comes from
 * outside the app and is never trusted.
 */

export const INVITE_SCHEME = 'hangout://room/';
export const WEB_INVITE_BASE = 'https://hangout.app/r/';

const ROOM_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/i;
const REFERRER_PATTERN = /^[a-z0-9][a-z0-9._-]{0,31}$/i;

export interface Invite {
  roomId: string;
  referrer?: string;
}

export function isValidRoomId(roomId: string): boolean {
  return ROOM_ID_PATTERN.test(roomId);
}

export function buildInviteLink(roomId: string, referrer?: string): string {
  if (!isValidRoomId(roomId)) {
    throw new Error('Invalid room id');
  }
  const params = referrer && REFERRER_PATTERN.test(referrer) ? `?ref=${encodeURIComponent(referrer)}` : '';
  return `${INVITE_SCHEME}${roomId}${params}`;
}

export function buildWebInviteLink(roomId: string, referrer?: string): string {
  if (!isValidRoomId(roomId)) {
    throw new Error('Invalid room id');
  }
  const params = referrer && REFERRER_PATTERN.test(referrer) ? `?ref=${encodeURIComponent(referrer)}` : '';
  return `${WEB_INVITE_BASE}${roomId}${params}`;
}

/** Accepts both the app scheme and the https fallback. Returns null on anything else. */
export function parseInviteLink(link: string): Invite | null {
  if (typeof link !== 'string') return null;
  const trimmed = link.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return null;

  let rest: string | null = null;
  if (trimmed.startsWith(INVITE_SCHEME)) {
    rest = trimmed.slice(INVITE_SCHEME.length);
  } else if (trimmed.startsWith(WEB_INVITE_BASE)) {
    rest = trimmed.slice(WEB_INVITE_BASE.length);
  } else {
    return null;
  }

  const [path, query = ''] = rest.split('?');
  const roomId = decodeURIComponent(path);
  if (!isValidRoomId(roomId)) return null;

  let referrer: string | undefined;
  for (const part of query.split('&')) {
    const [key, value = ''] = part.split('=');
    if (key === 'ref') {
      const decoded = decodeURIComponent(value);
      if (REFERRER_PATTERN.test(decoded)) referrer = decoded;
    }
  }

  return referrer ? { roomId, referrer } : { roomId };
}

export function isInviteLink(link: string): boolean {
  return parseInviteLink(link) !== null;
}

export function inviteMessage(roomTitle: string, link: string): string {
  return `${roomTitle} is live on Hangout — voice only, no selfies. Join: ${link}`;
}
