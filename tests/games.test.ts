import { describe, expect, it } from 'vitest';

import {
  createCharadesSession,
  currentPrompt,
  endCharades,
  getPromptResult,
  ROUND_SECONDS,
  startCharades,
  tick,
} from '../src/domain/games/charades';
import {
  answerQuestion,
  createTriviaSession,
  currentQuestion,
  getQuestion,
  TRIVIA_BASE_POINTS,
  TRIVIA_QUESTIONS,
  triviaProgress,
} from '../src/domain/games/trivia';
import {
  createRound,
  createTwoTruthsState,
  DEMO_ROUNDS,
  GUESS_POINTS,
  lieIndex,
  revealRound,
  submitGuess,
  validateRound,
} from '../src/domain/games/twoTruths';

describe('trivia', () => {
  it('deals a deterministic deck of the requested size', () => {
    const a = createTriviaSession({ seed: 3, count: 4 });
    const b = createTriviaSession({ seed: 3, count: 4 });
    expect(a.deck).toEqual(b.deck);
    expect(a.deck).toHaveLength(4);
    expect(new Set(a.deck).size).toBe(4);
  });

  it('scores a correct answer with base points and advances', () => {
    const session = createTriviaSession({ seed: 1, count: 2 });
    const question = currentQuestion(session)!;
    const result = answerQuestion(session, question.answerIndex);

    expect(result.correct).toBe(true);
    expect(result.points).toBe(TRIVIA_BASE_POINTS);
    expect(result.state.score).toBe(TRIVIA_BASE_POINTS);
    expect(result.state.streak).toBe(1);
    expect(result.state.index).toBe(1);
  });

  it('adds a streak bonus and resets the streak on a miss', () => {
    let session = createTriviaSession({ seed: 1, count: 3 });
    session = answerQuestion(session, currentQuestion(session)!.answerIndex).state;
    const second = answerQuestion(session, currentQuestion(session)!.answerIndex);
    expect(second.points).toBe(TRIVIA_BASE_POINTS + 25);

    const wrong = answerQuestion(second.state, -1);
    expect(wrong.correct).toBe(false);
    expect(wrong.state.streak).toBe(0);
    expect(wrong.state.bestStreak).toBe(2);
  });

  it('ends after the last question and ignores extra taps', () => {
    let session = createTriviaSession({ seed: 2, count: 1 });
    session = answerQuestion(session, currentQuestion(session)!.answerIndex).state;
    expect(session.status).toBe('done');

    const late = answerQuestion(session, 0);
    expect(late.state).toBe(session);
    expect(late.correct).toBe(false);
  });

  it('keeps every question well formed', () => {
    for (const question of TRIVIA_QUESTIONS) {
      expect(question.choices.length).toBeGreaterThanOrEqual(3);
      expect(question.answerIndex).toBeGreaterThanOrEqual(0);
      expect(question.answerIndex).toBeLessThan(question.choices.length);
      expect(getQuestion(question.id)).toBe(question);
    }
  });

  it('reports 1-based progress', () => {
    const session = createTriviaSession({ seed: 9, count: 3 });
    expect(triviaProgress(session)).toEqual({ current: 1, total: 3 });
  });
});

describe('two truths and a lie', () => {
  const valid: Parameters<typeof validateRound>[0] = [
    { text: 'I can juggle', isLie: false },
    { text: 'I own a boat', isLie: true },
    { text: 'I ran a marathon', isLie: false },
  ];

  it('accepts exactly three statements with one lie', () => {
    expect(validateRound(valid).ok).toBe(true);
  });

  it('rejects wrong statement counts, zero or multiple lies', () => {
    expect(validateRound(valid.slice(0, 2)).error).toMatch(/three/i);
    expect(validateRound(valid.map((s) => ({ ...s, isLie: false }))).error).toMatch(/one statement/i);
    expect(validateRound(valid.map((s) => ({ ...s, isLie: true }))).error).toMatch(/one statement/i);
  });

  it('rejects empty, duplicate and overlong statements', () => {
    expect(validateRound([{ text: ' ', isLie: true }, valid[1], valid[2]]).ok).toBe(false);
    expect(validateRound([valid[0], { ...valid[1], text: valid[0].text }, valid[2]]).ok).toBe(false);
    expect(validateRound([valid[0], valid[1], { text: 'x'.repeat(200), isLie: false }]).ok).toBe(false);
  });

  it('trims on create and throws on invalid input', () => {
    const round = createRound({
      id: 'r',
      author: 'Kai',
      statements: [
        { text: '  a  ', isLie: false },
        { text: ' b ', isLie: true },
        { text: 'c', isLie: false },
      ],
    });
    expect(round.statements[0].text).toBe('a');
    expect(() => createRound({ id: 'x', author: 'Kai', statements: valid.slice(0, 2) as never })).toThrow();
  });

  it('scores a correct guess once and never twice', () => {
    const round = DEMO_ROUNDS[0];
    let state = createTwoTruthsState(round);
    const answer = lieIndex(round);

    state = submitGuess(state, answer);
    const revealed = revealRound(state);

    expect(revealed.correct).toBe(true);
    expect(revealed.points).toBe(GUESS_POINTS);
    expect(revealed.state.score).toBe(GUESS_POINTS);

    const again = revealRound(revealed.state);
    expect(again.points).toBe(0);
    expect(again.state.score).toBe(GUESS_POINTS);
  });

  it('scores nothing for a wrong guess and ignores out-of-range picks', () => {
    const round = DEMO_ROUNDS[0];
    const wrongIndex = (lieIndex(round) + 1) % 3;
    let state = submitGuess(createTwoTruthsState(round), wrongIndex);
    expect(revealRound(state).correct).toBe(false);

    state = submitGuess(createTwoTruthsState(round), 7);
    expect(state.guessIndex).toBeNull();
  });

  it('ships demo rounds that validate', () => {
    for (const round of DEMO_ROUNDS) {
      expect(validateRound(round.statements).ok).toBe(true);
      expect(lieIndex(round)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('charades', () => {
  it('starts ready with a full clock and a shuffled deck', () => {
    const game = createCharadesSession({ seed: 2 });
    expect(game.status).toBe('ready');
    expect(game.secondsLeft).toBe(ROUND_SECONDS);
    expect(currentPrompt(game)).toBeDefined();
    expect(tick(game).status).toBe('ready');
  });

  it('counts down only while running and ends at zero', () => {
    let game = startCharades(createCharadesSession({ seed: 2, seconds: 3 }));
    expect(game.status).toBe('running');

    game = tick(game);
    expect(game.secondsLeft).toBe(2);
    game = tick(game, 2);
    expect(game.secondsLeft).toBe(0);
    expect(game.status).toBe('done');
    expect(tick(game).status).toBe('done');
  });

  it('tracks solved and skipped prompts', () => {
    let game = startCharades(createCharadesSession({ seed: 4 }));
    const first = currentPrompt(game)!.text;
    game = getPromptResult(game, true);
    expect(game.correct).toBe(1);
    expect(game.solved).toEqual([first]);

    game = getPromptResult(game, false);
    expect(game.skipped).toBe(1);
    expect(game.solved).toHaveLength(1);
  });

  it('ignores answers before the round starts', () => {
    const game = createCharadesSession({ seed: 4 });
    expect(getPromptResult(game, true)).toBe(game);
  });

  it('finishes when the deck runs out', () => {
    let game = startCharades(createCharadesSession({ seed: 8 }));
    for (let i = 0; i < 40; i += 1) game = getPromptResult(game, i % 2 === 0);
    expect(game.status).toBe('done');
    expect(game.correct + game.skipped).toBeGreaterThan(0);
  });

  it('can be ended early', () => {
    const game = endCharades(startCharades(createCharadesSession({ seed: 1 })));
    expect(game.status).toBe('done');
    expect(game.secondsLeft).toBe(0);
  });
});
