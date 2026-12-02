import type { EconomyState } from '../domain/economy';
import type { VoiceSession } from '../domain/guardrails';
import type { SafetySettings } from '../domain/safety';
import type { TrustLedger, UnlockSide } from '../domain/trust';
import type { Profile } from '../domain/types';

/**
 * Persistence layer.
 *
 * Only the parts of state that must survive an app restart are written: profile,
 * trust ledger, safety settings, wallet, block list, voice sessions and the age
 * gate. Routes, drafts and notices stay ephemeral on purpose.
 *
 * Storage is abstracted so the same code runs against AsyncStorage on device, an
 * in-memory store in tests, and a future server sync without changes.
 */

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const STORAGE_KEY = 'hangout.persisted.v1';
export const STATE_VERSION = 1;

export interface PersistedState {
  version: number;
  profile: Profile | null;
  trust: TrustLedger;
  safety: SafetySettings;
  economy: EconomyState;
  blocked: string[];
  sessions: VoiceSession[];
  ageVerified: boolean;
}

export interface PersistableSource {
  profile: Profile | null;
  trust: TrustLedger;
  safety: SafetySettings;
  economy: EconomyState;
  blocked: string[];
  sessions: VoiceSession[];
  ageVerified: boolean;
}

export function toPersisted(source: PersistableSource): PersistedState {
  return {
    version: STATE_VERSION,
    profile: source.profile,
    trust: source.trust,
    safety: source.safety,
    economy: source.economy,
    blocked: source.blocked,
    sessions: source.sessions,
    ageVerified: source.ageVerified,
  };
}

export function serialize(source: PersistableSource): string {
  return JSON.stringify(toPersisted(source));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberMap(value: unknown): Record<string, number> | null {
  if (!isRecord(value)) return null;
  const output: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) return null;
    output[key] = entry;
  }
  return output;
}

function stringArrayMap(value: unknown): Record<string, string[]> | null {
  if (!isRecord(value)) return null;
  const output: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!Array.isArray(entry) || entry.some((item) => typeof item !== 'string')) return null;
    output[key] = entry as string[];
  }
  return output;
}

/**
 * Parses stored JSON defensively: a corrupt blob, a version bump or a shape
 * change returns null so the caller keeps its defaults instead of crashing.
 */
export function parse(raw: string | null): PersistedState | null {
  if (!raw) return null;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(data) || data.version !== STATE_VERSION) return null;

  const trust = data.trust;
  const safety = data.safety;
  const economy = data.economy;

  if (!isRecord(trust)) return null;
  const minutes = numberMap(trust.minutes);
  const rawRequests = stringArrayMap(trust.requests);
  if (!minutes || !rawRequests) return null;

  // Unknown side values are dropped rather than trusted.
  const requests: Record<string, UnlockSide[]> = {};
  for (const [peerId, sides] of Object.entries(rawRequests)) {
    requests[peerId] = sides.filter((side): side is UnlockSide => side === 'me' || side === 'peer');
  }

  if (!isRecord(safety)) return null;
  const safetyKeys: (keyof SafetySettings)[] = ['faceBlur', 'voiceModeration', 'autoMute', 'hostReview'];
  if (safetyKeys.some((key) => typeof safety[key] !== 'boolean')) return null;

  if (!isRecord(economy)) return null;
  if (typeof economy.coins !== 'number' || !Number.isFinite(economy.coins)) return null;
  if (economy.coins < 0) return null;
  if (!Array.isArray(economy.ownedCosmetics) || economy.ownedCosmetics.some((item) => typeof item !== 'string')) {
    return null;
  }
  const priorityUntil = economy.priorityUntil;
  if (priorityUntil !== null && typeof priorityUntil !== 'number') return null;
  if (typeof economy.hostEarnings !== 'number' || typeof economy.spent !== 'number') return null;

  const profile = data.profile;
  if (profile !== null) {
    if (!isRecord(profile)) return null;
    if (typeof profile.id !== 'string' || typeof profile.displayName !== 'string') return null;
    if (typeof profile.verifiedAt !== 'number') return null;
  }

  if (!Array.isArray(data.blocked) || data.blocked.some((item) => typeof item !== 'string')) return null;
  if (!Array.isArray(data.sessions)) return null;

  const sessions: VoiceSession[] = [];
  for (const entry of data.sessions) {
    if (!isRecord(entry)) return null;
    if (
      typeof entry.id !== 'string' ||
      typeof entry.peerId !== 'string' ||
      typeof entry.minutes !== 'number' ||
      typeof entry.at !== 'number'
    ) {
      return null;
    }
    sessions.push({ id: entry.id, peerId: entry.peerId, minutes: entry.minutes, at: entry.at });
  }

  return {
    version: STATE_VERSION,
    profile: (profile as unknown as Profile | null) ?? null,
    trust: { minutes, requests },
    safety: safety as unknown as SafetySettings,
    economy: economy as unknown as EconomyState,
    blocked: data.blocked as string[],
    sessions,
    ageVerified: data.ageVerified === true,
  };
}

export async function load(store: KeyValueStore): Promise<PersistedState | null> {
  try {
    return parse(await store.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export async function save(store: KeyValueStore, source: PersistableSource): Promise<boolean> {
  try {
    await store.setItem(STORAGE_KEY, serialize(source));
    return true;
  } catch {
    return false;
  }
}

export async function clear(store: KeyValueStore): Promise<void> {
  try {
    await store.removeItem(STORAGE_KEY);
  } catch {
    // Clearing storage must never surface to the user.
  }
}

/** Test/dev store. */
export class MemoryStore implements KeyValueStore {
  private data = new Map<string, string>();

  constructor(seed: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(seed)) this.data.set(key, value);
  }

  async getItem(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.data.delete(key);
  }

  size(): number {
    return this.data.size;
  }
}
