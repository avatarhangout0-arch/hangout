import type { Room } from './types';

/**
 * Room discovery.
 *
 * The lobby is not a feed: rooms are seeded by a host and the right room depends
 * on your language, your community and what time it is. Scoring is transparent
 * (every ranked room carries the reasons it ranked) so the ordering can be
 * explained to a user and debugged by us.
 */

export interface ViewerContext {
  /** Languages the viewer speaks, most comfortable first. */
  languages: string[];
  community?: Room['community'];
  /** Verified .edu / .ca campus account. */
  campusVerified?: boolean;
  /** Local hour 0–23, used for the time-of-day affinity. */
  hour: number;
}

export interface RankedRoom {
  room: Room;
  score: number;
  reasons: string[];
}

const LANGUAGE_MATCH = 45;
const COMMUNITY_MATCH = 25;
const CAMPUS_BOOST = 15;
const MAX_BUZZ = 20;

function buzzScore(listenerCount: number): number {
  // Diminishing returns: 10 listeners ≈ 14, 200 listeners ≈ 20, never dominant.
  return Math.min(MAX_BUZZ, Math.round(Math.log2(1 + listenerCount) * 4));
}

function timeOfDayScore(room: Room, hour: number): { score: number; reason?: string } {
  const lateNight = hour >= 20 || hour < 2;
  const daytime = hour >= 8 && hour < 18;

  if (lateNight) {
    if (room.vibe === 'venting' || room.vibe === 'chill') {
      return { score: 10, reason: 'late-night room' };
    }
    return { score: 4 };
  }
  if (daytime) {
    if (room.vibe === 'trivia' || room.vibe === 'debate') {
      return { score: 8, reason: 'daytime games' };
    }
    return { score: 3 };
  }
  return { score: 5 };
}

export function scoreRoom(room: Room, context: ViewerContext): RankedRoom {
  const reasons: string[] = [];
  let score = 0;

  const languages = context.languages.map((language) => language.toLowerCase());
  if (languages.includes(room.language.toLowerCase())) {
    score += LANGUAGE_MATCH;
    reasons.push(`speaks ${room.language}`);
  }

  if (context.community && context.community === room.community) {
    score += COMMUNITY_MATCH;
    reasons.push(`${room.community} community`);
  }

  if (context.campusVerified && room.community === 'campus') {
    score += CAMPUS_BOOST;
    reasons.push('verified campus');
  }

  const buzz = buzzScore(room.listenerCount);
  score += buzz;
  if (buzz >= 12) reasons.push('busy right now');

  const time = timeOfDayScore(room, context.hour);
  score += time.score;
  if (time.reason) reasons.push(time.reason);

  return { room, score, reasons };
}

export function rankRooms(rooms: Room[], context: ViewerContext): RankedRoom[] {
  return rooms
    .map((room) => scoreRoom(room, context))
    .sort((a, b) => b.score - a.score || a.room.title.localeCompare(b.room.title));
}

/** "Tonight" shelf: one room per community, preferring late-night moods after 8pm. */
export function tonightPicks(rooms: Room[], context: ViewerContext, limit = 3): RankedRoom[] {
  const ranked = rankRooms(rooms, context);
  const seen = new Set<string>();
  const picks: RankedRoom[] = [];

  for (const entry of ranked) {
    if (seen.has(entry.room.community)) continue;
    seen.add(entry.room.community);
    picks.push(entry);
    if (picks.length >= limit) break;
  }

  return picks;
}

export function campusEligibleEmail(email: string): boolean {
  const normalised = email.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.(edu|ca|ac\.[a-z]{2})$/.test(normalised);
}
