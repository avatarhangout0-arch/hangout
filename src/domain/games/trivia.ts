import { seededShuffle } from '../rng';

/**
 * Trivia engine.
 *
 * Scoring is intentionally social rather than competitive: a base 100 per
 * correct answer plus a 25-point streak bonus, so a quiet room still feels
 * rewarded for guessing together.
 */

export interface TriviaQuestion {
  id: string;
  category: 'music' | 'newcomer' | 'sports' | 'movies' | 'general';
  question: string;
  choices: string[];
  answerIndex: number;
}

export const TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    id: 'q-mixtape',
    category: 'music',
    question: 'Which 2000s hit opens with “I’m bringing sexy back”?',
    choices: ['Justin Timberlake — SexyBack', 'Usher — Yeah!', 'Nelly — Hot in Herre', '50 Cent — In Da Club'],
    answerIndex: 0,
  },
  {
    id: 'q-toronto',
    category: 'newcomer',
    question: 'Which Toronto neighbourhood is best known for its Sri Lankan and South Asian food scene?',
    choices: ['The Annex', 'Scarborough', 'Yorkville', 'Leslieville'],
    answerIndex: 1,
  },
  {
    id: 'q-premier',
    category: 'sports',
    question: 'How many clubs played in the first Premier League season (1992/93)?',
    choices: ['18', '20', '22', '24'],
    answerIndex: 2,
  },
  {
    id: 'q-lofi',
    category: 'music',
    question: 'Lo-fi study playlists usually keep which element constant?',
    choices: ['A drum fill', 'A vocal hook', 'A vinyl crackle and steady tempo', 'A key change'],
    answerIndex: 2,
  },
  {
    id: 'q-letterboxd',
    category: 'movies',
    question: '“Everything Everywhere All at Once” won Best Picture in which year?',
    choices: ['2020', '2021', '2022', '2023'],
    answerIndex: 3,
  },
  {
    id: 'q-sin-tax',
    category: 'newcomer',
    question: 'In Canada, which document is required to prove you can legally work?',
    choices: ['A lease', 'A Social Insurance Number', 'A transit pass', 'A library card'],
    answerIndex: 1,
  },
  {
    id: 'q-goalkeeper',
    category: 'sports',
    question: 'A goalkeeper handles the ball outside the penalty area. What is awarded?',
    choices: ['Penalty kick', 'Corner kick', 'Free kick', 'Throw-in'],
    answerIndex: 2,
  },
  {
    id: 'q-trivia-night',
    category: 'general',
    question: 'Which of these is NOT a real emoji reaction in a group chat?',
    choices: ['👏', '🔥', '💜', '🤝🏽‍🚀'],
    answerIndex: 3,
  },
];

export interface TriviaAnswer {
  questionId: string;
  choiceIndex: number;
  correct: boolean;
  points: number;
}

export type TriviaStatus = 'playing' | 'done';

export interface TriviaState {
  deck: string[];
  index: number;
  answers: TriviaAnswer[];
  score: number;
  streak: number;
  bestStreak: number;
  status: TriviaStatus;
}

export const TRIVIA_BASE_POINTS = 100;
export const TRIVIA_STREAK_BONUS = 25;

export function createTriviaSession(options: { seed?: number; count?: number } = {}): TriviaState {
  const deck = seededShuffle(TRIVIA_QUESTIONS, options.seed ?? 7)
    .slice(0, options.count ?? 5)
    .map((question) => question.id);

  return { deck, index: 0, answers: [], score: 0, streak: 0, bestStreak: 0, status: 'playing' };
}

export function getQuestion(id: string): TriviaQuestion | undefined {
  return TRIVIA_QUESTIONS.find((question) => question.id === id);
}

export function currentQuestion(state: TriviaState): TriviaQuestion | undefined {
  const id = state.deck[state.index];
  return id ? getQuestion(id) : undefined;
}

export function triviaProgress(state: TriviaState): { current: number; total: number } {
  return { current: Math.min(state.index + 1, state.deck.length), total: state.deck.length };
}

export interface TriviaAnswerResult {
  state: TriviaState;
  correct: boolean;
  points: number;
  correctIndex: number;
}

export function answerQuestion(state: TriviaState, choiceIndex: number): TriviaAnswerResult {
  const question = currentQuestion(state);
  if (!question || state.status === 'done') {
    return { state, correct: false, points: 0, correctIndex: -1 };
  }

  const correct = choiceIndex === question.answerIndex;
  const streak = correct ? state.streak + 1 : 0;
  const points = correct ? TRIVIA_BASE_POINTS + Math.max(0, streak - 1) * TRIVIA_STREAK_BONUS : 0;

  const answers = [
    ...state.answers,
    { questionId: question.id, choiceIndex, correct, points },
  ];
  const index = state.index + 1;
  const status: TriviaStatus = index >= state.deck.length ? 'done' : 'playing';

  return {
    state: {
      ...state,
      answers,
      index,
      score: state.score + points,
      streak,
      bestStreak: Math.max(state.bestStreak, streak),
      status,
    },
    correct,
    points,
    correctIndex: question.answerIndex,
  };
}
