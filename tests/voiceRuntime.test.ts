import { describe, expect, it, vi } from 'vitest';

import type { SessionResponse, VoiceTokenResponse } from '../src/net/api';
import {
  LiveKitVoiceEngine,
  type LiveKitConnector,
  type LiveKitRoomLike,
} from '../src/voice/LiveKitVoiceEngine';
import { createVoiceRuntime } from '../src/voice/runtime';
import { MockVoiceEngine, type VoiceEvent } from '../src/voice/VoiceEngine';

function fakeRoom(): LiveKitRoomLike {
  return {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    localParticipant: { setMicrophoneEnabled: vi.fn(async () => undefined) },
    on: vi.fn(),
  };
}

const connector: LiveKitConnector = { createRoom: () => fakeRoom() };

function fakeApi() {
  return {
    createSession: vi.fn(
      async (): Promise<SessionResponse> => ({
        userId: 'u_1',
        name: 'Guest',
        role: 'user',
        token: 'session-token',
        expiresInSeconds: 43_200,
      }),
    ),
    voiceToken: vi.fn(
      async (): Promise<VoiceTokenResponse> => ({
        mode: 'livekit',
        url: 'wss://livekit.test',
        token: 'livekit-jwt',
      }),
    ),
  };
}

const env = { EXPO_PUBLIC_API_URL: 'http://127.0.0.1:8787', EXPO_PUBLIC_LIVEKIT: '1' };

describe('createVoiceRuntime', () => {
  it('keeps the mock engine unless LiveKit is explicitly enabled', () => {
    const api = fakeApi();
    const runtime = createVoiceRuntime({ connector, api, env: { EXPO_PUBLIC_API_URL: 'http://x' } });

    expect(runtime.mode).toBe('mock');
    expect(runtime.engine).toBeInstanceOf(MockVoiceEngine);
    expect(runtime.reason).toMatch(/EXPO_PUBLIC_LIVEKIT/);
    expect(api.createSession).not.toHaveBeenCalled();
  });

  it('keeps the mock engine where native WebRTC is unavailable', () => {
    const runtime = createVoiceRuntime({ connector: null, api: fakeApi(), env });

    expect(runtime.mode).toBe('mock');
    expect(runtime.engine).toBeInstanceOf(MockVoiceEngine);
    expect(runtime.reason).toMatch(/native module/i);
  });

  it('needs an API base URL before it will fetch tokens', () => {
    const runtime = createVoiceRuntime({ connector, api: fakeApi(), env: { EXPO_PUBLIC_LIVEKIT: '1' } });

    expect(runtime.mode).toBe('mock');
    expect(runtime.reason).toMatch(/EXPO_PUBLIC_API_URL/);
  });

  it('joins with a server-minted LiveKit token when fully configured', async () => {
    const api = fakeApi();
    const runtime = createVoiceRuntime({ connector, api, env });
    const events: VoiceEvent[] = [];
    runtime.engine.on((event) => events.push(event));

    expect(runtime.mode).toBe('livekit');
    expect(runtime.engine).toBeInstanceOf(LiveKitVoiceEngine);

    await runtime.engine.connect({ roomId: 'room-1', participantId: 'u_1', role: 'speaker' });

    expect(api.createSession).toHaveBeenCalledWith('Guest');
    expect(api.voiceToken).toHaveBeenCalledWith('room-1', true);
    expect(runtime.engine.status).toBe('connected');
    expect(events.at(-1)).toEqual({
      type: 'connected',
      roomId: 'room-1',
      participantId: 'u_1',
      role: 'speaker',
    });
  });

  it('creates one anonymous session across several rooms', async () => {
    const api = fakeApi();
    const runtime = createVoiceRuntime({ connector, api, env });

    await runtime.engine.connect({ roomId: 'a', participantId: 'u', role: 'listener' });
    await runtime.engine.disconnect();
    await runtime.engine.connect({ roomId: 'b', participantId: 'u', role: 'listener' });

    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.voiceToken).toHaveBeenCalledTimes(2);
  });

  it('reports the server reason when LiveKit is not configured there', async () => {
    const api = fakeApi();
    api.voiceToken.mockResolvedValueOnce({
      mode: 'mock',
      reason: 'LiveKit is not configured on this server.',
    });
    const runtime = createVoiceRuntime({ connector, api, env });
    const events: VoiceEvent[] = [];
    runtime.engine.on((event) => events.push(event));

    await runtime.engine.connect({ roomId: 'room-1', participantId: 'u', role: 'listener' });

    expect(events.at(-1)).toEqual({ type: 'error', message: 'LiveKit is not configured on this server.' });
    expect(runtime.engine.status).toBe('idle');
  });

  it('retries the session after a failed sign-in instead of caching the failure', async () => {
    const api = fakeApi();
    api.createSession.mockRejectedValueOnce(new Error('server offline'));
    const runtime = createVoiceRuntime({ connector, api, env });
    const events: VoiceEvent[] = [];
    runtime.engine.on((event) => events.push(event));

    await runtime.engine.connect({ roomId: 'room-1', participantId: 'u', role: 'listener' });
    await runtime.engine.connect({ roomId: 'room-1', participantId: 'u', role: 'listener' });

    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(events.map((event) => event.type)).toEqual(['error', 'connected']);
  });
});
