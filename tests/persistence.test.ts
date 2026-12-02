import { describe, expect, it } from 'vitest';

import { createProfile } from '../src/domain/avatar';
import { createEconomy } from '../src/domain/economy';
import { DEFAULT_SAFETY } from '../src/domain/safety';
import { createTrustLedger } from '../src/domain/trust';
import {
  clear,
  load,
  MemoryStore,
  parse,
  save,
  serialize,
  STATE_VERSION,
  STORAGE_KEY,
  toPersisted,
  type KeyValueStore,
  type PersistableSource,
} from '../src/state/persistence';

const profile = createProfile({
  id: 'u1',
  displayName: 'Kai',
  avatarId: 'comet',
  themeId: 'gold',
  voiceProfile: 'mid',
  verifiedAt: 1_700_000_000_000,
});

const source: PersistableSource = {
  profile,
  trust: createTrustLedger(),
  safety: DEFAULT_SAFETY,
  economy: { ...createEconomy(), coins: 340, ownedCosmetics: ['cosmic-aura'], hostEarnings: 55 },
  blocked: ['guest-lena'],
  sessions: [{ id: 's1', peerId: 'guest-ada', minutes: 12, at: 1_700_000_000_000 }],
  ageVerified: true,
};

describe('serialize and parse', () => {
  it('round-trips a full state', () => {
    const parsed = parse(serialize(source));
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(STATE_VERSION);
    expect(parsed?.profile?.displayName).toBe('Kai');
    expect(parsed?.economy.coins).toBe(340);
    expect(parsed?.economy.ownedCosmetics).toEqual(['cosmic-aura']);
    expect(parsed?.trust.minutes['guest-ada']).toBe(14);
    expect(parsed?.blocked).toEqual(['guest-lena']);
    expect(parsed?.sessions).toHaveLength(1);
    expect(parsed?.ageVerified).toBe(true);
  });

  it('marks version and keeps profile-null states valid', () => {
    const parsed = parse(serialize({ ...source, profile: null }));
    expect(parsed?.profile).toBeNull();
    expect(toPersisted(source).version).toBe(STATE_VERSION);
  });

  it('returns null for corrupt or missing data instead of throwing', () => {
    expect(parse(null)).toBeNull();
    expect(parse('')).toBeNull();
    expect(parse('{not json')).toBeNull();
    expect(parse('[1,2,3]')).toBeNull();
  });

  it('rejects a different state version', () => {
    const blob = JSON.parse(serialize(source));
    blob.version = STATE_VERSION + 1;
    expect(parse(JSON.stringify(blob))).toBeNull();
  });

  it('rejects malformed sections', () => {
    const blob = JSON.parse(serialize(source));
    expect(parse(JSON.stringify({ ...blob, trust: {} }))).toBeNull();
    expect(parse(JSON.stringify({ ...blob, safety: { faceBlur: true } }))).toBeNull();
    expect(parse(JSON.stringify({ ...blob, economy: { ...blob.economy, coins: -5 } }))).toBeNull();
    expect(parse(JSON.stringify({ ...blob, blocked: ['ok', 3] }))).toBeNull();
    expect(parse(JSON.stringify({ ...blob, sessions: [{ id: 'x' }] }))).toBeNull();
  });

  it('treats a non-boolean age flag as false', () => {
    const blob = JSON.parse(serialize(source));
    blob.ageVerified = 'yes';
    expect(parse(JSON.stringify(blob))?.ageVerified).toBe(false);
  });
});

describe('storage adapter', () => {
  it('saves and loads through the key/value store', async () => {
    const store = new MemoryStore();
    expect(await save(store, source)).toBe(true);
    expect(store.size()).toBe(1);
    expect(await store.getItem(STORAGE_KEY)).toBeTruthy();

    const loaded = await load(store);
    expect(loaded?.profile?.id).toBe('u1');
    expect(loaded?.ageVerified).toBe(true);
  });

  it('returns null when nothing is stored', async () => {
    expect(await load(new MemoryStore())).toBeNull();
  });

  it('clears the record', async () => {
    const store = new MemoryStore();
    await save(store, source);
    await clear(store);
    expect(await load(store)).toBeNull();
  });

  it('never throws when the native store fails', async () => {
    const broken: KeyValueStore = {
      getItem: async () => {
        throw new Error('disk');
      },
      setItem: async () => {
        throw new Error('disk');
      },
      removeItem: async () => {
        throw new Error('disk');
      },
    };
    expect(await save(broken, source)).toBe(false);
    expect(await load(broken)).toBeNull();
    await expect(clear(broken)).resolves.toBeUndefined();
  });
});
