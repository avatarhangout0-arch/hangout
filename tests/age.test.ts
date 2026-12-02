import { describe, expect, it } from 'vitest';

import {
  ageFromBirthYear,
  EARLIEST_YEAR,
  GUIDELINES,
  isEligible,
  MIN_AGE,
  parseBirthYear,
} from '../src/domain/age';

const now = Date.UTC(2026, 5, 1);

describe('parseBirthYear', () => {
  it('accepts an adult year', () => {
    const result = parseBirthYear('1998', now);
    expect(result.ok).toBe(true);
    expect(result.age).toBe(28);
    expect(result.message).toMatch(/old enough/i);
  });

  it('accepts exactly 18', () => {
    expect(parseBirthYear('2008', now).ok).toBe(true);
    expect(parseBirthYear('2008', now).age).toBe(MIN_AGE);
  });

  it('rejects under 18 with the years remaining', () => {
    const result = parseBirthYear('2010', now);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('too-young');
    expect(result.message).toMatch(/2 years/);
    expect(parseBirthYear('2009', now).message).toMatch(/1 year\./);
  });

  it('rejects junk, short and long input', () => {
    for (const input of ['', 'abc', '98', '19988', '19.98', '-1998']) {
      expect(parseBirthYear(input, now).error).toBe('invalid-year');
    }
  });

  it('rejects years before 1900 and in the future', () => {
    expect(parseBirthYear(String(EARLIEST_YEAR - 1), now).error).toBe('out-of-range');
    expect(parseBirthYear('2030', now).error).toBe('out-of-range');
  });

  it('trims whitespace', () => {
    expect(parseBirthYear('  1990 ', now).ok).toBe(true);
  });
});

describe('helpers', () => {
  it('computes age and eligibility', () => {
    expect(ageFromBirthYear(2000, now)).toBe(26);
    expect(isEligible(2000, now)).toBe(true);
    expect(isEligible(2015, now)).toBe(false);
  });

  it('ships guidelines covering the product promises', () => {
    expect(GUIDELINES.length).toBeGreaterThanOrEqual(4);
    expect(GUIDELINES.join(' ').toLowerCase()).toContain('consent');
  });
});
