/**
 * Safety layer.
 *
 * Two problems killed early audio apps: harassment with no consequence, and
 * video that turned a voice space into a looks contest. So:
 *   - every transcript chunk is scored locally before it is surfaced,
 *   - repeat offenders are muted by the system, not by a tired host,
 *   - face blur is on by default and cannot be turned off during a call.
 *
 * The scoring here stands in for a hosted moderation model; the interface is
 * the same shape (`assessMessage` in, action out) so it can be swapped for a
 * server call without touching the UI.
 */

export type ModerationAction = 'allow' | 'warn' | 'mute' | 'remove';
export type ToxicityCategory = 'harassment' | 'threat' | 'doxxing' | 'spam';

export interface ModerationResult {
  score: number;
  flagged: boolean;
  categories: ToxicityCategory[];
  action: ModerationAction;
}

export const FLAG_THRESHOLD = 0.3;
export const WARN_THRESHOLD = 0.35;
export const MUTE_THRESHOLD = 0.6;

interface Rule {
  category: ToxicityCategory;
  pattern: RegExp;
  weight: number;
}

const RULES: Rule[] = [
  { category: 'harassment', pattern: /\b(idiot|moron|loser|ugly|worthless|shut up)\b/i, weight: 0.35 },
  { category: 'harassment', pattern: /\b(dumb|stupid)\b/i, weight: 0.2 },
  { category: 'threat', pattern: /\b(kill you|hurt you|find you|beat you|watch your back)\b/i, weight: 0.9 },
  { category: 'doxxing', pattern: /(\+?\d[\d\s().-]{7,}\d)|(\b\d{1,5}\s+\w+\s+(street|st|road|rd|avenue|ave)\b)/i, weight: 0.8 },
  { category: 'spam', pattern: /(https?:\/\/|www\.|\.com\/|t\.me\/|wa\.me\/)/i, weight: 0.5 },
];

/**
 * Scores one message. Escalation across messages lives in `applyModeration`;
 * this function only answers "how bad is this line on its own".
 */
export function assessMessage(text: string): ModerationResult {
  const categories: ToxicityCategory[] = [];
  let score = 0;

  for (const rule of RULES) {
    if (rule.pattern.test(text)) {
      score += rule.weight;
      if (!categories.includes(rule.category)) categories.push(rule.category);
    }
  }

  // Shouting is a weak signal on its own; two exclamation runs stacks up.
  const shouts = (text.match(/!{2,}/g) ?? []).length;
  if (shouts > 0) score += Math.min(0.2, shouts * 0.1);

  const normalised = Math.max(0, Math.min(1, Number(score.toFixed(2))));
  const flagged = normalised >= FLAG_THRESHOLD;

  let action: ModerationAction = 'allow';
  if (normalised >= MUTE_THRESHOLD) action = 'mute';
  else if (normalised >= WARN_THRESHOLD) action = 'warn';
  else if (normalised >= FLAG_THRESHOLD) action = 'warn';

  return { score: normalised, flagged, categories, action };
}

export interface ModerationOutcome {
  strikes: number;
  action: ModerationAction;
  message: string;
}

/** Escalating consequences: two flags mute, three flags remove from the room. */
export function applyModeration(priorStrikes: number, result: ModerationResult): ModerationOutcome {
  if (!result.flagged) {
    return { strikes: priorStrikes, action: 'allow', message: 'Fine.' };
  }

  const strikes = priorStrikes + 1;
  if (strikes >= 3) {
    return { strikes, action: 'remove', message: 'Removed from the room. Hosts were notified.' };
  }
  if (strikes === 2) {
    return { strikes, action: 'mute', message: 'Mic muted for 60 seconds. Next one removes you.' };
  }
  return { strikes, action: 'warn', message: 'That came out harsh. Keep it kind.' };
}

export interface SafetySettings {
  /** Blur the camera feed for everyone else. On by default, per privacy bet. */
  faceBlur: boolean;
  /** Score voice transcripts for toxicity in real time. */
  voiceModeration: boolean;
  /** Automatically mute repeat offenders. */
  autoMute: boolean;
  /** Hosts can see flagged moments for review. */
  hostReview: boolean;
}

export const DEFAULT_SAFETY: SafetySettings = {
  faceBlur: true,
  voiceModeration: true,
  autoMute: true,
  hostReview: true,
};

export function toggleSafety(settings: SafetySettings, key: keyof SafetySettings): SafetySettings {
  return { ...settings, [key]: !settings[key] };
}

/**
 * Face blur can be relaxed after a mutual unlock, but only if the user opted
 * into that; during a live room it is always applied.
 */
export function videoFilterFor(
  settings: SafetySettings,
  context: 'audience' | 'unlocked-1on1',
): 'blur' | 'none' {
  if (settings.faceBlur) return 'blur';
  return context === 'unlocked-1on1' ? 'none' : 'blur';
}

export const SAFETY_COPY = [
  'Face blur is on for every live room. It relaxes only in a mutual-unlock 1-on-1.',
  'Voice transcripts are scored on-device first; only flagged moments reach a host.',
  'Two flags mute the mic, three remove the person from the room.',
] as const;
