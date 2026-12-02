import { canPublish, type VoiceEngine, type VoiceEngineConfig, type VoiceEngineStatus, type VoiceEvent, type VoiceRole } from './VoiceEngine';

/**
 * LiveKit implementation of the voice boundary.
 *
 * The SDK is injected (`connector`) instead of imported so this module stays
 * testable on Node and so the React Native package can be swapped for the web
 * one without touching this file. Wire it in `createVoiceEngine` once
 * `EXPO_PUBLIC_LIVEKIT_URL` and `EXPO_PUBLIC_API_URL` exist.
 */

export interface LiveKitParticipantLike {
  setMicrophoneEnabled(enabled: boolean): Promise<unknown>;
  setPermissions?(permissions: { canPublish: boolean; canSubscribe: boolean }): Promise<unknown>;
}

export interface LiveKitRoomLike {
  connect(url: string, token: string): Promise<void>;
  disconnect(): Promise<void>;
  localParticipant: LiveKitParticipantLike;
  on(event: string, handler: (...args: unknown[]) => void): void;
  off?(event: string, handler: (...args: unknown[]) => void): void;
}

export interface LiveKitConnector {
  createRoom(): LiveKitRoomLike;
}

export interface TokenFetcher {
  (input: { roomId: string; identity: string; canPublish: boolean }): Promise<{ url: string; token: string }>;
}

export class LiveKitVoiceEngine implements VoiceEngine {
  status: VoiceEngineStatus = 'idle';

  private listeners = new Set<(event: VoiceEvent) => void>();
  private room: LiveKitRoomLike | null = null;
  private config: VoiceEngineConfig | null = null;
  private muted = false;

  constructor(
    private readonly connector: LiveKitConnector,
    private readonly fetchToken: TokenFetcher,
  ) {}

  on(listener: (event: VoiceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: VoiceEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  async connect(config: VoiceEngineConfig): Promise<void> {
    this.status = 'connecting';
    this.config = config;

    try {
      const credentials = await this.fetchToken({
        roomId: config.roomId,
        identity: config.participantId,
        canPublish: canPublish(config.role),
      });

      const room = this.connector.createRoom();
      room.on('disconnected', () => {
        this.status = 'disconnected';
        this.emit({ type: 'disconnected', reason: 'room-closed' });
      });
      room.on('participantDisconnected', (participant) => {
        const identity = String((participant as { identity?: string })?.identity ?? '');
        if (identity) this.emit({ type: 'role-changed', role: config.role, canPublish: canPublish(config.role) });
      });

      await room.connect(credentials.url, credentials.token);
      this.room = room;
      this.status = 'connected';
      this.emit({
        type: 'connected',
        roomId: config.roomId,
        participantId: config.participantId,
        role: config.role,
      });
    } catch (error) {
      this.status = 'idle';
      this.emit({ type: 'error', message: error instanceof Error ? error.message : 'Could not join the room.' });
    }
  }

  async disconnect(reason?: string): Promise<void> {
    if (this.room) {
      try {
        await this.room.disconnect();
      } catch {
        // The SDK throws when the room is already gone; that is fine.
      }
    }
    this.room = null;
    this.status = 'disconnected';
    this.emit({ type: 'disconnected', reason });
  }

  async setRole(role: VoiceRole): Promise<void> {
    if (!this.room || !this.config) {
      this.emit({ type: 'error', message: 'Not connected to a room.' });
      return;
    }
    this.config = { ...this.config, role };

    if (this.room.localParticipant.setPermissions) {
      await this.room.localParticipant.setPermissions({ canPublish: canPublish(role), canSubscribe: true });
    }
    this.emit({ type: 'role-changed', role, canPublish: canPublish(role) });
  }

  async setMicrophoneEnabled(enabled: boolean): Promise<void> {
    if (!this.room) {
      this.emit({ type: 'error', message: 'Not connected to a room.' });
      return;
    }
    this.muted = !enabled;
    await this.room.localParticipant.setMicrophoneEnabled(enabled);
    this.emit({ type: 'mic-changed', enabled });
  }

  simulateSpeech(level: number): void {
    if (!this.config || this.status !== 'connected') return;
    this.emit({ type: 'speaking', participantId: this.config.participantId, level: Math.max(0, Math.min(1, level)) });
  }

  isMuted(): boolean {
    return this.muted;
  }
}
