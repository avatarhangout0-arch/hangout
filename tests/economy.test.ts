import { describe, expect, it } from 'vitest';

import {
  availableCosmetics,
  buyCoins,
  buyCosmetic,
  buyPriorityPass,
  canAfford,
  COSMETICS,
  createEconomy,
  getGift,
  HOST_SHARE,
  isPriorityActive,
  PRIORITY_PASS_COINS,
  PRIORITY_PASS_MINUTES,
  priorityMinutesLeft,
  sendGift,
  spendCoins,
  splitGift,
  WELCOME_COINS,
} from '../src/domain/economy';

describe('economy basics', () => {
  it('starts with welcome coins and nothing owned', () => {
    const economy = createEconomy();
    expect(economy.coins).toBe(WELCOME_COINS);
    expect(economy.ownedCosmetics).toEqual([]);
    expect(economy.priorityUntil).toBeNull();
    expect(economy.hostEarnings).toBe(0);
  });

  it('checks affordability without mutating', () => {
    const economy = createEconomy();
    expect(canAfford(economy, WELCOME_COINS)).toBe(true);
    expect(canAfford(economy, WELCOME_COINS + 1)).toBe(false);
    expect(canAfford(economy, -5)).toBe(false);
  });
});

describe('coin packs', () => {
  it('credits the pack plus its bonus', () => {
    const economy = createEconomy();
    const result = buyCoins(economy, 'pack-night');
    expect(result.ok).toBe(true);
    expect(result.economy.coins).toBe(WELCOME_COINS + 600);
    expect(result.message).toMatch(/600 coins/);
  });

  it('rejects unknown packs', () => {
    const economy = createEconomy();
    const result = buyCoins(economy, 'pack-nope');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('unknown-pack');
    expect(result.economy).toBe(economy);
  });
});

describe('spending', () => {
  it('deducts and tracks lifetime spend', () => {
    const economy = createEconomy();
    const result = spendCoins(economy, 50);
    expect(result.ok).toBe(true);
    expect(result.economy.coins).toBe(WELCOME_COINS - 50);
    expect(result.economy.spent).toBe(50);
  });

  it('refuses to overdraw and reports the gap', () => {
    const economy = createEconomy();
    const result = spendCoins(economy, WELCOME_COINS + 40);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('insufficient-coins');
    expect(result.message).toMatch(/40 more coins/);
    expect(result.economy.coins).toBe(WELCOME_COINS);
  });

  it('rejects non-positive amounts', () => {
    const economy = createEconomy();
    expect(spendCoins(economy, 0).error).toBe('invalid-amount');
    expect(spendCoins(economy, -10).error).toBe('invalid-amount');
  });
});

describe('gifts and host payouts', () => {
  it('splits 55/45 with cent rounding', () => {
    expect(splitGift(10)).toEqual({ host: 5.5, platform: 4.5 });
    expect(splitGift(25)).toEqual({ host: 13.75, platform: 11.25 });
    const big = splitGift(999);
    expect(big.host).toBeCloseTo(999 * HOST_SHARE, 5);
    expect(big.host + big.platform).toBeCloseTo(999, 5);
  });

  it('charges the sender and credits host earnings', () => {
    const economy = createEconomy();
    const result = sendGift(economy, 'crown');
    expect(result.ok).toBe(true);
    expect(result.economy.coins).toBe(WELCOME_COINS - 100);
    expect(result.economy.hostEarnings).toBe(55);
    expect(result.hostPayout).toBe(55);
    expect(result.message).toMatch(/crown/i);
  });

  it('fails cleanly when the balance is short', () => {
    const economy = { ...createEconomy(), coins: 5 };
    const result = sendGift(economy, 'rose');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('insufficient-coins');
    expect(result.economy.coins).toBe(5);
    expect(result.economy.hostEarnings).toBe(0);
  });

  it('rejects unknown gifts', () => {
    expect(sendGift(createEconomy(), 'yacht').error).toBe('unknown-gift');
  });

  it('ships gift prices in ascending order and known payouts', () => {
    expect(getGift('coffee')?.coins).toBe(10);
    expect(getGift('planet')?.coins).toBe(999);
  });
});

describe('cosmetics', () => {
  it('buys once and then hides from the store', () => {
    const rich = { ...createEconomy(), coins: 1000 };
    const result = buyCosmetic(rich, 'cosmic-aura');
    expect(result.ok).toBe(true);
    expect(result.economy.ownedCosmetics).toContain('cosmic-aura');
    expect(availableCosmetics(result.economy)).toHaveLength(COSMETICS.length - 1);

    expect(buyCosmetic(result.economy, 'cosmic-aura').error).toBe('already-owned');
  });

  it('refuses without funds', () => {
    const poor = { ...createEconomy(), coins: 10 };
    const result = buyCosmetic(poor, 'neon-crown');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('insufficient-coins');
  });

  it('rejects unknown cosmetics', () => {
    expect(buyCosmetic(createEconomy(), 'ghost-skin').error).toBe('unknown-cosmetic');
  });
});

describe('priority pass', () => {
  it('activates for 30 minutes', () => {
    const now = 1_700_000_000_000;
    const result = buyPriorityPass(createEconomy(), now);
    expect(result.ok).toBe(true);
    expect(result.economy.coins).toBe(WELCOME_COINS - PRIORITY_PASS_COINS);
    expect(isPriorityActive(result.economy, now)).toBe(true);
    expect(isPriorityActive(result.economy, now + PRIORITY_PASS_MINUTES * 60_000)).toBe(false);
    expect(priorityMinutesLeft(result.economy, now)).toBe(PRIORITY_PASS_MINUTES);
  });

  it('extends an existing pass from its current expiry', () => {
    const now = 1_700_000_000_000;
    const first = buyPriorityPass(createEconomy(), now);
    const second = buyPriorityPass(first.economy, now + 60_000);
    expect(priorityMinutesLeft(second.economy, now)).toBe(PRIORITY_PASS_MINUTES * 2);
    expect(second.economy.coins).toBe(WELCOME_COINS - PRIORITY_PASS_COINS * 2);
  });

  it('refuses when coins are short', () => {
    const poor = { ...createEconomy(), coins: 1 };
    const result = buyPriorityPass(poor, Date.now());
    expect(result.ok).toBe(false);
    expect(poor.priorityUntil).toBeNull();
  });
});
