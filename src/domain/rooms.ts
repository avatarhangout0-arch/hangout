import type { Room } from './types';

/**
 * Seeded room catalogue.
 *
 * Rooms are hosted by community hosts ("RJ" model): a trained host runs the
 * stage, the audience raises a hand to take a mic. The catalogue starts with
 * the launch wedge — diaspora/newcomer communities and campuses — rather than
 * trying to be everything on day one.
 */
export const ROOMS: Room[] = [
  {
    id: 'room-late-night-immigrant',
    title: 'Late Night Immigrant Stories',
    topic: 'First winters, first apartments, first paycheques.',
    community: 'diaspora',
    language: 'English',
    vibe: 'venting',
    host: {
      id: 'host-priya',
      name: 'Priya',
      avatarId: 'harbour',
      themeId: 'sunset',
      tagline: 'Arrived in 2019. Still cold.',
    },
    listenerCount: 128,
    stageSeats: 4,
    tags: ['newcomers', 'toronto', 'storytime'],
  },
  {
    id: 'room-premier-league-debate',
    title: 'Premier League Debates',
    topic: 'Hot takes only. No stats, vibes only.',
    community: 'general',
    language: 'English',
    vibe: 'debate',
    host: {
      id: 'host-marcus',
      name: 'Marcus',
      avatarId: 'ember',
      themeId: 'violet',
      tagline: 'Arsenal fan, sorry.',
    },
    listenerCount: 74,
    stageSeats: 4,
    tags: ['football', 'sports', 'debate'],
  },
  {
    id: 'room-2000s-music-trivia',
    title: '2000s Music Trivia',
    topic: 'One Direction or Backstreet Boys — be careful.',
    community: 'campus',
    language: 'English',
    vibe: 'trivia',
    host: {
      id: 'host-tobi',
      name: 'Tobi',
      avatarId: 'comet',
      themeId: 'gold',
      tagline: 'Waterloo, 3rd year.',
    },
    listenerCount: 96,
    stageSeats: 4,
    tags: ['trivia', 'music', 'campus'],
  },
  {
    id: 'room-career-venting',
    title: 'Career Venting Hour',
    topic: 'Rejections, resumes, and mildly unethical advice.',
    community: 'general',
    language: 'English',
    vibe: 'venting',
    host: {
      id: 'host-jules',
      name: 'Jules',
      avatarId: 'orbit',
      themeId: 'ice',
      tagline: 'Recruiter by day.',
    },
    listenerCount: 61,
    stageSeats: 4,
    tags: ['careers', 'venting', 'jobs'],
  },
  {
    id: 'room-hindi-chai-corner',
    title: 'Hindi Chai Corner',
    topic: 'घर की याद आए तो आ जाओ.',
    community: 'diaspora',
    language: 'Hindi',
    vibe: 'chill',
    host: {
      id: 'host-ananya',
      name: 'Ananya',
      avatarId: 'moss',
      themeId: 'mint',
      tagline: 'Vancouver. Chai, always.',
    },
    listenerCount: 43,
    stageSeats: 4,
    tags: ['hindi', 'diaspora', 'chill'],
  },
  {
    id: 'room-study-with-me',
    title: 'Study With Me · Finals LoFi',
    topic: 'Cameras off, mics muted, company on.',
    community: 'campus',
    language: 'English',
    vibe: 'music',
    host: {
      id: 'host-mei',
      name: 'Mei',
      avatarId: 'pixel',
      themeId: 'rose',
      tagline: 'UBC library regular.',
    },
    listenerCount: 205,
    stageSeats: 2,
    tags: ['study', 'lofi', 'campus'],
  },
];

export type CommunityFilter = 'all' | Room['community'];

export function getRoom(id: string): Room | undefined {
  return ROOMS.find((room) => room.id === id);
}

export function filterRooms(rooms: Room[], filter: CommunityFilter, query?: string): Room[] {
  const needle = query?.trim().toLowerCase() ?? '';

  return rooms.filter((room) => {
    if (filter !== 'all' && room.community !== filter) return false;
    if (!needle) return true;

    const haystack = [room.title, room.topic, room.language, room.host.name, ...room.tags]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

/** Lobby ordering: busiest first, host name as a stable tiebreaker. */
export function sortRoomsByBuzz(rooms: Room[]): Room[] {
  return [...rooms].sort(
    (a, b) => b.listenerCount - a.listenerCount || a.host.name.localeCompare(b.host.name),
  );
}

export function totalListeners(rooms: Room[]): number {
  return rooms.reduce((sum, room) => sum + room.listenerCount, 0);
}
