import type { Room } from './types';

/**
 * Stage model for a live audio room.
 *
 * Seat 0 always belongs to the host, who runs the show. Everybody else is in
 * the audience until the host (or a moderator) admits them from the hand-raise
 * queue. All rules are pure functions so they can be tested without audio.
 */

export type StageRole = 'host' | 'speaker';

export interface StageParticipant {
  id: string;
  name: string;
  avatarId: string;
  themeId: string;
  role: StageRole;
  micMuted: boolean;
  /** True while the participant is speaking (drives the ring animation). */
  speaking?: boolean;
}

export interface StageState {
  roomId: string;
  /** Fixed-size seat row. Index 0 is the host seat. */
  seats: (StageParticipant | null)[];
  /** Audience members, keyed by participant id. */
  audience: Record<string, StageParticipant>;
  /** Hand-raise queue, first come first served. */
  queue: string[];
}

export interface StageResult {
  state: StageState;
  ok: boolean;
  /** Machine-readable reason when ok is false. */
  error?: 'already-on-stage' | 'already-in-queue' | 'not-in-audience' | 'no-open-seat' | 'not-on-stage' | 'host-seat';
  message?: string;
  admitted?: StageParticipant;
  position?: number;
}

function seatIndexOf(state: StageState, id: string): number {
  return state.seats.findIndex((seat) => seat?.id === id);
}

export function audienceCount(state: StageState): number {
  return Object.keys(state.audience).length;
}

export function openSeatIndexes(state: StageState): number[] {
  return state.seats.reduce<number[]>((acc, seat, index) => {
    if (index > 0 && seat === null) acc.push(index);
    return acc;
  }, []);
}

export function queuePosition(state: StageState, id: string): number {
  const index = state.queue.indexOf(id);
  return index === -1 ? 0 : index + 1;
}

export function isOnStage(state: StageState, id: string): boolean {
  return seatIndexOf(state, id) > -1;
}

/** A listener raises a hand. Queuing is allowed even when every seat is full. */
export function raiseHand(state: StageState, id: string): StageResult {
  if (isOnStage(state, id)) {
    return { state, ok: false, error: 'already-on-stage', message: 'You are already on the mic.' };
  }
  if (state.queue.includes(id)) {
    return { state, ok: false, error: 'already-in-queue', message: 'Your hand is already up.' };
  }
  if (!state.audience[id]) {
    return { state, ok: false, error: 'not-in-audience', message: 'Join the room first.' };
  }

  const queue = [...state.queue, id];
  return {
    state: { ...state, queue },
    ok: true,
    position: queue.length,
    message: `You are #${queue.length} in line.`,
  };
}

export function lowerHand(state: StageState, id: string): StageResult {
  if (!state.queue.includes(id)) {
    return { state, ok: false, error: 'not-in-audience' };
  }
  return { state: { ...state, queue: state.queue.filter((queued) => queued !== id) }, ok: true };
}

/**
 * Host admits the next person in line. Skips ids that are no longer in the
 * audience (they left while waiting) and fails cleanly when no seat is open.
 */
export function admitNext(state: StageState): StageResult {
  const open = openSeatIndexes(state);
  if (open.length === 0) {
    return { state, ok: false, error: 'no-open-seat', message: 'All mic seats are taken.' };
  }

  const nextId = state.queue.find((id) => state.audience[id]);
  if (!nextId) {
    return { state, ok: false, error: 'not-in-audience', message: 'Nobody is waiting.' };
  }

  const audience = { ...state.audience };
  const person = audience[nextId];
  delete audience[nextId];

  const promoted: StageParticipant = { ...person, role: 'speaker', micMuted: false, speaking: true };
  const seats = [...state.seats];
  seats[open[0]] = promoted;

  return {
    state: { roomId: state.roomId, seats, audience, queue: state.queue.filter((id) => id !== nextId) },
    ok: true,
    admitted: promoted,
    message: `${promoted.name} is on the mic.`,
  };
}

/** Speaker steps down: back to the audience, mic muted by default. */
export function leaveStage(state: StageState, id: string): StageResult {
  const index = seatIndexOf(state, id);
  if (index === -1) {
    return { state, ok: false, error: 'not-on-stage' };
  }
  if (index === 0) {
    return { state, ok: false, error: 'host-seat', message: 'The host cannot leave the stage.' };
  }

  const seats = [...state.seats];
  const leaving = seats[index]!;
  seats[index] = null;

  return {
    state: {
      ...state,
      seats,
      audience: {
        ...state.audience,
        [id]: { ...leaving, role: 'speaker', micMuted: true, speaking: false },
      },
    },
    ok: true,
  };
}

export function toggleMic(state: StageState, id: string): StageResult {
  const index = seatIndexOf(state, id);
  if (index === -1) {
    return { state, ok: false, error: 'not-on-stage' };
  }
  const seats = [...state.seats];
  const seat = seats[index]!;
  seats[index] = { ...seat, micMuted: !seat.micMuted, speaking: seat.micMuted };
  return { state: { ...state, seats }, ok: true };
}

/** Host can drop a disruptive speaker without ending the room. */
export function removeFromStage(state: StageState, id: string): StageResult {
  const removed = leaveStage(state, id);
  if (!removed.ok) return removed;
  const audience = { ...removed.state.audience };
  delete audience[id];
  return { state: { ...removed.state, audience }, ok: true, message: 'Removed from the room.' };
}

interface DemoPerson {
  id: string;
  name: string;
  avatarId: string;
  themeId: string;
}

/**
 * Builds a plausible room for the demo: host on seat 0, two speakers, one open
 * seat, a small queue, and the current user in the audience.
 */
export function createDemoStage(room: Room, self: DemoPerson): StageState {
  const host: StageParticipant = {
    id: room.host.id,
    name: room.host.name,
    avatarId: room.host.avatarId,
    themeId: room.host.themeId,
    role: 'host',
    micMuted: false,
    speaking: true,
  };

  const speakers: StageParticipant[] = [
    { id: 'guest-ada', name: 'Ada', avatarId: 'nova', themeId: 'mint', role: 'speaker', micMuted: false },
    { id: 'guest-sam', name: 'Sam', avatarId: 'orbit', themeId: 'ice', role: 'speaker', micMuted: true },
  ];

  const seatCount = Math.max(1, room.stageSeats);
  const seats: (StageParticipant | null)[] = [host];
  // Never seat more speakers than the room has seats for.
  for (const speaker of speakers) {
    if (seats.length < seatCount) seats.push(speaker);
  }
  while (seats.length < seatCount) seats.push(null);

  const audience: Record<string, StageParticipant> = {
    [self.id]: {
      id: self.id,
      name: self.name,
      avatarId: self.avatarId,
      themeId: self.themeId,
      role: 'speaker',
      micMuted: true,
    },
    'guest-ravi': { id: 'guest-ravi', name: 'Ravi', avatarId: 'pixel', themeId: 'gold', role: 'speaker', micMuted: true },
    'guest-lena': { id: 'guest-lena', name: 'Lena', avatarId: 'harbour', themeId: 'rose', role: 'speaker', micMuted: true },
    'guest-omar': { id: 'guest-omar', name: 'Omar', avatarId: 'ember', themeId: 'sunset', role: 'speaker', micMuted: true },
  };

  return { roomId: room.id, seats, audience, queue: ['guest-ravi'] };
}
