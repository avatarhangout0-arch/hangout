/**
 * Two Truths and a Lie.
 *
 * One player posts three statements, exactly one of which is false. Everyone
 * else guesses the lie, then the round reveals. Perfect icebreaker for a
 * 4-person voice room because it needs no props and no skill.
 */

export interface TwoTruthsStatement {
  text: string;
  isLie: boolean;
}

export interface TwoTruthsRound {
  id: string;
  author: string;
  statements: [TwoTruthsStatement, TwoTruthsStatement, TwoTruthsStatement];
}

export interface TwoTruthsValidation {
  ok: boolean;
  error?: string;
}

export const STATEMENT_MAX_LENGTH = 90;

export function validateRound(statements: TwoTruthsStatement[]): TwoTruthsValidation {
  if (statements.length !== 3) {
    return { ok: false, error: 'A round needs exactly three statements.' };
  }
  const lies = statements.filter((statement) => statement.isLie);
  if (lies.length !== 1) {
    return { ok: false, error: 'Exactly one statement must be the lie.' };
  }
  const texts = statements.map((statement) => statement.text.trim());
  if (texts.some((text) => text.length === 0)) {
    return { ok: false, error: 'Every statement needs some text.' };
  }
  if (texts.some((text) => text.length > STATEMENT_MAX_LENGTH)) {
    return { ok: false, error: `Keep each statement under ${STATEMENT_MAX_LENGTH} characters.` };
  }
  if (new Set(texts.map((text) => text.toLowerCase())).size !== 3) {
    return { ok: false, error: 'Statements must be different from each other.' };
  }
  return { ok: true };
}

export function createRound(input: {
  id: string;
  author: string;
  statements: [TwoTruthsStatement, TwoTruthsStatement, TwoTruthsStatement];
}): TwoTruthsRound {
  const validation = validateRound(input.statements);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  return { ...input, statements: input.statements.map((s) => ({ ...s, text: s.text.trim() })) as TwoTruthsRound['statements'] };
}

export interface TwoTruthsState {
  round: TwoTruthsRound;
  guessIndex: number | null;
  revealed: boolean;
  score: number;
}

export const GUESS_POINTS = 60;

export function createTwoTruthsState(round: TwoTruthsRound): TwoTruthsState {
  return { round, guessIndex: null, revealed: false, score: 0 };
}

export function lieIndex(round: TwoTruthsRound): number {
  return round.statements.findIndex((statement) => statement.isLie);
}

export function submitGuess(state: TwoTruthsState, index: number): TwoTruthsState {
  if (state.revealed) return state;
  if (index < 0 || index > 2) return state;
  return { ...state, guessIndex: index };
}

export interface RevealResult {
  state: TwoTruthsState;
  correct: boolean;
  points: number;
  lieIndex: number;
}

export function revealRound(state: TwoTruthsState): RevealResult {
  if (state.revealed) {
    return { state, correct: false, points: 0, lieIndex: lieIndex(state.round) };
  }

  const answer = lieIndex(state.round);
  const correct = state.guessIndex === answer;
  const points = correct ? GUESS_POINTS : 0;

  return {
    state: { ...state, revealed: true, score: state.score + points },
    correct,
    points,
    lieIndex: answer,
  };
}

/** Rotation of pre-written rounds so a demo never runs dry. */
export const DEMO_ROUNDS: TwoTruthsRound[] = [
  createRound({
    id: 'round-priya',
    author: 'Priya',
    statements: [
      { text: 'I have been to 14 countries.', isLie: false },
      { text: 'I once met Drake in a Toronto Shoppers.', isLie: true },
      { text: 'I learned to drive in a snowstorm.', isLie: false },
    ],
  }),
  createRound({
    id: 'round-marcus',
    author: 'Marcus',
    statements: [
      { text: 'I support Arsenal.', isLie: false },
      { text: 'I have never broken a bone.', isLie: false },
      { text: 'I can play the drums.', isLie: true },
    ],
  }),
  createRound({
    id: 'round-mei',
    author: 'Mei',
    statements: [
      { text: 'I sleep with three alarms.', isLie: false },
      { text: 'I speak four languages.', isLie: true },
      { text: 'I have a pet snail.', isLie: false },
    ],
  }),
];
