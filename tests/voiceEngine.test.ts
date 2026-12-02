import { describe, expect, it } from 'vitest';

import { canPublish, createVoiceEngine, MockVoiceEngine, type VoiceEvent } from '../src/voice/VoiceEngine';

function record(engine: MockVoiceEngine) {
  const events: VoiceEvent[] = [];
  const unsubscribe = engine.on((event) => events.push(event));
  return { events, unsubscribe };
}

describe('MockVoiceEngine', () => {
  it('moves from idle to connected and announces the role', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);

    expect(engine.status).toBe('idle');
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'listener' });

    expect(engine.status).toBe('connected');
    expect(events).toEqual([
      { type: 'connected', roomId: 'r1', participantId: 'me', role: 'listener' },
    ]);
    expect(engine.calls).toEqual(['connect:r1:listener']);
  });

  it('publishes role changes with matching permission', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'listener' });

    await engine.setRole('speaker');
    expect(events.at(-1)).toEqual({ type: 'role-changed', role: 'speaker', canPublish: true });

    await engine.setRole('listener');
    expect(events.at(-1)).toEqual({ type: 'role-changed', role: 'listener', canPublish: false });
  });

  it('tracks microphone state', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'speaker' });

    await engine.setMicrophoneEnabled(true);
    await engine.setMicrophoneEnabled(false);

    expect(events.filter((event) => event.type === 'mic-changed')).toEqual([
      { type: 'mic-changed', enabled: true },
      { type: 'mic-changed', enabled: false },
    ]);
  });

  it('errors instead of silently acting while disconnected', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);

    await engine.setMicrophoneEnabled(true);
    expect(events.at(-1)).toEqual({ type: 'error', message: 'Not connected to a room.' });
  });

  it('emits speaking levels clamped to 0..1', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'speaker' });

    engine.simulateSpeech(2.4);
    engine.simulateSpeech(-1);

    expect(events.slice(-2)).toEqual([
      { type: 'speaking', participantId: 'me', level: 1 },
      { type: 'speaking', participantId: 'me', level: 0 },
    ]);
  });

  it('disconnects and reports the reason', async () => {
    const engine = new MockVoiceEngine();
    const { events } = record(engine);
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'listener' });
    await engine.disconnect('left-room');

    expect(engine.status).toBe('disconnected');
    expect(events.at(-1)).toEqual({ type: 'disconnected', reason: 'left-room' });
  });

  it('unsubscribes listeners', async () => {
    const engine = new MockVoiceEngine();
    const { events, unsubscribe } = record(engine);
    unsubscribe();
    await engine.connect({ roomId: 'r1', participantId: 'me', role: 'listener' });
    expect(events).toHaveLength(0);
  });
});

describe('engine factory', () => {
  it('hands back a working engine and role permissions', async () => {
    const engine = createVoiceEngine();
    expect(canPublish('host')).toBe(true);
    expect(canPublish('speaker')).toBe(true);
    expect(canPublish('listener')).toBe(false);

    await engine.connect({ roomId: 'r', participantId: 'p', role: 'host' });
    expect(engine.status).toBe('connected');
  });
});
