import { AudioSession, registerGlobals } from '@livekit/react-native';
import { Room } from 'livekit-client';

import type { LiveKitConnector, LiveKitRoomLike } from './LiveKitVoiceEngine';

/**
 * Real LiveKit transport for iOS and Android.
 *
 * `registerGlobals()` installs the WebRTC globals the SDK needs and must run
 * once before any Room is created. The audio session is started per connection
 * so the OS routes playback to the speaker and keeps the mic alive in the
 * background, then stopped when the room is left.
 *
 * Only reachable from native bundles: the base `livekitRuntime.ts` is what web
 * and Node resolve, and it returns null.
 */

let registered = false;

type RoomEventBinding = (event: string, handler: (...args: unknown[]) => void) => void;

export function createLiveKitConnector(): LiveKitConnector | null {
  if (!registered) {
    registerGlobals();
    registered = true;
  }

  return {
    createRoom(): LiveKitRoomLike {
      const room = new Room({ adaptiveStream: true, dynacast: true });
      const on = room.on.bind(room) as unknown as RoomEventBinding;
      const off = room.off.bind(room) as unknown as RoomEventBinding;

      return {
        connect: async (url, token) => {
          await AudioSession.startAudioSession();
          await room.connect(url, token);
        },
        disconnect: async () => {
          await room.disconnect();
          await AudioSession.stopAudioSession();
        },
        localParticipant: {
          // Permissions live in the access token, so `LiveKitVoiceEngine` mints a
          // new one when a listener is promoted to speaker.
          setMicrophoneEnabled: (enabled) => room.localParticipant.setMicrophoneEnabled(enabled),
        },
        on,
        off,
      };
    },
  };
}
