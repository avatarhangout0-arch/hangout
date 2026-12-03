import type { LiveKitConnector } from './LiveKitVoiceEngine';

/**
 * Web/Node fallback. `@livekit/react-native` ships native WebRTC code, so the
 * `.native.ts` sibling replaces this file on iOS and Android. Metro resolves
 * platform extensions before this base file, which keeps the web bundle and the
 * Node test suite free of native modules.
 */
export function createLiveKitConnector(): LiveKitConnector | null {
  return null;
}
