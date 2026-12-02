/**
 * Age gate and community guidelines.
 *
 * Audio-first social apps with gifting need an 18+ gate before any onboarding,
 * both for the stores and because the moderation model assumes adults. The gate
 * asks for a birth year only — no ID, no date, nothing stored beyond a boolean.
 */

export const MIN_AGE = 18;
export const EARLIEST_YEAR = 1900;

export interface AgeCheck {
  ok: boolean;
  age?: number;
  error?: 'invalid-year' | 'too-young' | 'out-of-range';
  message: string;
}

export function currentYear(now: number): number {
  return new Date(now).getUTCFullYear();
}

export function ageFromBirthYear(birthYear: number, now: number): number {
  return currentYear(now) - birthYear;
}

export function parseBirthYear(raw: string, now: number): AgeCheck {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return { ok: false, error: 'invalid-year', message: 'Enter a four-digit birth year.' };
  }

  const year = Number(trimmed);
  const latest = currentYear(now);
  if (year < EARLIEST_YEAR || year > latest) {
    return { ok: false, error: 'out-of-range', message: 'That year does not look right.' };
  }

  const age = ageFromBirthYear(year, now);
  if (age < MIN_AGE) {
    return {
      ok: false,
      error: 'too-young',
      message: `Hangout is for ${MIN_AGE} and over. Come back in ${MIN_AGE - age} year${MIN_AGE - age === 1 ? '' : 's'}.`,
    };
  }

  return { ok: true, age, message: `${age} — old enough.` };
}

export function isEligible(birthYear: number, now: number): boolean {
  return ageFromBirthYear(birthYear, now) >= MIN_AGE;
}

export const GUIDELINES = [
  'No faces, no real names. Avatar and voice only.',
  'Consent is explicit: nothing unlocks unless you both agree.',
  'Harassment, threats and doxxing end the session, not just the message.',
  'Gifts are optional. Nobody owes you attention for coins.',
  'Anyone who sounds under 18 gets reported — that is a safety issue, not a joke.',
] as const;
