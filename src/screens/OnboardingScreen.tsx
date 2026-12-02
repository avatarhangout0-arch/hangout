import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GUIDELINES, MIN_AGE, parseBirthYear } from '../domain/age';
import { AVATARS, DISPLAY_NAME_MAX, getAvatar, THEMES, validateDisplayName } from '../domain/avatar';
import type { VoiceProfile } from '../domain/types';
import {
  analyseVoiceSamples,
  FRAME_MS,
  FRAMES_PER_CHECK,
  simulateVoiceSamples,
  voiceProfileFromPitch,
  type VoiceCheckResult,
  type VoiceFrame,
} from '../domain/voiceCheck';
import { useApp } from '../state/store';
import { colors, radius, space, typography } from '../theme/tokens';
import {
  Badge,
  BodyText,
  Card,
  GhostButton,
  GradientOrb,
  PrimaryButton,
  Screen,
  SectionLabel,
} from '../ui/primitives';

type Step = 'welcome' | 'age' | 'avatar' | 'voice';

const VOICE_PROMPT = "Hey, I'm here for the hangout.";

const REGISTER_LABEL: Record<VoiceProfile, string> = {
  lower: 'Deeper register',
  mid: 'Mid register',
  higher: 'Higher register',
};

export function OnboardingScreen() {
  const { state, setName, setAvatar, setTheme, completeVoiceCheck, confirmAge } = useApp();
  const [step, setStep] = useState<Step>('welcome');
  const { draft } = state;
  const nameCheck = validateDisplayName(draft.displayName);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.page}>
          <View style={styles.brandRow}>
            <View style={styles.brandDot} />
            <Text style={styles.brand}>HANGOUT</Text>
            {step !== 'welcome' ? <Badge label="no selfies" tone="live" /> : null}
          </View>

          {step === 'welcome' ? <WelcomeStep onStart={() => setStep('age')} /> : null}

          {step === 'age' ? (
            <AgeStep
              onBack={() => setStep('welcome')}
              onConfirm={() => {
                confirmAge();
                setStep('avatar');
              }}
            />
          ) : null}

          {step === 'avatar' ? (
            <View style={styles.stack}>
              <View>
                <SectionLabel>Step 1 of 2</SectionLabel>
                <Text style={styles.title}>Pick how you show up</Text>
                <BodyText style={styles.lede}>
                  No photos, no legal names. An avatar, a nickname, and a voice — that is the whole
                  profile.
                </BodyText>
              </View>

              <Card style={styles.previewCard}>
                <GradientOrb avatarId={draft.avatarId} themeId={draft.themeId} size={76} />
                <View style={styles.previewCopy}>
                  <Text style={styles.previewName}>
                    {draft.displayName.trim() || getAvatar(draft.avatarId).name}
                  </Text>
                  <BodyText style={styles.previewBlurb}>{getAvatar(draft.avatarId).blurb}</BodyText>
                  <View style={styles.tagRow}>
                    {getAvatar(draft.avatarId).vibe.map((tag) => (
                      <Badge key={tag} label={tag} />
                    ))}
                  </View>
                </View>
              </Card>

              <View style={styles.stackSm}>
                <SectionLabel>Your name</SectionLabel>
                <TextInput
                  value={draft.displayName}
                  onChangeText={setName}
                  placeholder="e.g. NightOwl_22"
                  placeholderTextColor={colors.textFaint}
                  maxLength={DISPLAY_NAME_MAX}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  accessibilityLabel="Display name"
                />
                <Text style={draft.displayName.length > 0 && !nameCheck.ok ? styles.error : styles.hint}>
                  {draft.displayName.length > 0 && !nameCheck.ok
                    ? nameCheck.error
                    : 'Handles and links stay locked until you both agree to unlock.'}
                </Text>
              </View>

              <View style={styles.stackSm}>
                <SectionLabel>Your avatar</SectionLabel>
                <View style={styles.avatarGrid}>
                  {AVATARS.map((avatar) => {
                    const selected = avatar.id === draft.avatarId;
                    return (
                      <Pressable
                        key={avatar.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Avatar ${avatar.name}`}
                        onPress={() => setAvatar(avatar.id)}
                        style={[styles.avatarCell, selected && styles.avatarCellActive]}
                      >
                        <GradientOrb avatarId={avatar.id} themeId={draft.themeId} size={48} ring={selected} />
                        <Text style={[styles.avatarName, selected && styles.avatarNameActive]}>
                          {avatar.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.stackSm}>
                <SectionLabel>Aura</SectionLabel>
                <View style={styles.swatchRow}>
                  {THEMES.map((theme) => {
                    const selected = theme.id === draft.themeId;
                    return (
                      <Pressable
                        key={theme.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`Aura ${theme.name}`}
                        onPress={() => setTheme(theme.id)}
                        style={[
                          styles.swatch,
                          { backgroundColor: theme.colors[0] },
                          selected && { borderColor: theme.ring, borderWidth: 2 },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>

              <PrimaryButton
                label="Continue to voice check"
                disabled={!nameCheck.ok}
                onPress={() => setStep('voice')}
              />
              <GhostButton label="Back" onPress={() => setStep('welcome')} />
            </View>
          ) : null}

          {step === 'voice' ? (
            <VoiceStep
              onBack={() => setStep('avatar')}
              onVerified={(voiceProfile) => completeVoiceCheck(voiceProfile)}
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

function WelcomeStep({ onStart }: { onStart: () => void }) {
  return (
    <View style={styles.welcome}>
      <View style={styles.orbStack}>
        <View style={[styles.orbit, { transform: [{ scale: 1.5 }], opacity: 0.25 }]} />
        <View style={[styles.orbit, { transform: [{ scale: 1.18 }], opacity: 0.45 }]} />
        <GradientOrb avatarId="nova" themeId="violet" size={112} />
      </View>

      <Text style={styles.heroTitle}>Hang out without the camera.</Text>
      <BodyText style={styles.heroLede}>
        Live audio rooms, casual games, and 1-on-1 voice calls. No selfies at signup, no follower
        counts, no appearance score.
      </BodyText>

      <View style={styles.heroStats}>
        <Stat value="0" label="photos required" />
        <Stat value="5s" label="voice check" />
        <Stat value="24/7" label="rooms open" />
      </View>

      <PrimaryButton label="Build my avatar" onPress={onStart} />
      <BodyText style={styles.fineprint}>
        Free to talk. Free to listen. Tips are optional and always will be.
      </BodyText>
    </View>
  );
}

function AgeStep({ onBack, onConfirm }: { onBack: () => void; onConfirm: () => void }) {
  const [year, setYear] = useState('');
  const [accepted, setAccepted] = useState(false);
  const now = useRef(Date.now()).current;
  const check = year.length > 0 ? parseBirthYear(year, now) : null;
  const canContinue = Boolean(check?.ok) && accepted;

  return (
    <View style={styles.stack}>
      <View>
        <SectionLabel>Before anything else</SectionLabel>
        <Text style={styles.title}>{MIN_AGE}+ only</Text>
        <BodyText style={styles.lede}>
          Hangout is an adult voice space. We only need a birth year — no ID, no photo, no date of
          birth kept on file.
        </BodyText>
      </View>

      <Card style={styles.ageCard}>
        <SectionLabel>Birth year</SectionLabel>
        <TextInput
          value={year}
          onChangeText={setYear}
          placeholder="1998"
          placeholderTextColor={colors.textFaint}
          keyboardType="number-pad"
          maxLength={4}
          style={styles.input}
          accessibilityLabel="Birth year"
        />
        <Text style={year.length > 0 && !check?.ok ? styles.error : styles.hint}>
          {year.length > 0 ? (check?.ok ? check.message : check?.message) : 'Four digits, that is all.'}
        </Text>
      </Card>

      <Card style={styles.ageCard}>
        <SectionLabel>The rules, in short</SectionLabel>
        {GUIDELINES.map((line) => (
          <Text key={line} style={styles.guideline}>
            · {line}
          </Text>
        ))}

        <Pressable
          onPress={() => setAccepted((value) => !value)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          accessibilityLabel="I am 18 or older and agree to the community rules"
          style={styles.acceptRow}
        >
          <View style={[styles.checkbox, accepted && styles.checkboxOn]}>
            {accepted ? <Text style={styles.checkboxMark}>✓</Text> : null}
          </View>
          <Text style={styles.acceptLabel}>
            I am {MIN_AGE} or older and I agree to these rules.
          </Text>
        </Pressable>
      </Card>

      <PrimaryButton label="Continue" onPress={onConfirm} disabled={!canContinue} />
      <GhostButton label="Back" onPress={onBack} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function VoiceStep({
  onBack,
  onVerified,
}: {
  onBack: () => void;
  onVerified: (voiceProfile: VoiceProfile) => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'result'>('idle');
  const [frames, setFrames] = useState<VoiceFrame[]>([]);
  const [result, setResult] = useState<VoiceCheckResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pulse = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => stopTimer, [stopTimer]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, pulse]);

  const start = () => {
    stopTimer();
    setResult(null);
    setFrames([]);
    setPhase('recording');

    // Real build: metered frames from the recorder. Here we synthesise a
    // capture so the full analysis path can run without an audio device.
    const capture = simulateVoiceSamples('mid', { seed: 1337 + attempt });
    const scratch: VoiceFrame[] = [];
    let index = 0;
    setAttempt((value) => value + 1);

    timerRef.current = setInterval(() => {
      if (index >= capture.length) {
        stopTimer();
        const analysis = analyseVoiceSamples(scratch);
        setResult(analysis);
        setPhase('result');
        return;
      }
      scratch.push(capture[index]);
      setFrames([...scratch]);
      index += 1;
    }, FRAME_MS);
  };

  const progress = Math.min(1, frames.length / FRAMES_PER_CHECK);
  const bars = frames.slice(-26);
  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });

  return (
    <View style={styles.stack}>
      <View>
        <SectionLabel>Step 2 of 2</SectionLabel>
        <Text style={styles.title}>Five seconds of voice</Text>
        <BodyText style={styles.lede}>
          We only check that a real human is speaking and roughly where your voice sits. No voice
          print is stored, no recording leaves this screen.
        </BodyText>
      </View>

      <Card style={styles.voiceCard}>
        <Text style={styles.voicePrompt}>“{VOICE_PROMPT}”</Text>

        <View style={styles.waveform}>
          {Array.from({ length: 26 }).map((_, index) => {
            const frame = bars[index];
            const height = frame ? 6 + Math.min(58, frame.amplitude * 64) : 6;
            return (
              <View
                key={index}
                style={[
                  styles.waveBar,
                  {
                    height,
                    backgroundColor: frame ? colors.primary : colors.borderSoft,
                    opacity: frame ? 0.55 + Math.min(0.45, frame.amplitude) : 1,
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>

        {phase !== 'result' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? 'Recording' : 'Start voice check'}
            onPress={phase === 'recording' ? undefined : start}
            style={styles.micWrap}
          >
            <Animated.View style={[styles.micRing, { transform: [{ scale: pulseScale }] }]}>
              <View style={[styles.mic, phase === 'recording' && styles.micRecording]}>
                <Text style={styles.micIcon}>{phase === 'recording' ? '●' : '🎙'}</Text>
              </View>
            </Animated.View>
            <Text style={styles.micLabel}>
              {phase === 'recording' ? 'Listening…' : 'Tap to speak'}
            </Text>
          </Pressable>
        ) : null}

        {result ? <VoiceResult result={result} onRetry={start} onContinue={onVerified} /> : null}
      </Card>

      <GhostButton label="Back" onPress={onBack} />
      <BodyText style={styles.fineprint}>
        Demo capture: the analysis pipeline is real, the microphone stream is simulated in this
        build.
      </BodyText>
    </View>
  );
}

function VoiceResult({
  result,
  onRetry,
  onContinue,
}: {
  result: VoiceCheckResult;
  onRetry: () => void;
  onContinue: (voiceProfile: VoiceProfile) => void;
}) {
  const register = REGISTER_LABEL[voiceProfileFromPitch(result.medianPitchHz)];

  return (
    <View style={styles.resultWrap}>
      <View style={[styles.resultCard, result.passed ? styles.resultPass : styles.resultFail]}>
        <Badge label={result.passed ? 'verified human' : 'try again'} tone={result.passed ? 'live' : 'muted'} />
        <Text style={styles.resultTitle}>
          {result.passed ? 'You sound like a person' : 'We could not verify that'}
        </Text>
        {result.reasons.map((reason) => (
          <Text key={reason} style={styles.resultReason}>
            · {reason}
          </Text>
        ))}
        <View style={styles.resultMeta}>
          <Meta label="register" value={result.passed ? register : '—'} />
          <Meta label="human score" value={`${Math.round(result.humanConfidence * 100)}%`} />
          <Meta label="spoken" value={`${Math.round(result.voicedRatio * 100)}%`} />
        </View>
      </View>

      {result.passed ? (
        <PrimaryButton label="Enter the lounge" onPress={() => onContinue(result.voiceProfile)} />
      ) : (
        <PrimaryButton label="Try again" onPress={onRetry} />
      )}
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaValue}>{value}</Text>
      <Text style={styles.metaLabel}>{label}</Text>
    </View>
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
    gap: space.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  brand: {
    ...typography.tiny,
    color: colors.textMuted,
    letterSpacing: 3,
  },
  welcome: {
    gap: space.lg,
    paddingTop: space.lg,
  },
  orbStack: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 200,
  },
  orbit: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  heroTitle: {
    ...typography.display,
    color: colors.text,
    textAlign: 'center',
  },
  heroLede: {
    textAlign: 'center',
    paddingHorizontal: space.sm,
  },
  heroStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
  },
  stat: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    ...typography.h2,
    color: colors.text,
  },
  statLabel: {
    ...typography.tiny,
    color: colors.textFaint,
    marginTop: 2,
    textTransform: 'none',
    letterSpacing: 0.2,
  },
  fineprint: {
    ...typography.small,
    color: colors.textFaint,
    textAlign: 'center',
  },
  stack: {
    gap: space.lg,
  },
  stackSm: {
    gap: space.sm,
  },
  title: {
    ...typography.h1,
    color: colors.text,
    marginTop: space.xs,
  },
  lede: {
    marginTop: space.xs,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: colors.bgElevated,
  },
  previewCopy: {
    flex: 1,
    gap: 4,
  },
  previewName: {
    ...typography.h2,
    color: colors.text,
  },
  previewBlurb: {
    ...typography.small,
    color: colors.textMuted,
  },
  tagRow: {
    flexDirection: 'row',
    gap: space.xs,
    marginTop: space.xs,
    flexWrap: 'wrap',
  },
  input: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    color: colors.text,
    fontSize: 16,
  },
  hint: {
    ...typography.small,
    color: colors.textFaint,
  },
  error: {
    ...typography.small,
    color: colors.danger,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  avatarCell: {
    width: '23%',
    minWidth: 70,
    alignItems: 'center',
    gap: 6,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  avatarCellActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  avatarName: {
    ...typography.tiny,
    color: colors.textFaint,
    textTransform: 'none',
    letterSpacing: 0,
  },
  avatarNameActive: {
    color: colors.text,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: space.md,
  },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  ageCard: { gap: space.sm, backgroundColor: colors.bgElevated },
  guideline: { ...typography.small, color: colors.textMuted },
  acceptRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxMark: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  acceptLabel: { ...typography.small, color: colors.text, flex: 1 },
  voiceCard: {
    gap: space.lg,
    alignItems: 'stretch',
    paddingVertical: space.xl,
  },
  voicePrompt: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 70,
  },
  waveBar: {
    width: 4,
    borderRadius: 2,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderSoft,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    backgroundColor: colors.mint,
  },
  micWrap: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
  },
  micRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(124, 92, 255, 0.12)',
  },
  mic: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micRecording: {
    backgroundColor: colors.accent,
  },
  micIcon: {
    fontSize: 24,
    color: '#FFFFFF',
  },
  micLabel: {
    ...typography.small,
    color: colors.textMuted,
  },
  resultWrap: {
    gap: space.lg,
  },
  resultCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space.lg,
    gap: 6,
  },
  resultPass: {
    borderColor: 'rgba(67, 224, 181, 0.45)',
    backgroundColor: 'rgba(67, 224, 181, 0.08)',
  },
  resultFail: {
    borderColor: 'rgba(255, 107, 107, 0.4)',
    backgroundColor: 'rgba(255, 107, 107, 0.07)',
  },
  resultTitle: {
    ...typography.h3,
    color: colors.text,
    marginTop: 2,
  },
  resultReason: {
    ...typography.small,
    color: colors.textMuted,
  },
  resultMeta: {
    flexDirection: 'row',
    gap: space.xl,
    marginTop: space.sm,
  },
  meta: {
    gap: 1,
  },
  metaValue: {
    ...typography.h3,
    color: colors.text,
  },
  metaLabel: {
    ...typography.tiny,
    color: colors.textFaint,
    textTransform: 'none',
    letterSpacing: 0,
  },
  keyboard: {
    flex: 1,
  },
  platformPad: {
    paddingTop: Platform.OS === 'ios' ? 0 : space.md,
  },
});
