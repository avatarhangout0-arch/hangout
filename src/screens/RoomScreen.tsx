import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { GIFTS } from '../domain/economy';
import { buildInviteLink, inviteMessage } from '../domain/invite';
import { REPORT_REASONS, type ReportReason } from '../domain/moderation';
import { getRoom } from '../domain/rooms';
import {
  admitNext,
  audienceCount,
  createDemoStage,
  isOnStage,
  leaveStage,
  lowerHand,
  queuePosition,
  raiseHand,
  toggleMic,
  type StageState,
} from '../domain/stage';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import { GameOverlay } from '../ui/GameOverlay';
import { Badge, BodyText, Card, GradientOrb, PrimaryButton, Screen, SectionLabel } from '../ui/primitives';
import { createVoiceRuntime } from '../voice/runtime';
import type { VoiceEngine } from '../voice/VoiceEngine';

const REACTIONS = ['👏', '🔥', '💜', '😂', '🎉'];
const HOST_ADMIT_DELAY_MS = 2600;

interface FloatingReaction {
  key: number;
  emoji: string;
}

export function RoomScreen() {
  const { state, goBackToLobby, accrueTrust, purchaseGift, clearNotice, blockPeer, reportPeer } =
    useApp();
  const room = state.activeRoomId ? getRoom(state.activeRoomId) : undefined;
  const profile = state.profile;

  const self = useMemo(
    () => ({
      id: profile?.id ?? 'self',
      name: profile?.displayName ?? 'You',
      avatarId: profile?.avatarId ?? 'aurora',
      themeId: profile?.themeId ?? 'violet',
    }),
    [profile],
  );

  const [stage, setStage] = useState<StageState | null>(() =>
    room ? createDemoStage(room, self) : null,
  );
  const [toast, setToast] = useState<string | null>(null);
  const [engineStatus, setEngineStatus] = useState<string>('idle');
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('harassment');
  const [reportDetail, setReportDetail] = useState('');

  const engineRef = useRef<VoiceEngine | null>(null);
  const admitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    if (!room) return;
    const { engine } = createVoiceRuntime({ displayName: self.name });
    engineRef.current = engine;
    const unsubscribe = engine.on((event) => {
      if (event.type === 'connected') setEngineStatus('connected');
      if (event.type === 'disconnected') setEngineStatus('disconnected');
      if (event.type === 'error') flash(event.message);
    });
    void engine.connect({ roomId: room.id, participantId: self.id, role: 'listener' });

    return () => {
      unsubscribe();
      void engine.disconnect('left-room');
      engineRef.current = null;
    };
  }, [room, self.id, flash]);

  useEffect(
    () => () => {
      if (admitTimer.current) clearTimeout(admitTimer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // Economy and trust actions speak through the store notice; surface it once.
  useEffect(() => {
    if (!state.notice) return;
    flash(state.notice);
    clearNotice();
  }, [state.notice, flash, clearNotice]);

  const onStage = stage ? isOnStage(stage, self.id) : false;
  const inQueue = stage ? stage.queue.includes(self.id) : false;
  const position = stage ? queuePosition(stage, self.id) : 0;

  // Trust minutes accrue only from real time on a mic together — 30s of stage
  // time counts as one shared minute with every other speaker.
  useEffect(() => {
    if (!stage || !onStage) return;
    const timer = setInterval(() => {
      for (const seat of stage.seats) {
        if (seat && seat.id !== self.id) accrueTrust(seat.id, 1, Date.now());
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [stage, onStage, self.id, accrueTrust]);

  // The host "admits" you a couple of seconds after you reach the front of the
  // queue, so the hand-raise flow is demoable end to end without a second
  // device. A real room drives this from the host's admit action.
  useEffect(() => {
    if (!stage || onStage || !inQueue || position !== 1) return;
    admitTimer.current = setTimeout(() => {
      setStage((current) => {
        if (!current) return current;
        const result = admitNext(current);
        if (!result.ok) return current;
        void engineRef.current?.setRole('speaker');
        void engineRef.current?.setMicrophoneEnabled(true);
        flash(result.message ?? 'You are on the mic.');
        return result.state;
      });
    }, HOST_ADMIT_DELAY_MS);

    return () => {
      if (admitTimer.current) clearTimeout(admitTimer.current);
    };
  }, [stage, onStage, inQueue, position, flash]);

  if (!room || !stage) {
    return (
      <Screen>
        <View style={styles.missing}>
          <Text style={styles.title}>This room closed.</Text>
          <BodyText style={styles.muted}>Pick another room from the lounge.</BodyText>
          <Pressable onPress={goBackToLobby} accessibilityRole="button">
            <Text style={styles.backLink}>← Back to lounge</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const handleHand = () => {
    if (onStage) {
      const result = leaveStage(stage, self.id);
      if (result.ok) {
        setStage(result.state);
        void engineRef.current?.setMicrophoneEnabled(false);
        void engineRef.current?.setRole('listener');
        flash('Mic released.');
      }
      return;
    }

    if (inQueue) {
      const result = lowerHand(stage, self.id);
      if (result.ok) setStage(result.state);
      flash('Hand lowered.');
      return;
    }

    const result = raiseHand(stage, self.id);
    setStage(result.state);
    flash(result.message ?? 'Hand raised.');
  };

  const handleMic = () => {
    const result = toggleMic(stage, self.id);
    if (!result.ok) return;
    setStage(result.state);
    const seat = result.state.seats.find((candidate) => candidate?.id === self.id);
    void engineRef.current?.setMicrophoneEnabled(!(seat?.micMuted ?? true));
  };

  const handleReaction = (emoji: string) => {
    const key = Date.now() + Math.random();
    setReactions((current) => [...current, { key, emoji }].slice(-6));
    setTimeout(() => {
      setReactions((current) => current.filter((item) => item.key !== key));
    }, 2400);
  };

  const listeners = audienceCount(stage) + stage.seats.filter(Boolean).length;
  const audience = Object.values(stage.audience);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <Pressable onPress={goBackToLobby} accessibilityRole="button" accessibilityLabel="Back to lounge">
              <Text style={styles.backLink}>← Lounge</Text>
            </Pressable>
            <View style={styles.topActions}>
              <Pressable
                onPress={async () => {
                  const link = buildInviteLink(room.id, room.host.name.toLowerCase());
                  await Clipboard.setStringAsync(link);
                  flash(inviteMessage(room.title, link));
                }}
                accessibilityRole="button"
                accessibilityLabel="Copy invite link"
              >
                <Text style={styles.topAction}>Invite</Text>
              </Pressable>
              <Pressable
                onPress={() => setSafetyOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Report or block the host"
              >
                <Text style={styles.topAction}>Report</Text>
              </Pressable>
              <View style={styles.liveChip}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>LIVE · {listeners}</Text>
              </View>
            </View>
          </View>

          <View style={styles.titleCopy}>
            <Text style={styles.title}>{room.title}</Text>
            <BodyText style={styles.muted}>{room.topic}</BodyText>
          </View>

          <View style={styles.badgeRow}>
            <Badge label={room.language} />
            <Badge label={room.community} />
            <Badge label={engineStatus === 'connected' ? 'audio connected' : 'connecting…'} tone="gold" />
          </View>

          <BodyText style={styles.trustNote}>
            {onStage
              ? 'Voice minutes with the other speakers count toward trust unlocks.'
              : 'Listening does not count toward unlocks — only shared mic time does.'}
          </BodyText>

          <Card style={styles.stage}>
            <View style={styles.stageHeader}>
              <SectionLabel>On stage</SectionLabel>
              <Text style={styles.queueInfo}>
                {stage.queue.length > 0 ? `${stage.queue.length} hand(s) up` : 'no hands up'}
              </Text>
            </View>

            <View style={styles.seatRow}>
              {stage.seats.map((seat, index) => {
                if (!seat) {
                  const waiting = stage.queue.length > 0;
                  return (
                    <View key={`open-${index}`} style={styles.openSeat}>
                      <Text style={styles.openIcon}>{waiting ? '✋' : '＋'}</Text>
                      <Text style={styles.seatLabel}>open</Text>
                    </View>
                  );
                }

                const isSelf = seat.id === self.id;
                return (
                  <View key={seat.id} style={styles.seat}>
                    <View style={[styles.speakingRing, seat.speaking && !seat.micMuted && styles.speakingActive]}>
                      <GradientOrb avatarId={seat.avatarId} themeId={seat.themeId} size={54} />
                      <View style={[styles.micBadge, seat.micMuted && styles.micBadgeMuted]}>
                        <Text style={styles.micBadgeIcon}>{seat.micMuted ? '🔇' : '🎙'}</Text>
                      </View>
                    </View>
                    <Text style={[styles.seatName, isSelf && styles.seatNameSelf]} numberOfLines={1}>
                      {isSelf ? 'You' : seat.name}
                    </Text>
                    <Text style={styles.seatRole}>{seat.role === 'host' ? 'host' : 'speaker'}</Text>
                  </View>
                );
              })}
            </View>
          </Card>

          <View style={styles.actions}>
            {onStage ? (
              <View style={styles.rowGap}>
                <PrimaryButton
                  label={
                    stage.seats.find((seat) => seat?.id === self.id)?.micMuted
                      ? 'Unmute mic'
                      : 'Mute mic'
                  }
                  onPress={handleMic}
                  style={styles.flex}
                />
                <Pressable onPress={handleHand} style={styles.secondaryAction} accessibilityRole="button">
                  <Text style={styles.secondaryLabel}>Leave stage</Text>
                </Pressable>
              </View>
            ) : (
              <PrimaryButton
                label={inQueue ? `Hand up · #${position} · tap to cancel` : 'Raise hand to speak'}
                onPress={handleHand}
                disabled={position === 1}
              />
            )}
            {inQueue && position === 1 ? (
              <BodyText style={styles.waiting}>The host is about to bring you up…</BodyText>
            ) : null}
          </View>

          <Card style={styles.audienceCard}>
            <View style={styles.stageHeader}>
              <SectionLabel>In the audience</SectionLabel>
              <Text style={styles.queueInfo}>{audience.length} listening</Text>
            </View>
            <View style={styles.audienceRow}>
              {audience.slice(0, 6).map((person) => (
                <View key={person.id} style={styles.audiencePerson}>
                  <GradientOrb avatarId={person.avatarId} themeId={person.themeId} size={34} ring={false} />
                  <Text style={styles.audienceName} numberOfLines={1}>
                    {person.id === self.id ? 'You' : person.name}
                  </Text>
                </View>
              ))}
              {audience.length > 6 ? (
                <View style={styles.audienceMore}>
                  <Text style={styles.audienceMoreText}>+{audience.length - 6}</Text>
                </View>
              ) : null}
            </View>
          </Card>

          <Card
            onPress={() => setGamesOpen(true)}
            accessibilityLabel="Play an icebreaker game"
            style={styles.gamesCard}
          >
            <Text style={styles.gamesEmoji}>🎲</Text>
            <View style={styles.gamesCopy}>
              <Text style={styles.gamesTitle}>Play an icebreaker</Text>
              <BodyText style={styles.gamesBody}>Trivia, two truths, or 60-second charades.</BodyText>
            </View>
            <Text style={styles.gamesArrow}>→</Text>
          </Card>

          <View style={styles.reactionBar}>
            {REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                onPress={() => handleReaction(emoji)}
                accessibilityRole="button"
                accessibilityLabel={`React ${emoji}`}
                style={styles.reactionButton}
              >
                <Text style={styles.reactionEmoji}>{emoji}</Text>
              </Pressable>
            ))}
          </View>

          <Card style={styles.giftCard}>
            <View style={styles.stageHeader}>
              <SectionLabel>Send a gift</SectionLabel>
              <Text style={styles.queueInfo}>{state.economy.coins} coins</Text>
            </View>
            <View style={styles.giftRow}>
              {GIFTS.map((gift) => (
                <Pressable
                  key={gift.id}
                  onPress={() => purchaseGift(gift.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${gift.name} for ${gift.coins} coins`}
                  style={styles.gift}
                >
                  <Text style={styles.giftEmoji}>{gift.emoji}</Text>
                  <Text style={styles.giftPrice}>{gift.coins}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.giftNote}>55% goes straight to the host.</Text>
          </Card>

          <View style={styles.floatingRow} pointerEvents="none">
            {reactions.map((item) => (
              <Text key={item.key} style={styles.floatingEmoji}>
                {item.emoji}
              </Text>
            ))}
          </View>

          {toast ? (
            <View style={styles.toast}>
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          ) : null}

          <BodyText style={styles.foot}>
            Demo audio transport: mic seats, queue and roles run through the same engine interface a
            LiveKit build would use.
          </BodyText>
        </View>
      </ScrollView>

      <GameOverlay visible={gamesOpen} onClose={() => setGamesOpen(false)} />

      <Modal visible={safetyOpen} transparent animationType="slide" onRequestClose={() => setSafetyOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View>
                <SectionLabel>Safety</SectionLabel>
                <Text style={styles.sheetTitle}>Report {room.host.name}</Text>
              </View>
              <Pressable
                onPress={() => setSafetyOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close report sheet"
                style={styles.sheetClose}
              >
                <Text style={styles.sheetCloseLabel}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.reasonRow}>
              {REPORT_REASONS.map((reason) => (
                <Pressable
                  key={reason.id}
                  onPress={() => setReportReason(reason.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: reportReason === reason.id }}
                  style={[styles.reasonChip, reportReason === reason.id && styles.reasonChipActive]}
                >
                  <Text style={styles.reasonLabel}>{reason.label}</Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={reportDetail}
              onChangeText={setReportDetail}
              placeholder="What happened? (optional)"
              placeholderTextColor={colors.textFaint}
              multiline
              maxLength={300}
              style={[styles.input, styles.reportInput]}
              accessibilityLabel="Report details"
            />

            <PrimaryButton
              label="Submit report"
              onPress={() => {
                reportPeer(room.host.id, reportReason, reportDetail);
                setReportDetail('');
                setSafetyOpen(false);
              }}
            />
            <Pressable
              onPress={() => {
                blockPeer(room.host.id);
                setSafetyOpen(false);
                goBackToLobby();
              }}
              accessibilityRole="button"
              accessibilityLabel="Block this host and leave"
            >
              <Text style={styles.blockLink}>Block {room.host.name} and leave</Text>
            </Pressable>
            <BodyText style={styles.sheetNote}>
              Blocks are immediate and local. Reports go to the host review queue; urgent reasons
              jump it.
            </BodyText>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingBottom: space.xxxl },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: space.xl, gap: space.lg },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  topAction: { ...typography.small, color: colors.textMuted },
  sheetBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
    gap: space.md,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { ...typography.h2, color: colors.text, marginTop: 2 },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCloseLabel: { color: colors.textMuted, fontSize: 15 },
  sheetNote: { ...typography.small, color: colors.textFaint },
  reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  reasonChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reasonChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reasonLabel: { ...typography.small, color: colors.textMuted },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 12,
    color: colors.text,
  },
  reportInput: { minHeight: 76, textAlignVertical: 'top' },
  blockLink: { ...typography.small, color: colors.danger, textAlign: 'center' },
  backLink: { ...typography.small, color: colors.textMuted },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 92, 157, 0.14)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  liveText: { ...typography.tiny, color: colors.text },
  titleCopy: { gap: space.xs },
  title: { ...typography.h1, color: colors.text },
  muted: { ...typography.small, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  stage: { gap: space.lg },
  stageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  queueInfo: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  seatRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  seat: { flex: 1, alignItems: 'center', gap: 4, maxWidth: 92 },
  speakingRing: {
    padding: 3,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  speakingActive: { borderColor: colors.mint },
  micBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  micBadgeMuted: { backgroundColor: colors.surfaceAlt },
  micBadgeIcon: { fontSize: 10 },
  seatName: { ...typography.small, color: colors.text, marginTop: 2 },
  seatNameSelf: { color: colors.mint },
  seatRole: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  openSeat: {
    flex: 1,
    maxWidth: 92,
    height: 92,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: colors.bg,
  },
  openIcon: { fontSize: 18 },
  seatLabel: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  actions: { gap: space.sm },
  rowGap: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  flex: { flex: 1 },
  secondaryAction: {
    paddingHorizontal: space.lg,
    paddingVertical: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryLabel: { ...typography.small, color: colors.textMuted },
  waiting: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
  audienceCard: { gap: space.md },
  audienceRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  audiencePerson: { alignItems: 'center', gap: 4, width: 44 },
  audienceName: { ...typography.tiny, color: colors.textMuted, textTransform: 'none', letterSpacing: 0 },
  audienceMore: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audienceMoreText: { ...typography.tiny, color: colors.textMuted },
  gamesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderColor: colors.primarySoft,
    backgroundColor: colors.surfaceAlt,
  },
  gamesEmoji: { fontSize: 24 },
  gamesCopy: { flex: 1, gap: 2 },
  gamesTitle: { ...typography.h3, color: colors.text },
  gamesBody: { ...typography.small, color: colors.textMuted },
  gamesArrow: { color: colors.textFaint, fontSize: 16 },
  giftCard: { gap: space.md, backgroundColor: colors.bgElevated },
  giftRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  gift: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.surface,
  },
  giftEmoji: { fontSize: 20 },
  giftPrice: { ...typography.tiny, color: colors.gold, textTransform: 'none', letterSpacing: 0 },
  giftNote: { ...typography.small, color: colors.textFaint },
  reactionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  reactionButton: { paddingHorizontal: 8, paddingVertical: 2 },
  reactionEmoji: { fontSize: 22 },
  floatingRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 26,
  },
  floatingEmoji: { fontSize: 20 },
  toast: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  toastText: { ...typography.small, color: colors.text, textAlign: 'center' },
  trustNote: { ...typography.small, color: colors.textFaint },
  foot: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
});
