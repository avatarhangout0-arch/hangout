import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { rankRooms } from '../domain/discovery';
import { filterBlocked } from '../domain/moderation';
import { filterRooms, getRoom, ROOMS, totalListeners, type CommunityFilter } from '../domain/rooms';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import { Badge, BodyText, Card, GradientOrb, Pill, Screen, SectionLabel } from '../ui/primitives';

const FILTERS: { id: CommunityFilter; label: string }[] = [
  { id: 'all', label: 'All rooms' },
  { id: 'diaspora', label: 'Diaspora' },
  { id: 'campus', label: 'Campus' },
];

const VIBE_COLOR: Record<string, string> = {
  chill: colors.mint,
  debate: colors.accent,
  trivia: colors.gold,
  venting: colors.primary,
  music: '#59C2FF',
};

export function LobbyScreen() {
  const { state, openRoom, openYou, openMatch } = useApp();
  const [filter, setFilter] = useState<CommunityFilter>('all');
  const [query, setQuery] = useState('');

  const rooms = useMemo(() => {
    const visible = filterBlocked(
      filterRooms(ROOMS, filter, query),
      { ids: state.blocked },
      (room) => room.host.id,
    );

    return rankRooms(visible, {
      languages: ['English'],
      hour: new Date().getHours(),
      community: filter === 'all' ? undefined : filter,
    }).map((entry) => entry.room);
  }, [filter, query, state.blocked]);
  const liveNow = totalListeners(ROOMS);
  const profile = state.profile;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.header}>
            <Pressable
              onPress={openYou}
              accessibilityRole="button"
              accessibilityLabel="Open your profile, trust and safety"
            >
              <GradientOrb avatarId={profile?.avatarId ?? 'aurora'} themeId={profile?.themeId ?? 'violet'} size={44} />
            </Pressable>
            <Pressable style={styles.headerCopy} onPress={openYou} accessibilityRole="button">
              <Text style={styles.hello}>
                {profile ? `Hey, ${profile.displayName}` : 'Hey there'}
              </Text>
              <Text style={styles.subhello}>
                {profile ? 'Verified voice · no photo on file' : 'Voice verified'}
              </Text>
            </Pressable>
            <View style={styles.coinChip}>
              <Text style={styles.coinIcon}>🪙</Text>
              <Text style={styles.coinValue}>{state.economy.coins}</Text>
            </View>
          </View>

          <Card style={styles.tonight}>
            <View style={styles.tonightTop}>
              <Badge label="tonight" tone="live" />
              <Text style={styles.tonightCount}>{liveNow} listening</Text>
            </View>
            <Text style={styles.tonightTitle}>Late Night Immigrant Stories</Text>
            <BodyText style={styles.tonightBody}>
              Hosted by Priya. Raise a hand to take a mic — no camera, no follower count.
            </BodyText>
            <View style={styles.tonightFooter}>
              <Text style={styles.tonightMeta}>9:30 PM · Toronto · English</Text>
              <Text
                style={styles.tonightCta}
                onPress={() => openRoom('room-late-night-immigrant')}
                accessibilityRole="button"
              >
                Join →
              </Text>
            </View>
          </Card>

          <Card
            onPress={openMatch}
            accessibilityLabel="Skip the line with a priority 1-on-1 voice match"
            style={styles.matchCard}
          >
            <Text style={styles.matchEmoji}>⚡</Text>
            <View style={styles.matchCopy}>
              <Text style={styles.matchTitle}>Skip the line</Text>
              <BodyText style={styles.matchBody}>Priority 1-on-1 voice match during peak hours.</BodyText>
            </View>
            <Text style={styles.matchArrow}>→</Text>
          </Card>

          <View style={styles.filters}>
            {FILTERS.map((item) => (
              <Pill
                key={item.id}
                label={item.label}
                active={filter === item.id}
                onPress={() => setFilter(item.id)}
              />
            ))}
          </View>

          <View style={styles.listHeader}>
            <SectionLabel>Open rooms</SectionLabel>
            <Text style={styles.queryHint} onPress={() => setQuery(query === 'trivia' ? '' : 'trivia')}>
              {query === 'trivia' ? 'clear' : 'try trivia'}
            </Text>
          </View>

          <View style={styles.list}>
            {rooms.map((room) => {
              const host = getRoom(room.id)?.host;
              return (
                <Card
                  key={room.id}
                  onPress={() => openRoom(room.id)}
                  accessibilityLabel={`Join ${room.title}`}
                  style={styles.roomCard}
                >
                  <View style={styles.roomTop}>
                    <GradientOrb avatarId={room.host.avatarId} themeId={room.host.themeId} size={46} />
                    <View style={styles.roomCopy}>
                      <Text style={styles.roomTitle} numberOfLines={1}>
                        {room.title}
                      </Text>
                      <Text style={styles.roomHost} numberOfLines={1}>
                        {host?.name ?? room.host.name} · {room.language}
                      </Text>
                    </View>
                    <View style={styles.livePill}>
                      <View style={[styles.liveDot, { backgroundColor: VIBE_COLOR[room.vibe] ?? colors.mint }]} />
                      <Text style={styles.liveCount}>{room.listenerCount}</Text>
                    </View>
                  </View>

                  <BodyText style={styles.roomTopic} numberOfLines={2}>
                    {room.topic}
                  </BodyText>

                  <View style={styles.roomFooter}>
                    <View style={styles.tagRow}>
                      {room.tags.slice(0, 2).map((tag) => (
                        <Badge key={tag} label={tag} />
                      ))}
                    </View>
                    <Text style={styles.seats}>{room.stageSeats} mic seats</Text>
                  </View>
                </Card>
              );
            })}

            {rooms.length === 0 ? (
              <Card style={styles.empty}>
                <Text style={styles.emptyTitle}>Nothing here yet</Text>
                <BodyText>Try another community filter — rooms rotate every evening.</BodyText>
              </Card>
            ) : null}
          </View>

          <BodyText style={styles.footnote}>
            Listening is free. Tips are optional. Every room has a host on the mic and report tools
            one tap away.
          </BodyText>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingBottom: space.xxxl,
  },
  page: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: space.xl,
    gap: space.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headerCopy: {
    flex: 1,
  },
  hello: {
    ...typography.h2,
    color: colors.text,
  },
  subhello: {
    ...typography.small,
    color: colors.textFaint,
  },
  coinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  coinIcon: {
    fontSize: 13,
  },
  coinValue: {
    ...typography.small,
    color: colors.gold,
  },
  tonight: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.primarySoft,
    gap: space.sm,
  },
  tonightTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tonightCount: {
    ...typography.tiny,
    color: colors.textMuted,
    textTransform: 'none',
    letterSpacing: 0,
  },
  tonightTitle: {
    ...typography.h2,
    color: colors.text,
  },
  tonightBody: {
    ...typography.small,
    color: colors.textMuted,
  },
  tonightFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.xs,
  },
  tonightMeta: {
    ...typography.tiny,
    color: colors.textFaint,
    textTransform: 'none',
    letterSpacing: 0,
  },
  tonightCta: {
    ...typography.small,
    color: colors.primary,
  },
  matchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
  },
  matchEmoji: { fontSize: 22 },
  matchCopy: { flex: 1, gap: 2 },
  matchTitle: { ...typography.h3, color: colors.text },
  matchBody: { ...typography.small, color: colors.textMuted },
  matchArrow: { color: colors.textFaint, fontSize: 16 },
  filters: {
    flexDirection: 'row',
    gap: space.sm,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.sm,
  },
  queryHint: {
    ...typography.tiny,
    color: colors.textFaint,
    textTransform: 'none',
    letterSpacing: 0,
  },
  list: {
    gap: space.md,
  },
  roomCard: {
    gap: space.sm,
  },
  roomTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  roomCopy: {
    flex: 1,
    gap: 2,
  },
  roomTitle: {
    ...typography.h3,
    color: colors.text,
  },
  roomHost: {
    ...typography.small,
    color: colors.textFaint,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveCount: {
    ...typography.tiny,
    color: colors.text,
    textTransform: 'none',
    letterSpacing: 0,
  },
  roomTopic: {
    ...typography.small,
    color: colors.textMuted,
  },
  roomFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    gap: space.xs,
  },
  seats: {
    ...typography.tiny,
    color: colors.textFaint,
    textTransform: 'none',
    letterSpacing: 0,
  },
  empty: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xl,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
  },
  footnote: {
    ...typography.small,
    color: colors.textFaint,
    textAlign: 'center',
    paddingHorizontal: space.md,
  },
});
