import { describe, expect, it, vi } from 'vitest';

import {
  LiveKitVoiceEngine,
  type LiveKitRoomLike,
  type TokenFetcher,
} from '../src/voice/LiveKitVoiceEngine';
import { selectVoiceEngine } from '../src/voice/selectEngine';
import type { VoiceEvent } from '../src/voice/VoiceEngine';

function fakeRoom() {
  const room: LiveKitRoomLike & {
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    localParticipant: {
      setMicrophoneEnabled: ReturnType<typeof vi.fn>;
      setPermissions: ReturnType<typeof vi.fn>;
    };
    handlers: Record<string, (...args: unknown[]) => void>;
  } = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    localParticipant: {
      setMicrophoneEnabled: vi.fn(async () => undefined),
      setPermissions: vi.fn(async () => undefined),
    },
    handlers: {},
    on(event: string, handler: (...args: unknown[]) => void) {
      room.handlers[event] = handler;
    },
  };
  return room;
}

function fakeRoomWithoutPermissions() {
  const room = fakeRoom();
  return {
    connect: room.connect,
    disconnect: room.disconnect,
    on: room.on,
    localParticipant: { setMicrophoneEnabled: room.localParticipant.setMicrophoneEnabled },
  };
}

const tokenFetcher: TokenFetcher = async () => ({ url: 'wss://livekit.test', token: 'jwt-token' });

describe('LiveKitVoiceEngine', () => {
  it('connects with a server-minted token and reports the role', async () => {
    const room = fakeRoom();
    const engine = new LiveKitVoiceEngine({ createRoom: () => room }, tokenFetcher);
    const events: VoiceEvent[] = [];
    engine.on((event) => events.push(event));

    await engine.connect({ roomId: 'room-1', participantId: 'u_1', role: 'speaker' });

    expect(room.connect).toHaveBeenCalledWith('wss://livekit.test', 'jwt-token');
    expect(engine.status).toBe('connected');
    expect(events).toEqual([
      { type: 'connected', roomId: 'room-1', participantId: 'u_1', role: 'speaker' },
    ]);
  });

  it('requests publish rights only for speakers and hosts', async () => {
    const seen: boolean[] = [];
    const fetcher: TokenFetcher = async (input) => {
      seen.push(input.canPublish);
      return { url: 'wss://livekit.test', token: 't' };
    };

    await new LiveKitVoiceEngine({ createRoom: fakeRoom }, fetcher).connect({
      roomId: 'r',
      participantId: 'listener',
      role: 'listener',
    });
    await new LiveKitVoiceEngine({ createRoom: fakeRoom }, fetcher).connect({
      roomId: 'r',
      participantId: 'host',
      role: 'host',
    });

    expect(seen).toEqual([false, true]);
  });

  it('pushes mic and permission changes to the room', async () => {
    const room = fakeRoom();
    const engine = new LiveKitVoiceEngine({ createRoom: () => room }, tokenFetcher);
    const events: VoiceEvent[] = [];
    engine.on((event) => events.push(event));

    await engine.connect({ roomId: 'r', participantId: 'u', role: 'listener' });
    await engine.setMicrophoneEnabled(true);
    await engine.setRole('speaker');

    expect(room.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(true);
    expect(room.localParticipant.setPermissions).toHaveBeenCalledWith({ canPublish: true, canSubscribe: true });
    expect(events.slice(-2)).toEqual([
      { type: 'mic-changed', enabled: true },
      { type: 'role-changed', role: 'speaker', canPublish: true },
    ]);
    expect(engine.isMuted()).toBe(false);
  });

  it('rejoins with a fresh token when the SDK cannot change permissions', async () => {
    const rooms: ReturnType<typeof fakeRoomWithoutPermissions>[] = [];
    const fetcher = vi.fn(async () => ({ url: 'wss://livekit.test', token: 'fresh-token' }));
    const engine = new LiveKitVoiceEngine(
      {
        createRoom: () => {
          const room = fakeRoomWithoutPermissions();
          rooms.push(room);
          return room;
        },
      },
      fetcher,
    );

    await engine.connect({ roomId: 'r', participantId: 'u', role: 'listener' });
    await engine.setRole('speaker');

    expect(rooms).toHaveLength(2);
    expect(rooms[0].disconnect).toHaveBeenCalled();
    expect(rooms[1].connect).toHaveBeenCalledWith('wss://livekit.test', 'fresh-token');
    expect(fetcher).toHaveBeenLastCalledWith({ roomId: 'r', identity: 'u', canPublish: true });
    expect(engine.status).toBe('connected');
  });

  it('reports a token failure instead of hanging', async () => {
    const engine = new LiveKitVoiceEngine(
      { createRoom: fakeRoom },
      async () => {
        throw new Error('token endpoint down');
      },
    );
    const events: VoiceEvent[] = [];
    engine.on((event) => events.push(event));

    await engine.connect({ roomId: 'r', participantId: 'u', role: 'speaker' });

    expect(engine.status).toBe('idle');
    expect(events.at(-1)).toEqual({ type: 'error', message: 'token endpoint down' });
  });

  it('refuses mic control before connecting', async () => {
    const engine = new LiveKitVoiceEngine({ createRoom: fakeRoom }, tokenFetcher);
    const events: VoiceEvent[] = [];
    engine.on((event) => events.push(event));

    await engine.setMicrophoneEnabled(true);
    expect(events.at(-1)).toEqual({ type: 'error', message: 'Not connected to a room.' });
  });

  it('disconnects the room and announces it', async () => {
    const room = fakeRoom();
    const engine = new LiveKitVoiceEngine({ createRoom: () => room }, tokenFetcher);
    const events: VoiceEvent[] = [];
    engine.on((event) => events.push(event));

    await engine.connect({ roomId: 'r', participantId: 'u', role: 'listener' });
    await engine.disconnect('left-room');

    expect(room.disconnect).toHaveBeenCalled();
    expect(engine.status).toBe('disconnected');
    expect(events.at(-1)).toEqual({ type: 'disconnected', reason: 'left-room' });
  });
});

describe('selectVoiceEngine', () => {
  it('falls back to the mock engine without LiveKit wiring', () => {
    expect(selectVoiceEngine().constructor.name).toBe('MockVoiceEngine');
    expect(selectVoiceEngine({ livekit: { createRoom: fakeRoom } }).constructor.name).toBe('MockVoiceEngine');
  });

  it('uses LiveKit when both the connector and token fetcher exist', () => {
    const engine = selectVoiceEngine({ livekit: { createRoom: fakeRoom }, fetchToken: tokenFetcher });
    expect(engine).toBeInstanceOf(LiveKitVoiceEngine);
  });
});
