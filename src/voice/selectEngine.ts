import { LiveKitVoiceEngine, type LiveKitConnector, type TokenFetcher } from './LiveKitVoiceEngine';
import { MockVoiceEngine, type VoiceEngine } from './VoiceEngine';

/**
 * Chooses the voice backend.
 *
 * `App.tsx` (or any future bootstrap) passes a LiveKit connector and token
 * fetcher once `@livekit/react-native` / `livekit-client` is installed and
 * `EXPO_PUBLIC_API_URL` points at the Hangout server. Without them the app keeps
 * the in-memory engine so the demo still runs.
 */
export function selectVoiceEngine(options: { livekit?: LiveKitConnector; fetchToken?: TokenFetcher } = {}): VoiceEngine {
  if (options.livekit && options.fetchToken) {
    return new LiveKitVoiceEngine(options.livekit, options.fetchToken);
  }
  return new MockVoiceEngine();
}
