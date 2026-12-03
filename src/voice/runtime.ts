import { HangoutApi, apiBaseUrlFromEnv } from '../net/api';

import type { LiveKitConnector, TokenFetcher } from './LiveKitVoiceEngine';
import { createLiveKitConnector } from './livekitRuntime';
import { selectVoiceEngine } from './selectEngine';
import type { VoiceEngine } from './VoiceEngine';

/**
 * Decides, per room mount, whether this build talks to LiveKit or stays on the
 * in-memory engine.
 *
 * LiveKit is opt-in and fails soft: the flag, the native connector and the API
 * base URL all have to be present, otherwise the app keeps working with the mock
 * engine and reports why. That means a demo build without credentials never
 * loses audio silently — it simply does not try.
 */

export interface VoiceRuntime {
  engine: VoiceEngine;
  mode: 'mock' | 'livekit';
  reason?: string;
}

export interface VoiceRuntimeOptions {
  env?: Record<string, string | undefined>;
  /** Injected in tests; defaults to the platform-specific connector. */
  connector?: LiveKitConnector | null;
  api?: Pick<HangoutApi, 'createSession' | 'voiceToken'>;
  displayName?: string;
}

export function createVoiceRuntime(options: VoiceRuntimeOptions = {}): VoiceRuntime {
  const env = options.env ?? process.env;
  const connector = options.connector !== undefined ? options.connector : createLiveKitConnector();
  const baseUrl = apiBaseUrlFromEnv(env);

  if (env.EXPO_PUBLIC_LIVEKIT !== '1') {
    return { engine: selectVoiceEngine(), mode: 'mock', reason: 'Set EXPO_PUBLIC_LIVEKIT=1 to use LiveKit.' };
  }
  if (!connector) {
    return {
      engine: selectVoiceEngine(),
      mode: 'mock',
      reason: 'LiveKit native module is unavailable on this platform.',
    };
  }
  if (!baseUrl) {
    return { engine: selectVoiceEngine(), mode: 'mock', reason: 'EXPO_PUBLIC_API_URL is not set.' };
  }

  const api = options.api ?? new HangoutApi({ baseUrl });
  let session: Promise<void> | null = null;

  /**
   * One anonymous session per engine. A failed attempt is cleared so a retry
   * (say, after the server comes back) can succeed instead of replaying the
   * rejection forever.
   */
  function ensureSession(): Promise<void> {
    if (!session) {
      session = api
        .createSession(options.displayName ?? 'Guest')
        .then(() => undefined)
        .catch((error: unknown) => {
          session = null;
          throw error;
        });
    }
    return session;
  }

  const fetchToken: TokenFetcher = async ({ roomId, canPublish }) => {
    await ensureSession();
    const response = await api.voiceToken(roomId, canPublish);
    const { url, token } = response;
    if (response.mode !== 'livekit' || !url || !token) {
      throw new Error(response.reason ?? 'LiveKit is not configured on the server.');
    }
    return { url, token };
  };

  return { engine: selectVoiceEngine({ livekit: connector, fetchToken }), mode: 'livekit' };
}
