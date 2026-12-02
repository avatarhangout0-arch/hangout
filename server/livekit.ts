import jwt from 'jsonwebtoken';

/**
 * LiveKit access tokens.
 *
 * The app never holds a LiveKit API secret. It calls this server, which mints a
 * short-lived token scoped to one room with explicit publish rights — the
 * difference between "listener" and "speaker" is decided here, not in the client.
 */

export interface LiveKitConfig {
  apiKey: string;
  apiSecret: string;
  /** wss://your-project.livekit.cloud */
  url: string;
}

export interface RoomTokenInput {
  identity: string;
  name?: string;
  room: string;
  canPublish: boolean;
  ttlSeconds?: number;
  metadata?: Record<string, unknown>;
}

export const DEFAULT_TOKEN_TTL = 60 * 15;

export function isLiveKitConfigured(config: Partial<LiveKitConfig> | null | undefined): config is LiveKitConfig {
  return Boolean(config?.apiKey && config?.apiSecret && config?.url);
}

export function liveKitConfigFromEnv(env: NodeJS.ProcessEnv): LiveKitConfig | null {
  const apiKey = env.LIVEKIT_API_KEY;
  const apiSecret = env.LIVEKIT_API_SECRET;
  const url = env.LIVEKIT_URL;
  if (!apiKey || !apiSecret || !url) return null;
  return { apiKey, apiSecret, url };
}

export function roomName(roomId: string): string {
  return `hangout-${roomId}`;
}

export function mintRoomToken(
  config: LiveKitConfig,
  input: RoomTokenInput,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const ttl = input.ttlSeconds ?? DEFAULT_TOKEN_TTL;
  const payload = {
    iss: config.apiKey,
    sub: input.identity,
    name: input.name ?? input.identity,
    nbf: nowSeconds - 5,
    exp: nowSeconds + ttl,
    jti: `${input.room}-${input.identity}-${nowSeconds}`,
    metadata: JSON.stringify(input.metadata ?? {}),
    video: {
      roomJoin: true,
      room: roomName(input.room),
      canPublish: input.canPublish,
      canSubscribe: true,
      canPublishData: true,
    },
  };

  return jwt.sign(payload, config.apiSecret, { algorithm: 'HS256' });
}

export interface DecodedRoomToken {
  sub: string;
  exp: number;
  video: { room: string; roomJoin: boolean; canPublish: boolean; canSubscribe: boolean };
}

/** Used by tests and by ops tooling to inspect what was granted. */
export function inspectRoomToken(token: string, config: LiveKitConfig): DecodedRoomToken | null {
  try {
    const decoded = jwt.verify(token, config.apiSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    const video = decoded.video as DecodedRoomToken['video'] | undefined;
    if (!decoded.sub || !video) return null;
    return { sub: decoded.sub, exp: Number(decoded.exp), video };
  } catch {
    return null;
  }
}
