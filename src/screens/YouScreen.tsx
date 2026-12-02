import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  COIN_PACKS,
  COSMETICS,
  isPriorityActive,
  PRIORITY_PASS_COINS,
  priorityMinutesLeft,
  WELCOME_COINS,
} from '../domain/economy';
import {
  applyModeration,
  assessMessage,
  SAFETY_COPY,
  type ModerationResult,
  type SafetySettings,
} from '../domain/safety';
import {
  progressToUnlock,
  remainingMinutes,
  TRUST_PEERS,
  UNLOCK_MINUTES,
  unlockStatus,
  minutesWith,
} from '../domain/trust';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import { Badge, BodyText, Card, GhostButton, GradientOrb, PrimaryButton, Screen, SectionLabel } from '../ui/primitives';

const REGISTER_LABEL: Record<string, string> = {
  lower: 'Deeper voice',
  mid: 'Mid voice',
  higher: 'Higher voice',
};

const SAFETY_ROWS: { key: keyof SafetySettings; label: string; detail: string }[] = [
  { key: 'faceBlur', label: 'Face blur', detail: 'Always on in live rooms' },
  { key: 'voiceModeration', label: 'Voice moderation', detail: 'Scores transcripts on device' },
  { key: 'autoMute', label: 'Auto-mute repeat offenders', detail: 'Two flags mutes the mic' },
  { key: 'hostReview', label: 'Host review', detail: 'Hosts see flagged moments' },
];

const SAMPLES = [
  { label: 'Friendly', text: 'That was a great point, I never thought of it that way.' },
  { label: 'Harsh', text: 'You are such a loser, nobody wants you here.' },
  { label: 'Threat', text: 'I will find you after this and beat you.' },
];

export function YouScreen() {
  const {
    state,
    goBackToLobby,
    requestTrust,
    acceptTrust,
    simulatePeerAccept,
    toggleSafetySetting,
    clearNotice,
    purchaseCoins,
    purchaseCosmetic,
    purchasePriorityPass,
  } = useApp();

  const profile = state.profile;
  const [modResult, setModResult] = useState<ModerationResult | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const passActive = isPriorityActive(state.economy, now);
  const [strikes, setStrikes] = useState(0);
  const [modMessage, setModMessage] = useState<string | null>(null);

  const runSample = (text: string) => {
    const result = assessMessage(text);
    const outcome = applyModeration(strikes, result);
    setModResult(result);
    setStrikes(outcome.strikes);
    setModMessage(outcome.message);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <Pressable onPress={goBackToLobby} accessibilityRole="button" accessibilityLabel="Back to lounge">
              <Text style={styles.backLink}>← Lounge</Text>
            </Pressable>
            <Badge label="voice verified" tone="gold" />
          </View>

          <Card style={styles.profileCard}>
            <GradientOrb
              avatarId={profile?.avatarId ?? 'aurora'}
              themeId={profile?.themeId ?? 'violet'}
              size={72}
            />
            <View style={styles.profileCopy}>
              <Text style={styles.profileName}>{profile?.displayName ?? 'You'}</Text>
              <BodyText style={styles.profileMeta}>
                {REGISTER_LABEL[profile?.voiceProfile ?? 'mid']} · no photo on file
              </BodyText>
              <View style={styles.chipRow}>
                <Badge label={`${state.economy.coins} coins`} tone="gold" />
                <Badge label="5s check passed" />
              </View>
            </View>
          </Card>

          {state.notice ? (
            <Pressable onPress={clearNotice} accessibilityRole="button" accessibilityLabel="Dismiss notice">
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{state.notice}</Text>
              </View>
            </Pressable>
          ) : null}

          <View style={styles.sectionHeader}>
            <SectionLabel>Wallet</SectionLabel>
          </View>

          <Card style={styles.walletCard}>
            <View style={styles.walletTop}>
              <View>
                <Text style={styles.walletBalance}>{state.economy.coins.toLocaleString()}</Text>
                <Text style={styles.walletLabel}>coins · {WELCOME_COINS} free at signup</Text>
              </View>
              <Badge
                label={passActive ? `${priorityMinutesLeft(state.economy, now)} min priority` : 'no priority pass'}
                tone={passActive ? 'gold' : 'muted'}
              />
            </View>

            <BodyText style={styles.sectionLede}>
              Talking, listening and games are free. Coins are only for gifts, cosmetics and
              skipping the peak-hour queue.
            </BodyText>

            <View style={styles.packRow}>
              {COIN_PACKS.map((pack) => (
                <Pressable
                  key={pack.id}
                  onPress={() => purchaseCoins(pack.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Buy ${pack.coins + pack.bonusCoins} coins for $${pack.priceUsd}`}
                  style={styles.pack}
                >
                  <Text style={styles.packCoins}>{pack.coins + pack.bonusCoins}</Text>
                  <Text style={styles.packPrice}>${pack.priceUsd.toFixed(2)}</Text>
                  {pack.bonusCoins > 0 ? (
                    <Text style={styles.packBonus}>+{pack.bonusCoins} bonus</Text>
                  ) : (
                    <Text style={styles.packBonus}>{pack.tagline}</Text>
                  )}
                </Pressable>
              ))}
            </View>

            <View style={styles.walletMetaRow}>
              <Text style={styles.walletMeta}>Host payouts: {state.economy.hostEarnings} coins</Text>
              <Text style={styles.walletMeta}>Spent: {state.economy.spent}</Text>
            </View>

            {passActive ? (
              <Text style={styles.walletMeta}>
                Priority match active · {priorityMinutesLeft(state.economy, now)} min left
              </Text>
            ) : (
              <Pressable
                onPress={() => {
                  purchasePriorityPass();
                  setNow(Date.now());
                }}
                accessibilityRole="button"
                accessibilityLabel={`Buy a priority pass for ${PRIORITY_PASS_COINS} coins`}
              >
                <Text style={styles.walletLink}>Buy a 30-minute priority pass · {PRIORITY_PASS_COINS} coins</Text>
              </Pressable>
            )}
          </Card>

          <Card style={styles.storeCard}>
            <SectionLabel>Cosmetics</SectionLabel>
            {COSMETICS.map((cosmetic) => {
              const owned = state.economy.ownedCosmetics.includes(cosmetic.id);
              return (
                <View key={cosmetic.id} style={styles.cosmeticRow}>
                  <Text style={styles.cosmeticPreview}>{cosmetic.preview}</Text>
                  <View style={styles.cosmeticCopy}>
                    <Text style={styles.cosmeticName}>{cosmetic.name}</Text>
                    <Text style={styles.cosmeticDetail}>{cosmetic.detail}</Text>
                  </View>
                  {owned ? (
                    <Badge label="owned" tone="live" />
                  ) : (
                    <Pressable
                      onPress={() => purchaseCosmetic(cosmetic.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Buy ${cosmetic.name} for ${cosmetic.price} coins`}
                      style={styles.cosmeticButton}
                    >
                      <Text style={styles.cosmeticPrice}>{cosmetic.price} 🪙</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </Card>

          <View style={styles.sectionHeader}>
            <SectionLabel>Progressive trust</SectionLabel>
          </View>
          <BodyText style={styles.sectionLede}>
            Photos and handles stay blurred until you have both spent {UNLOCK_MINUTES} voice minutes
            together and both agree. Minutes only accrue from time on a mic together.
          </BodyText>

          <View style={styles.list}>
            {TRUST_PEERS.map((peer) => {
              const status = unlockStatus(state.trust, peer.id);
              const minutes = minutesWith(state.trust, peer.id);
              const remaining = remainingMinutes(state.trust, peer.id);
              const progress = progressToUnlock(state.trust, peer.id);

              return (
                <Card key={peer.id} style={styles.peerCard}>
                  <View style={styles.peerTop}>
                    <GradientOrb avatarId={peer.avatarId} themeId={peer.themeId} size={46} />
                    <View style={styles.peerCopy}>
                      <Text style={styles.peerName}>{peer.name}</Text>
                      <Text style={styles.peerMeta}>{peer.metIn}</Text>
                    </View>
                    {status === 'unlocked' ? (
                      <Badge label="unlocked" tone="live" />
                    ) : status === 'me-waiting' ? (
                      <Badge label="waiting on them" />
                    ) : status === 'peer-waiting' ? (
                      <Badge label="wants in" tone="gold" />
                    ) : (
                      <Badge label="locked" />
                    )}
                  </View>

                  <View style={styles.progressRow}>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                    </View>
                    <Text style={styles.minutes}>
                      {Math.min(minutes, UNLOCK_MINUTES)}/{UNLOCK_MINUTES} min
                    </Text>
                  </View>

                  {status === 'unlocked' ? (
                    <View style={styles.unlockedRow}>
                      <Text style={styles.handle}>{peer.handle}</Text>
                      <Text style={styles.unlockedNote}>Photo + handle unlocked</Text>
                    </View>
                  ) : status === 'peer-waiting' ? (
                    <PrimaryButton label="Accept & unlock" onPress={() => acceptTrust(peer.id)} />
                  ) : status === 'me-waiting' ? (
                    <View style={styles.waitingRow}>
                      <Text style={styles.waitingText}>Request sent. Their turn.</Text>
                      <Pressable onPress={() => simulatePeerAccept(peer.id)} accessibilityRole="button">
                        <Text style={styles.demoLink}>demo: they reply</Text>
                      </Pressable>
                    </View>
                  ) : remaining > 0 ? (
                    <View style={styles.lockedButton}>
                      <Text style={styles.lockedLabel}>
                        {remaining} more min on a mic to request
                      </Text>
                    </View>
                  ) : (
                    <PrimaryButton label="Request unlock" onPress={() => requestTrust(peer.id)} />
                  )}
                </Card>
              );
            })}
          </View>

          <View style={styles.sectionHeader}>
            <SectionLabel>Safety</SectionLabel>
          </View>

          <Card style={styles.safetyCard}>
            {SAFETY_ROWS.map((row) => (
              <View key={row.key} style={styles.safetyRow}>
                <View style={styles.safetyCopy}>
                  <Text style={styles.safetyLabel}>{row.label}</Text>
                  <Text style={styles.safetyDetail}>{row.detail}</Text>
                </View>
                <Switch
                  value={state.safety[row.key]}
                  onValueChange={() => toggleSafetySetting(row.key)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={state.safety[row.key] ? '#FFFFFF' : colors.textFaint}
                />
              </View>
            ))}
          </Card>

          <Card style={styles.classifierCard}>
            <SectionLabel>Try the moderation classifier</SectionLabel>
            <BodyText style={styles.sectionLede}>
              Same scoring path every voice transcript takes. Two flags mute, three remove.
            </BodyText>
            <View style={styles.sampleRow}>
              {SAMPLES.map((sample) => (
                <Pressable
                  key={sample.label}
                  onPress={() => runSample(sample.text)}
                  accessibilityRole="button"
                  accessibilityLabel={`Test ${sample.label} message`}
                  style={styles.sampleChip}
                >
                  <Text style={styles.sampleLabel}>{sample.label}</Text>
                </Pressable>
              ))}
            </View>

            {modResult ? (
              <View style={styles.modResult}>
                <Text style={styles.modScore}>
                  Toxicity {Math.round(modResult.score * 100)}% · action: {modResult.action}
                </Text>
                <Text style={styles.modDetail}>
                  {modResult.categories.length > 0
                    ? modResult.categories.join(' · ')
                    : 'no categories matched'}
                </Text>
                <Text style={styles.modMessage}>{modMessage}</Text>
              </View>
            ) : null}

            <View style={styles.safetyFooter}>
              <Text style={styles.strikeText}>Your strikes: {strikes}</Text>
              {strikes > 0 ? (
                <Pressable onPress={() => setStrikes(0)} accessibilityRole="button">
                  <Text style={styles.demoLink}>reset</Text>
                </Pressable>
              ) : null}
            </View>
          </Card>

          <View style={styles.policy}>
            {SAFETY_COPY.map((line) => (
              <Text key={line} style={styles.policyLine}>
                · {line}
              </Text>
            ))}
          </View>

          <GhostButton label="Back to lounge" onPress={goBackToLobby} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingBottom: space.xxxl },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: space.xl, gap: space.lg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backLink: { ...typography.small, color: colors.textMuted },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: space.lg, backgroundColor: colors.bgElevated },
  profileCopy: { flex: 1, gap: 4 },
  profileName: { ...typography.h2, color: colors.text },
  profileMeta: { ...typography.small, color: colors.textMuted },
  chipRow: { flexDirection: 'row', gap: space.xs, marginTop: space.xs },
  notice: {
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  noticeText: { ...typography.small, color: colors.text },
  sectionHeader: { marginTop: space.sm },
  sectionLede: { ...typography.small, color: colors.textFaint },
  list: { gap: space.md },
  peerCard: { gap: space.md },
  peerTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  peerCopy: { flex: 1 },
  peerName: { ...typography.h3, color: colors.text },
  peerMeta: { ...typography.small, color: colors.textFaint },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  progressTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderSoft,
    overflow: 'hidden',
  },
  progressFill: { height: 5, backgroundColor: colors.mint },
  minutes: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  unlockedRow: { gap: 2 },
  handle: { ...typography.h3, color: colors.mint },
  unlockedNote: { ...typography.small, color: colors.textMuted },
  waitingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  waitingText: { ...typography.small, color: colors.textMuted },
  demoLink: { ...typography.tiny, color: colors.primary, textTransform: 'none', letterSpacing: 0 },
  lockedButton: {
    paddingVertical: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    backgroundColor: colors.bg,
  },
  lockedLabel: { ...typography.small, color: colors.textFaint },
  walletCard: { gap: space.md, backgroundColor: colors.bgElevated },
  walletTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  walletBalance: { ...typography.display, color: colors.gold },
  walletLabel: { ...typography.small, color: colors.textFaint },
  packRow: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  pack: {
    flexGrow: 1,
    minWidth: '22%',
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  packCoins: { ...typography.h3, color: colors.text },
  packPrice: { ...typography.small, color: colors.gold },
  packBonus: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  walletMetaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  walletMeta: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  walletLink: { ...typography.small, color: colors.primary },
  storeCard: { gap: space.md },
  cosmeticRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cosmeticPreview: { fontSize: 22 },
  cosmeticCopy: { flex: 1, gap: 1 },
  cosmeticName: { ...typography.h3, color: colors.text },
  cosmeticDetail: { ...typography.small, color: colors.textFaint },
  cosmeticButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cosmeticPrice: { ...typography.small, color: colors.text },
  safetyCard: { gap: space.md },
  safetyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  safetyCopy: { flex: 1, gap: 1 },
  safetyLabel: { ...typography.h3, color: colors.text },
  safetyDetail: { ...typography.small, color: colors.textFaint },
  classifierCard: { gap: space.sm, backgroundColor: colors.bgElevated },
  sampleRow: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', marginTop: space.xs },
  sampleChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sampleLabel: { ...typography.small, color: colors.textMuted },
  modResult: {
    marginTop: space.sm,
    gap: 2,
    borderLeftWidth: 2,
    borderLeftColor: colors.danger,
    paddingLeft: space.md,
  },
  modScore: { ...typography.h3, color: colors.text },
  modDetail: { ...typography.small, color: colors.textMuted },
  modMessage: { ...typography.small, color: colors.textFaint },
  safetyFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.sm },
  strikeText: { ...typography.tiny, color: colors.textFaint, textTransform: 'none', letterSpacing: 0 },
  policy: { gap: 4, paddingHorizontal: space.xs },
  policyLine: { ...typography.small, color: colors.textFaint },
});
