/**
 * Typed client for the Hangout server.
 *
 * The app is usable offline (everything local falls back to seed data), so every
 * call here is opt-in: screens decide whether to talk to the server or stay
 * local. That keeps the demo runnable with no backend while making the real path
 * a one-line switch per feature.
 */

export type FetchLike = typeof fetch;

export interface ApiOptions {
  baseUrl: string;
  token?: string;
  fetchImpl?: FetchLike;
}

export interface SessionResponse {
  userId: string;
  name: string;
  role: 'user' | 'moderator';
  token: string;
  expiresInSeconds: number;
}

export interface MeResponse {
  id: string;
  name: string;
  role: 'user' | 'moderator';
  coins: number;
  spent: number;
  hostEarnings: number;
  blocked: string[];
}

export interface VoiceTokenResponse {
  mode: 'mock' | 'livekit';
  url?: string;
  token?: string;
  reason?: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class HangoutApi {
  private token?: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: ApiOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.token = options.token;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  setToken(token: string | undefined): void {
    this.token = token;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.token) headers.authorization = `Bearer ${this.token}`;

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, { ...init, headers });
    const text = await response.text();

    // Proxies and captive portals return HTML; that must surface as an ApiError,
    // not as a JSON SyntaxError that looks like an app crash.
    let body: Record<string, unknown> = {};
    if (text) {
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new ApiError(
          response.status,
          'unparsable-body',
          `Unexpected response from the server (${response.status}).`,
        );
      }
    }

    if (!response.ok) {
      throw new ApiError(response.status, String(body.error ?? 'error'), String(body.message ?? response.statusText));
    }
    return body as T;
  }

  async createSession(name = 'Guest'): Promise<SessionResponse> {
    const session = await this.request<SessionResponse>('/auth/session', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    this.token = session.token;
    return session;
  }

  me(): Promise<MeResponse> {
    return this.request<MeResponse>('/me');
  }

  rooms(params: { language?: string; hour?: number; community?: string } = {}): Promise<{ rooms: unknown[] }> {
    const query = new URLSearchParams();
    if (params.language) query.set('language', params.language);
    if (params.hour !== undefined) query.set('hour', String(params.hour));
    if (params.community) query.set('community', params.community);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return this.request<{ rooms: unknown[] }>(`/rooms${suffix}`);
  }

  voiceToken(roomId: string, canPublish: boolean): Promise<VoiceTokenResponse> {
    return this.request<VoiceTokenResponse>('/voice/token', {
      method: 'POST',
      body: JSON.stringify({ roomId, canPublish }),
    });
  }

  gift(input: { roomId: string; giftId: string; hostId: string }): Promise<{ ok: boolean; coins: number; message: string }> {
    return this.request('/gifts', { method: 'POST', body: JSON.stringify(input) });
  }

  report(input: { targetId: string; reason: string; detail?: string }): Promise<{ message: string; autoHidden: boolean }> {
    return this.request('/reports', { method: 'POST', body: JSON.stringify(input) });
  }

  verifyPurchase(receipt: string, platform: 'ios' | 'android' | 'web'): Promise<{ ok: boolean; coins: number; duplicate: boolean }> {
    return this.request('/purchases/verify', { method: 'POST', body: JSON.stringify({ receipt, platform }) });
  }

  accrueTrust(peerId: string, minutes: number): Promise<{ granted: number }> {
    return this.request('/trust/accrue', { method: 'POST', body: JSON.stringify({ peerId, minutes }) });
  }

  block(userId: string): Promise<{ blocked: string[] }> {
    return this.request(`/users/${encodeURIComponent(userId)}/block`, { method: 'POST', body: '{}' });
  }
}

export function apiBaseUrlFromEnv(env: Record<string, string | undefined>): string | null {
  const url = env.EXPO_PUBLIC_API_URL;
  return url && /^https?:\/\//.test(url) ? url.replace(/\/$/, '') : null;
}

/** WebSocket URL for a room, carrying the session token. */
export function roomSocketUrl(baseUrl: string, token: string, roomId: string): string {
  const ws = baseUrl.replace(/\/$/, '').replace(/^http/, 'ws');
  return `${ws}/rooms/${encodeURIComponent(roomId)}?token=${encodeURIComponent(token)}`;
}
