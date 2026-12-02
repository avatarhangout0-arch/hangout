import { describe, expect, it } from 'vitest';

import {
  bearerToken,
  DEV_SECRET,
  resolveSecret,
  signSession,
  TOKEN_TTL_SECONDS,
  verifySession,
} from '../server/auth';
import {
  inspectRoomToken,
  isLiveKitConfigured,
  liveKitConfigFromEnv,
  mintRoomToken,
  roomName,
  type LiveKitConfig,
} from '../server/livekit';

// Real clock: `nbf`/`exp` are checked against wall time by jsonwebtoken.
const now = Math.floor(Date.now() / 1000);

describe('session tokens', () => {
  it('round-trips identity and role', () => {
    const token = signSession({ sub: 'u_1', role: 'moderator', name: 'Moss' }, DEV_SECRET, now);
    expect(verifySession(token, DEV_SECRET)).toEqual({ sub: 'u_1', role: 'moderator', name: 'Moss' });
  });

  it('rejects tampered tokens and the wrong secret', () => {
    const token = signSession({ sub: 'u_1', role: 'user' }, DEV_SECRET, now);
    expect(verifySession(`${token}x`, DEV_SECRET)).toBeNull();
    expect(verifySession(token, 'another-secret-value-1234')).toBeNull();
    expect(verifySession('not-a-token', DEV_SECRET)).toBeNull();
  });

  it('rejects expired tokens', () => {
    const token = signSession({ sub: 'u_1', role: 'user' }, DEV_SECRET, now - TOKEN_TTL_SECONDS - 60);
    expect(verifySession(token, DEV_SECRET)).toBeNull();
  });

  it('refuses weak secrets', () => {
    expect(() => signSession({ sub: 'u', role: 'user' }, 'short', now)).toThrow(/at least/i);
  });

  it('fails closed in production instead of using the dev secret', () => {
    expect(() => resolveSecret(undefined, { NODE_ENV: 'production' } as unknown as NodeJS.ProcessEnv)).toThrow(
      /SESSION_SECRET is required/i,
    );
    expect(
      resolveSecret(undefined, {
        NODE_ENV: 'production',
        SESSION_SECRET: 'a-real-production-secret',
      } as unknown as NodeJS.ProcessEnv),
    ).toBe('a-real-production-secret');
    expect(() =>
      resolveSecret('short', { NODE_ENV: 'production' } as unknown as NodeJS.ProcessEnv),
    ).toThrow(/at least/i);
  });

  it('falls back to the dev secret outside production', () => {
    expect(resolveSecret(undefined, { NODE_ENV: 'development' } as unknown as NodeJS.ProcessEnv)).toBe(DEV_SECRET);
    expect(resolveSecret('explicit-secret-1234', {} as unknown as NodeJS.ProcessEnv)).toBe('explicit-secret-1234');
  });

  it('parses only bearer headers', () => {
    expect(bearerToken('Bearer abc.def-ghi_1')).toBe('abc.def-ghi_1');
    expect(bearerToken('bearer token')).toBe('token');
    expect(bearerToken('Basic abc')).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken('Bearer ')).toBeNull();
  });
});

describe('livekit tokens', () => {
  const config: LiveKitConfig = {
    apiKey: 'APIkey123',
    apiSecret: 'super-secret-livekit-value',
    url: 'wss://example.livekit.cloud',
  };

  it('mints a room-scoped token with explicit publish rights', () => {
    const token = mintRoomToken(config, { identity: 'u_1', room: 'room-1', canPublish: true }, now);
    const decoded = inspectRoomToken(token, config);

    expect(decoded?.sub).toBe('u_1');
    expect(decoded?.video.room).toBe(roomName('room-1'));
    expect(decoded?.video.roomJoin).toBe(true);
    expect(decoded?.video.canPublish).toBe(true);
    expect(decoded?.exp).toBe(now + 15 * 60);
  });

  it('withholds publish rights from listeners', () => {
    const token = mintRoomToken(config, { identity: 'u_2', room: 'room-1', canPublish: false }, now);
    expect(inspectRoomToken(token, config)?.video.canPublish).toBe(false);
  });

  it('cannot be read with a different secret', () => {
    const token = mintRoomToken(config, { identity: 'u_1', room: 'room-1', canPublish: true }, now);
    expect(inspectRoomToken(token, { ...config, apiSecret: 'a-different-livekit-secret' })).toBeNull();
  });

  it('only treats fully configured credentials as configured', () => {
    expect(isLiveKitConfigured(config)).toBe(true);
    expect(isLiveKitConfigured({ apiKey: 'a' })).toBe(false);
    expect(isLiveKitConfigured(null)).toBe(false);
  });

  it('reads config from the environment', () => {
    expect(
      liveKitConfigFromEnv({
        LIVEKIT_API_KEY: 'k',
        LIVEKIT_API_SECRET: 's',
        LIVEKIT_URL: 'wss://x',
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual({ apiKey: 'k', apiSecret: 's', url: 'wss://x' });
    expect(liveKitConfigFromEnv({} as unknown as NodeJS.ProcessEnv)).toBeNull();
  });
});
