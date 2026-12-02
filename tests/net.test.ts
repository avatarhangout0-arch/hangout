import { describe, expect, it, vi } from 'vitest';

import { apiBaseUrlFromEnv, ApiError, HangoutApi, roomSocketUrl } from '../src/net/api';

interface Recorded {
  url: string;
  init: RequestInit;
}

function fakeFetch(responses: { status?: number; body?: unknown; raw?: string }[]) {
  const calls: Recorded[] = [];
  let index = 0;

  const impl = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    const payload = next.raw ?? JSON.stringify(next.body ?? {});
    return new Response(payload, { status: next.status ?? 200 });
  }) as unknown as typeof fetch;

  return { impl, calls };
}

describe('HangoutApi', () => {
  it('creates a session and reuses the token on later calls', async () => {
    const { impl, calls } = fakeFetch([
      { status: 201, body: { userId: 'u_1', name: 'Kai', role: 'user', token: 'tok', expiresInSeconds: 100 } },
      { body: { id: 'u_1', coins: 120 } },
    ]);
    const api = new HangoutApi({ baseUrl: 'http://localhost:8787/', fetchImpl: impl });

    const session = await api.createSession('Kai');
    expect(session.token).toBe('tok');
    expect(calls[0].url).toBe('http://localhost:8787/auth/session');

    await api.me();
    expect(calls[1].url).toBe('http://localhost:8787/me');
    expect((calls[1].init.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('raises ApiError with the server code and message', async () => {
    const { impl } = fakeFetch([{ status: 429, body: { error: 'daily-cap', message: 'Slow down' } }]);
    const api = new HangoutApi({ baseUrl: 'http://x', fetchImpl: impl });

    await expect(api.accrueTrust('guest-ada', 5)).rejects.toMatchObject({
      name: 'ApiError',
      status: 429,
      code: 'daily-cap',
      message: 'Slow down',
    });
    await expect(api.accrueTrust('guest-ada', 5)).rejects.toBeInstanceOf(ApiError);
  });

  it('turns an unreadable body into an ApiError instead of a JSON crash', async () => {
    const { impl } = fakeFetch([{ status: 502, raw: '<html>bad gateway</html>' }]);
    const api = new HangoutApi({ baseUrl: 'http://x', fetchImpl: impl });

    await expect(api.me()).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'unparsable-body',
    });
  });

  it('builds room queries only from provided values', async () => {
    const { impl, calls } = fakeFetch([{ body: { rooms: [] } }]);
    const api = new HangoutApi({ baseUrl: 'http://x', fetchImpl: impl });

    await api.rooms({ language: 'Hindi', hour: 21, community: 'diaspora' });
    expect(calls[0].url).toBe('http://x/rooms?language=Hindi&hour=21&community=diaspora');

    await api.rooms();
    expect(calls[1].url).toBe('http://x/rooms');
  });

  it('sends gift, report and purchase payloads as JSON', async () => {
    const { impl, calls } = fakeFetch([{ body: {} }, { body: {} }, { body: {} }]);
    const api = new HangoutApi({ baseUrl: 'http://x', token: 't', fetchImpl: impl });

    await api.gift({ roomId: 'room-1', giftId: 'coffee', hostId: 'host-1' });
    await api.report({ targetId: 'u_2', reason: 'harassment', detail: 'shouting' });
    await api.verifyPurchase('sandbox-1', 'ios');

    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      roomId: 'room-1',
      giftId: 'coffee',
      hostId: 'host-1',
    });
    expect(JSON.parse(String(calls[1].init.body))).toMatchObject({ reason: 'harassment' });
    expect(JSON.parse(String(calls[2].init.body))).toEqual({ receipt: 'sandbox-1', platform: 'ios' });
  });

  it('can swap tokens and clear them', async () => {
    const { impl, calls } = fakeFetch([{ body: {} }, { body: {} }]);
    const api = new HangoutApi({ baseUrl: 'http://x', token: 'first', fetchImpl: impl });

    await api.me();
    api.setToken('second');
    await api.me();

    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer first');
    expect((calls[1].init.headers as Record<string, string>).authorization).toBe('Bearer second');
  });
});

describe('connection helpers', () => {
  it('converts the API base to a websocket room URL', () => {
    expect(roomSocketUrl('http://localhost:8787', 'a.b-c', 'room-1')).toBe(
      'ws://localhost:8787/rooms/room-1?token=a.b-c',
    );
    expect(roomSocketUrl('https://api.hangout.app/', 'tok', 'room 2')).toBe(
      'wss://api.hangout.app/rooms/room%202?token=tok',
    );
  });

  it('only accepts http(s) API bases from env', () => {
    expect(apiBaseUrlFromEnv({ EXPO_PUBLIC_API_URL: 'http://localhost:8787/' })).toBe('http://localhost:8787');
    expect(apiBaseUrlFromEnv({ EXPO_PUBLIC_API_URL: 'https://api.example.com' })).toBe('https://api.example.com');
    expect(apiBaseUrlFromEnv({ EXPO_PUBLIC_API_URL: 'ws://nope' })).toBeNull();
    expect(apiBaseUrlFromEnv({})).toBeNull();
  });
});
