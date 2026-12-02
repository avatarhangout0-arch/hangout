import { seededShuffle } from '../rng';

/**
 * Voice charades.
 *
 * A speaker describes the prompt without saying any of its words while the
 * room guesses out loud. One person taps "got it" or "skip". The timer is
 * driven by the UI calling `tick` once a second, so the engine stays pure.
 */

export interface CharadesPrompt {
  id: string;
  text: string;
  category: 'movies' | 'food' | 'objects' | 'places' | 'internet';
}

export const CHARADES_PROMPTS: CharadesPrompt[] = [
  { id: 'p-1', text: 'Tim Hortons double-double', category: 'food' },
  { id: 'p-2', text: 'Airport pickup hug', category: 'places' },
  { id: 'p-3', text: 'Group project ghost', category: 'internet' },
  { id: 'p-4', text: 'First winter in Canada', category: 'places' },
  { id: 'p-5', text: 'Explaining a meme to your parents', category: 'internet' },
  { id: 'p-6', text: 'Butter chicken', category: 'food' },
  { id: 'p-7', text: 'Trying to cancel a gym membership', category: 'objects' },
  { id: 'p-8', text: 'Watching a penalty shootout', category: 'movies' },
  { id: 'p-9', text: 'Roommate dishes standoff', category: 'objects' },
  { id: 'p-10', text: 'That one Bollywood dance', category: 'movies' },
];

export const ROUND_SECONDS = 60;

export type CharadesStatus = 'ready' | 'running' | 'done';

export interface CharadesState {
  deck: string[];
  index: number;
  correct: number;
  skipped: number;
  secondsLeft: number;
  status: CharadesStatus;
  /** Prompts the room got right, for the end-of-round recap. */
  solved: string[];
}

export function createCharadesSession(options: { seed?: number; seconds?: number } = {}): CharadesState {
  const deck = seededShuffle(CHARADES_PROMPTS, options.seed ?? 11).map((prompt) => prompt.id);
  return {
    deck,
    index: 0,
    correct: 0,
    skipped: 0,
    secondsLeft: options.seconds ?? ROUND_SECONDS,
    status: 'ready',
    solved: [],
  };
}

export function getPrompt(id: string): CharadesPrompt | undefined {
  return CHARADES_PROMPTS.find((prompt) => prompt.id === id);
}

export function currentPrompt(state: CharadesState): CharadesPrompt | undefined {
  const id = state.deck[state.index];
  return id ? getPrompt(id) : undefined;
}

export function startCharades(state: CharadesState): CharadesState {
  if (state.status !== 'ready') return state;
  return { ...state, status: 'running' };
}

/** Advances the clock by one second. Ends the round at zero. */
export function tick(state: CharadesState, seconds = 1): CharadesState {
  if (state.status !== 'running') return state;
  const secondsLeft = Math.max(0, state.secondsLeft - seconds);
  return {
    ...state,
    secondsLeft,
    status: secondsLeft === 0 ? 'done' : 'running',
  };
}

export function getPromptResult(state: CharadesState, correct: boolean): CharadesState {
  const prompt = currentPrompt(state);
  if (!prompt || state.status !== 'running') return state;

  const index = state.index + 1;
  const done = index >= state.deck.length;

  return {
    ...state,
    index,
    correct: state.correct + (correct ? 1 : 0),
    skipped: state.skipped + (correct ? 0 : 1),
    solved: correct ? [...state.solved, prompt.text] : state.solved,
    secondsLeft: done ? 0 : state.secondsLeft,
    status: done ? 'done' : 'running',
  };
}

export function endCharades(state: CharadesState): CharadesState {
  if (state.status === 'done') return state;
  return { ...state, status: 'done', secondsLeft: 0 };
}
