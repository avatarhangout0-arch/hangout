import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  createCharadesSession,
  currentPrompt,
  endCharades,
  getPromptResult,
  startCharades,
  tick,
  type CharadesState,
} from '../domain/games/charades';
import {
  createTriviaSession,
  currentQuestion,
  triviaProgress,
  answerQuestion,
  type TriviaState,
} from '../domain/games/trivia';
import {
  createTwoTruthsState,
  DEMO_ROUNDS,
  revealRound,
  submitGuess,
  type TwoTruthsState,
} from '../domain/games/twoTruths';
import { colors, radius, space, typography } from '../theme/tokens';
import { Badge, BodyText, Card, GhostButton, PrimaryButton, SectionLabel } from './primitives';

export type GameKind = 'trivia' | 'two-truths' | 'charades';

const GAMES: { id: GameKind; emoji: string; name: string; blurb: string }[] = [
  { id: 'trivia', emoji: '🧠', name: 'Trivia', blurb: 'Five questions, streak bonuses. Music, sports, newcomer life.' },
  { id: 'two-truths', emoji: '🕵️', name: 'Two Truths', blurb: 'Three statements, one lie. Guess it and call it out.' },
  { id: 'charades', emoji: '🎭', name: 'Voice Charades', blurb: '60 seconds. Describe it, never say it.' },
];

export function GameOverlay({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<GameKind | null>(null);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <SectionLabel>Icebreaker</SectionLabel>
              <Text style={styles.sheetTitle}>{kind ? GAMES.find((g) => g.id === kind)?.name : 'Pick a game'}</Text>
            </View>
            <Pressable
              onPress={() => (kind ? setKind(null) : onClose())}
              accessibilityRole="button"
              accessibilityLabel={kind ? 'Back to game list' : 'Close games'}
              style={styles.closeButton}
            >
              <Text style={styles.closeLabel}>{kind ? '←' : '✕'}</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
            {kind === null ? <GamePicker onPick={setKind} /> : null}
            {kind === 'trivia' ? <TriviaGame /> : null}
            {kind === 'two-truths' ? <TwoTruthsGame /> : null}
            {kind === 'charades' ? <CharadesGame /> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function GamePicker({ onPick }: { onPick: (kind: GameKind) => void }) {
  return (
    <View style={styles.stack}>
      <BodyText style={styles.pickerLede}>
        Nobody has to fill a silence. Games run inside the call, scores are for the room only and
        vanish when you leave — no leaderboards, no rankings.
      </BodyText>
      {GAMES.map((game) => (
        <Card key={game.id} onPress={() => onPick(game.id)} accessibilityLabel={`Play ${game.name}`} style={styles.gameCard}>
          <Text style={styles.gameEmoji}>{game.emoji}</Text>
          <View style={styles.gameCopy}>
            <Text style={styles.gameName}>{game.name}</Text>
            <Text style={styles.gameBlurb}>{game.blurb}</Text>
          </View>
          <Text style={styles.gameArrow}>→</Text>
        </Card>
      ))}
    </View>
  );
}

function TriviaGame() {
  const [game, setGame] = useState<TriviaState>(() => createTriviaSession({ seed: 42 }));
  const [picked, setPicked] = useState<number | null>(null);
  const question = currentQuestion(game);
  const progress = triviaProgress(game);

  const choose = (index: number) => {
    if (picked !== null || !question) return;
    const result = answerQuestion(game, index);
    setPicked(index);
    setGame(result.state);
  };

  const restart = () => {
    setPicked(null);
    setGame(createTriviaSession({ seed: Date.now() % 9973 }));
  };

  if (game.status === 'done') {
    return (
      <View style={styles.stack}>
        <Card style={styles.summary}>
          <Badge label="round over" tone="gold" />
          <Text style={styles.summaryScore}>{game.score}</Text>
          <Text style={styles.summaryLabel}>points</Text>
          <View style={styles.summaryRow}>
            <SummaryStat label="correct" value={`${game.answers.filter((a) => a.correct).length}/${game.answers.length}`} />
            <SummaryStat label="best streak" value={`${game.bestStreak}`} />
          </View>
        </Card>
        <PrimaryButton label="Play again" onPress={restart} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>
          Question {progress.current} / {progress.total}
        </Text>
        <Text style={styles.metaText}>
          {game.score} pts {game.streak > 1 ? `· 🔥 ${game.streak}` : ''}
        </Text>
      </View>

      {question ? (
        <>
          <Text style={styles.question}>{question.question}</Text>
          <View style={styles.choiceStack}>
            {question.choices.map((choice, index) => {
              const isPicked = picked === index;
              const isAnswer = picked !== null && index === question.answerIndex;
              const isWrongPick = isPicked && index !== question.answerIndex;
              return (
                <Pressable
                  key={choice}
                  onPress={() => choose(index)}
                  disabled={picked !== null}
                  accessibilityRole="button"
                  accessibilityLabel={choice}
                  style={[
                    styles.choice,
                    isAnswer && styles.choiceCorrect,
                    isWrongPick && styles.choiceWrong,
                  ]}
                >
                  <Text style={styles.choiceLabel}>{choice}</Text>
                  {isAnswer ? <Text style={styles.choiceMark}>✓</Text> : null}
                  {isWrongPick ? <Text style={styles.choiceMark}>✕</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {picked !== null ? (
        <PrimaryButton label="Next question" onPress={() => setPicked(null)} />
      ) : (
        <BodyText style={styles.helper}>Tap the answer everyone agrees on.</BodyText>
      )}
    </View>
  );
}

function TwoTruthsGame() {
  const [roundIndex, setRoundIndex] = useState(0);
  const [game, setGame] = useState<TwoTruthsState>(() => createTwoTruthsState(DEMO_ROUNDS[0]));
  const [result, setResult] = useState<{ correct: boolean; lie: number } | null>(null);

  const guess = (index: number) => {
    if (game.revealed) return;
    setGame((current) => submitGuess(current, index));
  };

  const reveal = () => {
    if (game.guessIndex === null) return;
    const revealed = revealRound(game);
    setGame(revealed.state);
    setResult({ correct: revealed.correct, lie: revealed.lieIndex });
  };

  const nextRound = () => {
    const next = (roundIndex + 1) % DEMO_ROUNDS.length;
    setRoundIndex(next);
    setGame(createTwoTruthsState(DEMO_ROUNDS[next]));
    setResult(null);
  };

  return (
    <View style={styles.stack}>
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>Author: {game.round.author}</Text>
        <Text style={styles.metaText}>{game.score} pts</Text>
      </View>

      <BodyText style={styles.helper}>Which one is the lie?</BodyText>

      <View style={styles.choiceStack}>
        {game.round.statements.map((statement, index) => {
          const isPicked = game.guessIndex === index;
          const isLie = result !== null && result.lie === index;
          return (
            <Pressable
              key={statement.text}
              onPress={() => guess(index)}
              disabled={game.revealed}
              accessibilityRole="button"
              accessibilityLabel={statement.text}
              style={[
                styles.choice,
                isPicked && !game.revealed && styles.choicePicked,
                isLie && styles.choiceCorrect,
              ]}
            >
              <Text style={styles.choiceLabel}>{statement.text}</Text>
              {isLie ? <Text style={styles.choiceMark}>lie</Text> : null}
            </Pressable>
          );
        })}
      </View>

      {result === null ? (
        <PrimaryButton label="Reveal the lie" onPress={reveal} disabled={game.guessIndex === null} />
      ) : (
        <View style={styles.stackSm}>
          <Card style={[styles.feedback, result.correct ? styles.feedbackGood : styles.feedbackBad]}>
            <Text style={styles.feedbackTitle}>
              {result.correct ? 'You spotted it' : 'Fooled you'}
            </Text>
            <Text style={styles.feedbackBody}>
              {result.correct ? `+60 points. ${game.round.author} sells a lie well.` : `${game.round.author} had you.`}
            </Text>
          </Card>
          <PrimaryButton label="Next round" onPress={nextRound} />
        </View>
      )}
    </View>
  );
}

function CharadesGame() {
  const [game, setGame] = useState<CharadesState>(() => createCharadesSession({ seed: 5 }));
  const prompt = currentPrompt(game);

  useEffect(() => {
    if (game.status !== 'running') return;
    const timer = setInterval(() => setGame((current) => tick(current)), 1000);
    return () => clearInterval(timer);
  }, [game.status]);

  if (game.status === 'ready') {
    return (
      <View style={styles.stack}>
        <Card style={styles.summary}>
          <Text style={styles.gameEmoji}>🎭</Text>
          <Text style={styles.summaryLabel}>60 seconds on the clock</Text>
          <BodyText style={styles.helper}>
            Describe the prompt out loud. No part of the answer may leave your mouth.
          </BodyText>
        </Card>
        <PrimaryButton label="Start the round" onPress={() => setGame(startCharades(game))} />
      </View>
    );
  }

  if (game.status === 'done') {
    return (
      <View style={styles.stack}>
        <Card style={styles.summary}>
          <Badge label="time" tone="gold" />
          <Text style={styles.summaryScore}>
            {game.correct} + {game.skipped}
          </Text>
          <Text style={styles.summaryLabel}>solved · skipped</Text>
        </Card>
        {game.solved.length > 0 ? (
          <BodyText style={styles.helper}>Solved: {game.solved.join(' · ')}</BodyText>
        ) : null}
        <GhostButton label="Another round" onPress={() => setGame(createCharadesSession({ seed: Date.now() % 9973 }))} />
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>{game.secondsLeft}s left</Text>
        <Text style={styles.metaText}>
          {game.correct} solved
        </Text>
      </View>

      <Card style={styles.promptCard}>
        <Badge label={prompt?.category ?? 'prompt'} />
        <Text style={styles.promptText}>{prompt?.text ?? 'Deck finished'}</Text>
      </Card>

      <View style={styles.rowGap}>
        <PrimaryButton label="Got it" onPress={() => setGame(getPromptResult(game, true))} style={styles.flex} />
        <GhostButton label="Skip" onPress={() => setGame(getPromptResult(game, false))} />
      </View>
      <GhostButton label="End round" onPress={() => setGame(endCharades(game))} />
    </View>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryStat}>
      <Text style={styles.summaryStatValue}>{value}</Text>
      <Text style={styles.summaryStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: space.md,
  },
  sheetTitle: { ...typography.h2, color: colors.text, marginTop: 2 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeLabel: { color: colors.textMuted, fontSize: 15 },
  sheetBody: { paddingBottom: space.xxl, gap: space.lg },
  stack: { gap: space.lg },
  stackSm: { gap: space.sm },
  pickerLede: { ...typography.small, color: colors.textMuted },
  gameCard: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  gameEmoji: { fontSize: 28 },
  gameCopy: { flex: 1, gap: 2 },
  gameName: { ...typography.h3, color: colors.text },
  gameBlurb: { ...typography.small, color: colors.textMuted },
  gameArrow: { color: colors.textFaint, fontSize: 16 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaText: { ...typography.small, color: colors.textMuted },
  question: { ...typography.h2, color: colors.text },
  choiceStack: { gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: 14,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choicePicked: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceCorrect: { borderColor: colors.mint, backgroundColor: 'rgba(67, 224, 181, 0.12)' },
  choiceWrong: { borderColor: colors.danger, backgroundColor: 'rgba(255, 107, 107, 0.1)' },
  choiceLabel: { ...typography.body, color: colors.text, flex: 1 },
  choiceMark: { ...typography.tiny, color: colors.textMuted, textTransform: 'none', letterSpacing: 0 },
  helper: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  feedback: { gap: 2 },
  feedbackGood: { borderColor: 'rgba(67, 224, 181, 0.45)' },
  feedbackBad: { borderColor: 'rgba(255, 107, 107, 0.4)' },
  feedbackTitle: { ...typography.h3, color: colors.text },
  feedbackBody: { ...typography.small, color: colors.textMuted },
  summary: { alignItems: 'center', gap: 4, paddingVertical: space.xl },
  summaryScore: { ...typography.display, color: colors.text },
  summaryLabel: { ...typography.small, color: colors.textFaint },
  summaryRow: { flexDirection: 'row', gap: space.xxl, marginTop: space.md },
  summaryStat: { alignItems: 'center' },
  summaryStatValue: { ...typography.h3, color: colors.text },
  summaryStatLabel: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  promptCard: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl },
  promptText: { ...typography.h2, color: colors.text, textAlign: 'center' },
  rowGap: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  flex: { flex: 1 },
});
