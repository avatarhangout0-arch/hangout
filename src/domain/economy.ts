/**
 * Monetisation.
 *
 * Talking is free, always. Money moves only through optional micro-transactions:
 * coin packs, gifts for hosts and speakers, cosmetics, and a priority match pass
 * for peak hours. Gifts split 55% to the host, 45% platform — the payout is what
 * turns good hosts into a growth channel.
 */

export interface CoinPack {
  id: string;
  label: string;
  coins: number;
  bonusCoins: number;
  priceUsd: number;
  tagline: string;
}

export const COIN_PACKS: CoinPack[] = [
  { id: 'pack-pocket', label: 'Pocket', coins: 100, bonusCoins: 0, priceUsd: 1.99, tagline: 'A few coffees' },
  { id: 'pack-night', label: 'Night Out', coins: 550, bonusCoins: 50, priceUsd: 9.99, tagline: 'Most popular' },
  { id: 'pack-crown', label: 'Crown', coins: 1300, bonusCoins: 150, priceUsd: 19.99, tagline: 'Big spender' },
  { id: 'pack-whale', label: 'Headliner', coins: 3500, bonusCoins: 500, priceUsd: 49.99, tagline: 'Runs the room' },
];

export interface Gift {
  id: string;
  name: string;
  emoji: string;
  coins: number;
  /** Shown in the send confirmation. */
  effect: string;
}

export const GIFTS: Gift[] = [
  { id: 'coffee', name: 'Coffee', emoji: '☕', coins: 10, effect: 'Steam swirl' },
  { id: 'rose', name: 'Rose', emoji: '🌹', coins: 25, effect: 'Petal burst' },
  { id: 'crown', name: 'Crown', emoji: '👑', coins: 100, effect: 'Crown drop' },
  { id: 'fireworks', name: 'Fireworks', emoji: '🎆', coins: 250, effect: 'Full-screen fireworks' },
  { id: 'planet', name: 'Whole Planet', emoji: '🪐', coins: 999, effect: 'Orbit takeover' },
];

export const HOST_SHARE = 0.55;
export const PLATFORM_SHARE = 1 - HOST_SHARE;

export const PRIORITY_PASS_COINS = 40;
export const PRIORITY_PASS_MINUTES = 30;

export type CosmeticKind = 'avatar-theme' | 'voice-filter' | 'game-boost';

export interface Cosmetic {
  id: string;
  name: string;
  kind: CosmeticKind;
  price: number;
  preview: string;
  detail: string;
}

export const COSMETICS: Cosmetic[] = [
  {
    id: 'cosmic-aura',
    name: 'Cosmic Aura',
    kind: 'avatar-theme',
    price: 120,
    preview: '🌌',
    detail: 'Slow-moving nebula around your avatar.',
  },
  {
    id: 'lofi-filter',
    name: 'Lo-fi Voice',
    kind: 'voice-filter',
    price: 90,
    preview: '🎚️',
    detail: 'Warm tape saturation on your mic.',
  },
  {
    id: 'double-turn',
    name: 'Double Turn',
    kind: 'game-boost',
    price: 75,
    preview: '🎲',
    detail: 'One extra turn per game session.',
  },
  {
    id: 'neon-crown',
    name: 'Neon Crown',
    kind: 'avatar-theme',
    price: 200,
    preview: '👑',
    detail: 'For hosts who want the room to know.',
  },
];

export interface EconomyState {
  coins: number;
  ownedCosmetics: string[];
  /** Epoch ms when the priority pass stops working, or null. */
  priorityUntil: number | null;
  /** Lifetime host payouts, in coins. */
  hostEarnings: number;
  /** Lifetime coins spent, for the profile summary. */
  spent: number;
}

export const WELCOME_COINS = 120;

export function createEconomy(): EconomyState {
  return { coins: WELCOME_COINS, ownedCosmetics: [], priorityUntil: null, hostEarnings: 0, spent: 0 };
}

export function getPack(packId: string): CoinPack | undefined {
  return COIN_PACKS.find((pack) => pack.id === packId);
}

export function getGift(giftId: string): Gift | undefined {
  return GIFTS.find((gift) => gift.id === giftId);
}

export function getCosmetic(cosmeticId: string): Cosmetic | undefined {
  return COSMETICS.find((cosmetic) => cosmetic.id === cosmeticId);
}

export function canAfford(economy: EconomyState, cost: number): boolean {
  return cost >= 0 && economy.coins >= cost;
}

export interface CoinResult {
  economy: EconomyState;
  ok: boolean;
  error?: 'unknown-pack' | 'unknown-gift' | 'unknown-cosmetic' | 'insufficient-coins' | 'already-owned' | 'invalid-amount';
  message: string;
}

export function buyCoins(economy: EconomyState, packId: string): CoinResult {
  const pack = getPack(packId);
  if (!pack) {
    return { economy, ok: false, error: 'unknown-pack', message: 'Unknown coin pack.' };
  }
  const credited = pack.coins + pack.bonusCoins;
  return {
    economy: { ...economy, coins: economy.coins + credited },
    ok: true,
    message: `${credited.toLocaleString()} coins added for $${pack.priceUsd.toFixed(2)}.`,
  };
}

export function spendCoins(economy: EconomyState, amount: number): CoinResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { economy, ok: false, error: 'invalid-amount', message: 'Nothing to charge.' };
  }
  if (!canAfford(economy, amount)) {
    return {
      economy,
      ok: false,
      error: 'insufficient-coins',
      message: `You need ${Math.ceil(amount - economy.coins)} more coins.`,
    };
  }
  return {
    economy: { ...economy, coins: economy.coins - amount, spent: economy.spent + amount },
    ok: true,
    message: `${amount} coins spent.`,
  };
}

export function splitGift(coins: number): { host: number; platform: number } {
  const host = Math.round(coins * HOST_SHARE * 100) / 100;
  return { host, platform: Math.round((coins - host) * 100) / 100 };
}

export interface GiftResult {
  economy: EconomyState;
  ok: boolean;
  error?: 'unknown-gift' | 'insufficient-coins';
  message: string;
  gift?: Gift;
  hostPayout?: number;
}

export function sendGift(economy: EconomyState, giftId: string): GiftResult {
  const gift = getGift(giftId);
  if (!gift) {
    return { economy, ok: false, error: 'unknown-gift', message: 'Unknown gift.' };
  }
  const charged = spendCoins(economy, gift.coins);
  if (!charged.ok) {
    return { economy, ok: false, error: 'insufficient-coins', message: charged.message };
  }

  const { host } = splitGift(gift.coins);
  return {
    economy: { ...charged.economy, hostEarnings: charged.economy.hostEarnings + host },
    ok: true,
    gift,
    hostPayout: host,
    message: `${gift.emoji} ${gift.name} sent — ${host} coins to the host.`,
  };
}

export function buyCosmetic(economy: EconomyState, cosmeticId: string): CoinResult {
  const cosmetic = getCosmetic(cosmeticId);
  if (!cosmetic) {
    return { economy, ok: false, error: 'unknown-cosmetic', message: 'Unknown cosmetic.' };
  }
  if (economy.ownedCosmetics.includes(cosmeticId)) {
    return { economy, ok: false, error: 'already-owned', message: 'You already own that.' };
  }
  const charged = spendCoins(economy, cosmetic.price);
  if (!charged.ok) {
    return { economy, ok: false, error: 'insufficient-coins', message: charged.message };
  }
  return {
    economy: { ...charged.economy, ownedCosmetics: [...charged.economy.ownedCosmetics, cosmeticId] },
    ok: true,
    message: `${cosmetic.name} unlocked.`,
  };
}

export function buyPriorityPass(economy: EconomyState, now: number): CoinResult {
  const charged = spendCoins(economy, PRIORITY_PASS_COINS);
  if (!charged.ok) {
    return { economy, ok: false, error: 'insufficient-coins', message: charged.message };
  }
  const base = Math.max(now, charged.economy.priorityUntil ?? 0);
  return {
    economy: { ...charged.economy, priorityUntil: base + PRIORITY_PASS_MINUTES * 60_000 },
    ok: true,
    message: `Priority match active for ${PRIORITY_PASS_MINUTES} minutes.`,
  };
}

export function isPriorityActive(economy: EconomyState, now: number): boolean {
  return economy.priorityUntil !== null && economy.priorityUntil > now;
}

export function priorityMinutesLeft(economy: EconomyState, now: number): number {
  if (!isPriorityActive(economy, now)) return 0;
  return Math.ceil(((economy.priorityUntil as number) - now) / 60_000);
}

/** Cosmetic prices are 1-time; the store hides what is already owned. */
export function availableCosmetics(economy: EconomyState): Cosmetic[] {
  return COSMETICS.filter((cosmetic) => !economy.ownedCosmetics.includes(cosmetic.id));
}
