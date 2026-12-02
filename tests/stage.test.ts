import { describe, expect, it } from 'vitest';

import {
  admitNext,
  audienceCount,
  createDemoStage,
  isOnStage,
  leaveStage,
  lowerHand,
  openSeatIndexes,
  queuePosition,
  raiseHand,
  removeFromStage,
  toggleMic,
} from '../src/domain/stage';
import { ROOMS } from '../src/domain/rooms';

const room = ROOMS[0];
const self = { id: 'me', name: 'Kai', avatarId: 'comet', themeId: 'gold' };

function freshStage() {
  return createDemoStage(room, self);
}

describe('createDemoStage', () => {
  it('puts the host on seat 0 with speakers and one open seat', () => {
    const stage = freshStage();
    expect(stage.seats[0]?.role).toBe('host');
    expect(stage.seats[0]?.id).toBe(room.host.id);
    expect(openSeatIndexes(stage)).toHaveLength(room.stageSeats - 3);
    expect(stage.audience.me).toBeDefined();
    expect(audienceCount(stage)).toBe(4);
    expect(stage.queue).toEqual(['guest-ravi']);
  });

  it('sizes the seat row to the room', () => {
    const small = createDemoStage({ ...room, stageSeats: 2 }, self);
    expect(small.seats).toHaveLength(2);
  });
});

describe('raiseHand', () => {
  it('queues a listener and reports their position', () => {
    const result = raiseHand(freshStage(), 'me');
    expect(result.ok).toBe(true);
    expect(result.position).toBe(2);
    expect(result.state.queue).toEqual(['guest-ravi', 'me']);
    expect(queuePosition(result.state, 'me')).toBe(2);
  });

  it('rejects duplicate hands and non-members', () => {
    const once = raiseHand(freshStage(), 'me').state;
    expect(raiseHand(once, 'me').error).toBe('already-in-queue');
    expect(raiseHand(once, 'stranger').error).toBe('not-in-audience');
  });

  it('lets a listener lower their hand', () => {
    const raised = raiseHand(freshStage(), 'me').state;
    const lowered = lowerHand(raised, 'me');
    expect(lowered.ok).toBe(true);
    expect(lowered.state.queue).toEqual(['guest-ravi']);
    expect(lowerHand(lowered.state, 'me').ok).toBe(false);
  });
});

describe('admitNext', () => {
  it('promotes the first person in line into the open seat', () => {
    const stage = raiseHand(freshStage(), 'me').state;
    const admitted = admitNext(stage);

    expect(admitted.ok).toBe(true);
    expect(admitted.admitted?.id).toBe('guest-ravi');
    expect(isOnStage(admitted.state, 'guest-ravi')).toBe(true);
    expect(admitted.state.audience['guest-ravi']).toBeUndefined();
    expect(admitted.state.seats[3]?.micMuted).toBe(false);
  });

  it('skips people who left the audience while waiting', () => {
    let stage = raiseHand(freshStage(), 'me').state;
    const audience = { ...stage.audience };
    delete audience['guest-ravi'];
    stage = { ...stage, audience };

    const admitted = admitNext(stage);
    expect(admitted.admitted?.id).toBe('me');
  });

  it('fails when the room is full', () => {
    let stage = raiseHand(freshStage(), 'me').state;
    stage = admitNext(stage).state;
    stage = admitNext(stage).state;
    const full = admitNext(stage);
    expect(full.ok).toBe(false);
    expect(full.error).toBe('no-open-seat');
  });

  it('fails when nobody is in line', () => {
    const result = admitNext({ ...freshStage(), queue: [] });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('not-in-audience');
  });
});

describe('stage controls', () => {
  it('toggles a speaker mic', () => {
    const stage = admitNext(raiseHand(freshStage(), 'me').state).state;
    const muted = toggleMic(stage, 'guest-ravi').state;
    expect(muted.seats[3]?.micMuted).toBe(true);
    const unmuted = toggleMic(muted, 'guest-ravi').state;
    expect(unmuted.seats[3]?.micMuted).toBe(false);
  });

  it('refuses to toggle a mic for someone off stage', () => {
    expect(toggleMic(freshStage(), 'me').error).toBe('not-on-stage');
  });

  it('returns a speaker to the audience with a muted mic', () => {
    const stage = admitNext(raiseHand(freshStage(), 'me').state).state;
    const left = leaveStage(stage, 'guest-ravi');
    expect(left.ok).toBe(true);
    expect(left.state.seats[3]).toBeNull();
    expect(left.state.audience['guest-ravi']?.micMuted).toBe(true);
  });

  it('protects the host seat', () => {
    const result = leaveStage(freshStage(), room.host.id);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('host-seat');
  });

  it('removes a speaker from the room entirely', () => {
    const stage = admitNext(raiseHand(freshStage(), 'me').state).state;
    const removed = removeFromStage(stage, 'guest-ravi');
    expect(removed.state.audience['guest-ravi']).toBeUndefined();
    expect(isOnStage(removed.state, 'guest-ravi')).toBe(false);
  });
});
