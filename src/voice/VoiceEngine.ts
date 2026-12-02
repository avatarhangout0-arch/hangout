/**
 * Voice transport boundary.
 *
 * The UI only ever talks to `VoiceEngine`. Today the app runs
 * `MockVoiceEngine`, which keeps every call the real SDK would receive so the
 * room logic can be exercised and tested without a media server or API keys.
 *
 * Wiring LiveKit in a production build means adding `@livekit/react-native`
 * (or Agora) and implementing the same five methods:
 *   connect        -> Room.connect(url, token) with a short-lived server token
 *   disconnect     -> Room.disconnect(), release the mic
 *   setRole        -> LocalParticipant.setPermissions({ canPublish })
 *   setMic         -> LocalParticipant.setMicrophoneEnabled(bool)
 *   on             -> RoomEvent.* subscriptions mapped onto VoiceEvent
 * No UI code changes.
 */

export type VoiceRole = 'host' | 'speaker' | 'listener';

export type VoiceEvent =
  | { type: 'connected'; roomId: string; participantId: string; role: VoiceRole }
  | { type: 'disconnected'; reason?: string }
  | { type: 'role-changed'; role: VoiceRole; canPublish: boolean }
  | { type: 'mic-changed'; enabled: boolean }
  | { type: 'speaking'; participantId: string; level: number }
  | { type: 'error'; message: string };

export type VoiceEngineStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface VoiceEngineConfig {
  roomId: string;
  participantId: string;
  role: VoiceRole;
}

export interface VoiceEngine {
  readonly status: VoiceEngineStatus;
  connect(config: VoiceEngineConfig): Promise<void>;
  disconnect(reason?: string): Promise<void>;
  setRole(role: VoiceRole): Promise<void>;
  setMicrophoneEnabled(enabled: boolean): Promise<void>;
  on(listener: (event: VoiceEvent) => void): () => void;
  /** Test/demo helper: pushes a fake speaking level for the local user. */
  simulateSpeech(level: number): void;
}

const CAN_PUBLISH: Record<VoiceRole, boolean> = {
  host: true,
  speaker: true,
  listener: false,
};

export class MockVoiceEngine implements VoiceEngine {
  status: VoiceEngineStatus = 'idle';

  private listeners = new Set<(event: VoiceEvent) => void>();
  private config: VoiceEngineConfig | null = null;

  /** Every call the real SDK would receive, in order — used by tests. */
  readonly calls: string[] = [];

  on(listener: (event: VoiceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: VoiceEvent) {
    this.listeners.forEach((listener) => listener(event));
  }

  async connect(config: VoiceEngineConfig): Promise<void> {
    this.calls.push(`connect:${config.roomId}:${config.role}`);
    this.status = 'connecting';
    this.config = config;
    this.status = 'connected';
    this.emit({
      type: 'connected',
      roomId: config.roomId,
      participantId: config.participantId,
      role: config.role,
    });
  }

  async disconnect(reason?: string): Promise<void> {
    this.calls.push('disconnect');
    this.status = 'disconnected';
    this.config = null;
    this.emit({ type: 'disconnected', reason });
  }

  async setRole(role: VoiceRole): Promise<void> {
    if (this.status !== 'connected' || !this.config) {
      this.emit({ type: 'error', message: 'Not connected to a room.' });
      return;
    }
    this.calls.push(`setRole:${role}`);
    this.config = { ...this.config, role };
    this.emit({ type: 'role-changed', role, canPublish: CAN_PUBLISH[role] });
  }

  async setMicrophoneEnabled(enabled: boolean): Promise<void> {
    if (this.status !== 'connected') {
      this.emit({ type: 'error', message: 'Not connected to a room.' });
      return;
    }
    this.calls.push(`mic:${enabled ? 'on' : 'off'}`);
    this.emit({ type: 'mic-changed', enabled });
  }

  simulateSpeech(level: number): void {
    if (this.status !== 'connected' || !this.config) return;
    this.emit({
      type: 'speaking',
      participantId: this.config.participantId,
      level: Math.max(0, Math.min(1, level)),
    });
  }
}

export function createVoiceEngine(): VoiceEngine {
  // Swap for LiveKitVoiceEngine once `EXPO_PUBLIC_LIVEKIT_URL` and a token
  // endpoint exist; nothing in the UI depends on which backend is behind this.
  return new MockVoiceEngine();
}

export function canPublish(role: VoiceRole): boolean {
  return CAN_PUBLISH[role];
}
