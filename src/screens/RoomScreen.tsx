import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getRoom } from '../domain/rooms';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import { Badge, BodyText, Card, GradientOrb, Screen, SectionLabel } from '../ui/primitives';

export function RoomScreen() {
  const { state, goBackToLobby } = useApp();
  const room = state.activeRoomId ? getRoom(state.activeRoomId) : undefined;

  if (!room) {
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

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <Pressable onPress={goBackToLobby} accessibilityRole="button" accessibilityLabel="Back to lounge">
            <Text style={styles.backLink}>← Lounge</Text>
          </Pressable>

          <View style={styles.titleRow}>
            <View style={styles.titleCopy}>
              <Text style={styles.title}>{room.title}</Text>
              <BodyText style={styles.muted}>{room.topic}</BodyText>
            </View>
          </View>

          <View style={styles.badgeRow}>
            <Badge label={`${room.listenerCount} listening`} tone="live" />
            <Badge label={room.language} />
            <Badge label={room.community} />
          </View>

          <Card style={styles.stage}>
            <SectionLabel>On stage</SectionLabel>
            <View style={styles.hostRow}>
              <GradientOrb avatarId={room.host.avatarId} themeId={room.host.themeId} size={52} />
              <View style={styles.hostCopy}>
                <Text style={styles.hostName}>{room.host.name}</Text>
                <Text style={styles.hostTag}>{room.host.tagline}</Text>
              </View>
              <Badge label="host" tone="gold" />
            </View>

            <View style={styles.seatRow}>
              {Array.from({ length: room.stageSeats }).map((_, index) => (
                <View key={index} style={styles.seat}>
                  <Text style={styles.seatIcon}>{index === 0 ? '🎧' : '＋'}</Text>
                  <Text style={styles.seatLabel}>{index === 0 ? 'Host' : 'Open'}</Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={styles.next}>
            <Text style={styles.nextTitle}>Live audience arrives next</Text>
            <BodyText style={styles.muted}>
              Phase 2 wires the real room: mic seats, the hand-raise queue, live reactions, and the
              voice engine that joins you to the stage.
            </BodyText>
          </Card>

          <BodyText style={styles.foot}>Everyone here passed the same 5-second voice check.</BodyText>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingBottom: space.xxxl },
  page: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: space.xl,
    gap: space.lg,
  },
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  backLink: { ...typography.small, color: colors.textMuted },
  titleRow: { flexDirection: 'row', gap: space.md },
  titleCopy: { flex: 1, gap: space.xs },
  title: { ...typography.h1, color: colors.text },
  muted: { ...typography.small, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  stage: { gap: space.md },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hostCopy: { flex: 1 },
  hostName: { ...typography.h3, color: colors.text },
  hostTag: { ...typography.small, color: colors.textFaint },
  seatRow: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  seat: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 78,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: colors.bg,
  },
  seatIcon: { fontSize: 16 },
  seatLabel: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  next: { gap: space.xs, backgroundColor: colors.bgElevated },
  nextTitle: { ...typography.h3, color: colors.text },
  foot: { ...typography.small, color: colors.textFaint, textAlign: 'center' },
});
