import { describe, expect, it } from 'vitest';

import {
  campusEligibleEmail,
  rankRooms,
  scoreRoom,
  tonightPicks,
  type ViewerContext,
} from '../src/domain/discovery';
import { ROOMS } from '../src/domain/rooms';

const hindiRoom = ROOMS.find((room) => room.language === 'Hindi')!;
const campusRoom = ROOMS.find((room) => room.community === 'campus' && room.vibe === 'trivia')!;

const viewer: ViewerContext = { languages: ['English', 'Hindi'], hour: 21 };

describe('scoreRoom', () => {
  it('rewards a language the viewer speaks', () => {
    const english = scoreRoom(ROOMS[0], viewer);
    expect(english.reasons.join(' ')).toMatch(/speaks english/i);

    const mute = scoreRoom(ROOMS[0], { languages: ['Tagalog'], hour: 12 });
    expect(mute.score).toBeLessThan(english.score);
  });

  it('rewards community and campus verification only when earned', () => {
    const unverified = scoreRoom(campusRoom, { languages: [], hour: 12, community: 'campus' });
    const verified = scoreRoom(campusRoom, {
      languages: [],
      hour: 12,
      community: 'campus',
      campusVerified: true,
    });
    expect(verified.score).toBeGreaterThan(unverified.score);
    expect(verified.reasons).toContain('verified campus');

    const diasporaViewer = scoreRoom(campusRoom, { languages: [], hour: 12, community: 'diaspora' });
    expect(diasporaViewer.reasons.join(' ')).not.toMatch(/campus community/);
  });

  it('gives buzzing rooms a bounded boost', () => {
    const quiet = scoreRoom({ ...ROOMS[0], listenerCount: 0 }, { languages: [], hour: 12 });
    const busy = scoreRoom({ ...ROOMS[0], listenerCount: 400 }, { languages: [], hour: 12 });
    const enormous = scoreRoom({ ...ROOMS[0], listenerCount: 100_000 }, { languages: [], hour: 12 });
    expect(busy.score).toBeGreaterThan(quiet.score);
    expect(enormous.score - busy.score).toBeLessThanOrEqual(4);
  });

  it('prefers late-night moods after 8pm and games during the day', () => {
    const late = scoreRoom(ROOMS[0], { languages: [], hour: 22 });
    expect(late.reasons).toContain('late-night room');

    const day = scoreRoom(campusRoom, { languages: [], hour: 11 });
    expect(day.reasons).toContain('daytime games');
  });
});

describe('rankRooms', () => {
  it('sorts by score and explains each room', () => {
    const ranked = rankRooms(ROOMS, viewer);
    expect(ranked).toHaveLength(ROOMS.length);
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score);
    }
    expect(ranked.every((entry) => Array.isArray(entry.reasons))).toBe(true);
  });

  it('surfaces the Hindi room for a Hindi speaker', () => {
    const ranked = rankRooms(ROOMS, { languages: ['Hindi'], hour: 21 });
    expect(ranked[0].room.id).toBe(hindiRoom.id);
  });

  it('does not mutate the source list', () => {
    const before = ROOMS.map((room) => room.id);
    rankRooms(ROOMS, viewer);
    expect(ROOMS.map((room) => room.id)).toEqual(before);
  });
});

describe('tonightPicks', () => {
  it('returns one room per community', () => {
    const picks = tonightPicks(ROOMS, viewer, 3);
    const communities = picks.map((pick) => pick.room.community);
    expect(new Set(communities).size).toBe(communities.length);
    expect(picks.length).toBeLessThanOrEqual(3);
  });

  it('respects the limit', () => {
    expect(tonightPicks(ROOMS, viewer, 1)).toHaveLength(1);
  });
});

describe('campusEligibleEmail', () => {
  it('accepts .edu, .ca and .ac country domains', () => {
    expect(campusEligibleEmail('a.student@nyu.edu')).toBe(true);
    expect(campusEligibleEmail('someone@ubc.ca')).toBe(true);
    expect(campusEligibleEmail('student@iitb.ac.in')).toBe(true);
  });

  it('rejects free mail and junk', () => {
    expect(campusEligibleEmail('a@gmail.com')).toBe(false);
    expect(campusEligibleEmail('not-an-email')).toBe(false);
    expect(campusEligibleEmail('a@edu')).toBe(false);
  });
});
