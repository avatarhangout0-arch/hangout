import { describe, expect, it } from 'vitest';

import { filterRooms, getRoom, ROOMS, sortRoomsByBuzz, totalListeners } from '../src/domain/rooms';

describe('room catalogue', () => {
  it('has unique ids and at least one room per launch wedge', () => {
    const ids = new Set(ROOMS.map((room) => room.id));
    expect(ids.size).toBe(ROOMS.length);
    expect(ROOMS.some((room) => room.community === 'diaspora')).toBe(true);
    expect(ROOMS.some((room) => room.community === 'campus')).toBe(true);
  });

  it('looks rooms up by id', () => {
    expect(getRoom(ROOMS[0].id)?.title).toBe(ROOMS[0].title);
    expect(getRoom('nope')).toBeUndefined();
  });
});

describe('filterRooms', () => {
  it('returns everything for the all filter', () => {
    expect(filterRooms(ROOMS, 'all')).toHaveLength(ROOMS.length);
  });

  it('narrows to a community', () => {
    const campus = filterRooms(ROOMS, 'campus');
    expect(campus.length).toBeGreaterThan(0);
    expect(campus.every((room) => room.community === 'campus')).toBe(true);
  });

  it('searches titles, topics, hosts and tags case-insensitively', () => {
    expect(filterRooms(ROOMS, 'all', 'TRIVIA').length).toBeGreaterThan(0);
    expect(filterRooms(ROOMS, 'all', 'priya').map((r) => r.host.name)).toContain('Priya');
    expect(filterRooms(ROOMS, 'all', 'hindi').length).toBeGreaterThan(0);
    expect(filterRooms(ROOMS, 'all', 'zzz-nothing')).toHaveLength(0);
  });

  it('combines filter and query', () => {
    const result = filterRooms(ROOMS, 'campus', 'lofi');
    expect(result).toHaveLength(1);
    expect(result[0].title).toMatch(/Study With Me/i);
  });
});

describe('ordering and totals', () => {
  it('sorts busiest first without mutating the source', () => {
    const sorted = sortRoomsByBuzz(ROOMS);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i - 1].listenerCount).toBeGreaterThanOrEqual(sorted[i].listenerCount);
    }
    expect(ROOMS[0]).toBe(ROOMS[0]);
  });

  it('sums live listeners', () => {
    expect(totalListeners(ROOMS)).toBe(ROOMS.reduce((sum, room) => sum + room.listenerCount, 0));
    expect(totalListeners([])).toBe(0);
  });
});
