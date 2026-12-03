import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isPriorityActive, PRIORITY_PASS_COINS, priorityMinutesLeft } from '../domain/economy';
import { ROOMS } from '../domain/rooms';
import { TRUST_PEERS, minutesWith } from '../domain/trust';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import { GameOverlay } from '../ui/GameOverlay';
import { Badge, BodyText, Card, GhostButton, GradientOrb, PrimaryButton, Screen, SectionLabel } from '../ui/primitives';
import { createVoiceRuntime } from '../voice/runtime';
import type { VoiceEngine } from '../voice/VoiceEngine';

type Phase = 'searching' | 'matched';

const SEARCH_MS = 2200;

export function MatchScreen() {
  const {
    state,
    goBackToLobby,
    accrueTrust,
    purchasePriorityPass,
    setNotice,
    clearNotice,
  } = useApp();

  const partner = TRUST_PEERS[0];
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<Phase>('searching');
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);

  const engineRef = useRef<VoiceEngine | null>(null);
  const passActive = isPriorityActive(state.economy, now);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    if (!passActive) return;
    const search = setTimeout(() => setPhase('matched'), SEARCH_MS);
    return () => clearTimeout(search);
  }, [passActive]);

  useEffect(() => {
    if (phase !== 'matched') return;
    const { engine } = createVoiceRuntime();
    engineRef.current = engine;
    void engine.connect({ roomId: `match-${partner.id}`, participantId: 'me', role: 'speaker' });
    void engine.setMicrophoneEnabled(true);

    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => {
      clearInterval(timer);
      void engine.disconnect('call-ended');
      engineRef.current = null;
    };
  }, [phase, partner.id]);

  const endCall = () => {
    const minutes = Math.max(1, Math.round(seconds / 60));
    accrueTrust(partner.id, minutes, Date.now());
    setNotice(`Call ended · ${minutes} voice min with ${partner.name} added to trust.`);
    goBackToLobby();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    void engineRef.current?.setMicrophoneEnabled(!next);
  };

  if (!passActive) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.page}>
            <Pressable onPress={goBackToLobby} accessibilityRole="button" accessibilityLabel="Back to lounge">
              <Text style={styles.backLink}>← Lounge</Text>
            </Pressable>

            <View style={styles.hero}>
              <Text style={styles.heroEmoji}>⚡</Text>
              <Text style={styles.title}>Skip the line</Text>
              <BodyText style={styles.lede}>
                Peak hours get busy. A priority pass jumps you straight into a 1-on-1 voice match
                with someone who shares a room with you — no swiping, no looks.
              </BodyText>
            </View>

            <Card style={styles.passCard}>
              <View style={styles.passRow}>
                <View>
                  <Text style={styles.passTitle}>30-minute pass</Text>
                  <Text style={styles.passMeta}>One-time · {PRIORITY_PASS_COINS} coins</Text>
                </View>
                <Badge label={`${state.economy.coins} coins`} tone="gold" />
              </View>
              <PrimaryButton
                label={`Buy pass · ${PRIORITY_PASS_COINS} coins`}
                onPress={() => {
                  purchasePriorityPass();
                  setNow(Date.now());
                }}
                disabled={state.economy.coins < PRIORITY_PASS_COINS}
              />
              {state.economy.coins < PRIORITY_PASS_COINS ? (
                <BodyText style={styles.hint}>Top up coins from your profile first.</BodyText>
              ) : null}
            </Card>

            <Card style={styles.infoCard}>
              <SectionLabel>How matching works</SectionLabel>
              <BodyText style={styles.infoLine}>· Matched on shared rooms, language and voice register.</BodyText>
              <BodyText style={styles.infoLine}>· 5-minute calls, extendable once both agree.</BodyText>
              <BodyText style={styles.infoLine}>· Voice minutes count toward trust unlocks.</BodyText>
            </Card>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <Pressable onPress={goBackToLobby} accessibilityRole="button" accessibilityLabel="Back to lounge">
              <Text style={styles.backLink}>← Lounge</Text>
            </Pressable>
            <Badge label={`${priorityMinutesLeft(state.economy, now)} min pass left`} tone="gold" />
          </View>

          {phase === 'searching' ? (
            <View style={styles.searching}>
              <GradientOrb avatarId={state.profile?.avatarId ?? 'aurora'} themeId={state.profile?.themeId ?? 'violet'} size={96} />
              <Text style={styles.title}>Finding someone…</Text>
              <BodyText style={styles.lede}>
                Priority match skips the 1-on-1 queue. Rooms open in {ROOMS.length} communities
                right now.
              </BodyText>
            </View>
          ) : (
            <View style={styles.matched}>
              <Card style={styles.partnerCard}>
                <GradientOrb avatarId={partner.avatarId} themeId={partner.themeId} size={84} />
                <Text style={styles.partnerName}>{partner.name}</Text>
                <BodyText style={styles.partnerMeta}>
                  {minutesWith(state.trust, partner.id)} min of voice together · met in {partner.metIn}
                </BodyText>
                <View style={styles.badgeRow}>
                  <Badge label="voice verified" tone="live" />
                  <Badge label="matched on trivia" />
                </View>
              </Card>

              <Text style={styles.timer}>
                {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
              </Text>
              <BodyText style={styles.lede}>
                {muted ? 'Your mic is muted.' : 'Mic live. Say hi — the games are one tap away.'}
              </BodyText>

              <View style={styles.rowGap}>
                <PrimaryButton
                  label={muted ? 'Unmute' : 'Mute'}
                  onPress={toggleMute}
                  style={styles.flex}
                />
                <GhostButton label="🎲 Game" onPress={() => setGamesOpen(true)} />
              </View>

              <PrimaryButton label="End call" onPress={endCall} />

              {state.notice ? (
                <Pressable onPress={clearNotice} accessibilityRole="button">
                  <Text style={styles.notice}>{state.notice}</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <BodyText style={styles.foot}>
            Priority matching never changes who sees your profile — trust rules still apply to every
            call.
          </BodyText>
        </View>
      </ScrollView>

      <GameOverlay visible={gamesOpen} onClose={() => setGamesOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingBottom: space.xxxl },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: space.xl, gap: space.lg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backLink: { ...typography.small, color: colors.textMuted },
  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.lg },
  heroEmoji: { fontSize: 44 },
  title: { ...typography.h1, color: colors.text, textAlign: 'center' },
  lede: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  passCard: { gap: space.md },
  passRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  passTitle: { ...typography.h3, color: colors.text },
  passMeta: { ...typography.small, color: colors.textFaint },
  hint: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  infoCard: { gap: 4, backgroundColor: colors.bgElevated },
  infoLine: { ...typography.small, color: colors.textMuted },
  searching: { alignItems: 'center', gap: space.md, paddingTop: space.xxl },
  matched: { gap: space.lg },
  partnerCard: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  partnerName: { ...typography.h2, color: colors.text },
  partnerMeta: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  badgeRow: { flexDirection: 'row', gap: space.xs, marginTop: space.xs },
  timer: { ...typography.display, color: colors.text, textAlign: 'center' },
  rowGap: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  flex: { flex: 1 },
  notice: {
    ...typography.small,
    color: colors.text,
    textAlign: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  foot: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
});
