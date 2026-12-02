# Phase log

Five phases, each built, tested, committed and pushed to `main` before the next one started.
Branch: `freebuff/3212286ae4764d82ef89f789` → `main` on `avatarhangout0-arch/hangout`.

| # | Commit | Theme | Tests added | Cumulative tests |
| --- | --- | --- | --- | --- |
| 1 | `a7d6447` | Foundation, avatar-only onboarding, voice check, lobby | 35 | 35 |
| 2 | `d5e54c0` | Live room stage, hand-raise queue, voice adapter | 22 | 57 |
| 3 | `b45420e` | In-call micro-games | 19 | 76 |
| 4 | `d2780f9` | Progressive trust unlock and safety | 26 | 102 |
| 5 | `7a8aff6` | Economy, gifts, cosmetics, priority match | 20 | 122 |

Each phase closed with the same gate, run before the commit:

```bash
npx tsc --noEmit                     # exit 0
npx vitest run                       # all specs green
curl .../index.bundle?platform=web   # HTTP 200, Metro build succeeded
```

---

## Phase 1 — Foundation and avatar-only onboarding

**Commit** `a7d6447` · 29 files, ~10.5k insertions (incl. lockfile and app icons).

What shipped:

- Expo SDK 58 + React Native 0.88 + TypeScript 6 shell (`index.ts`, `src/App.tsx`, `app.json`).
- Design tokens (`src/theme/tokens.ts`) and primitives (`Screen`, `GradientOrb`, `PrimaryButton`,
  `GhostButton`, `Card`, `Pill`, `Badge`).
- Avatar catalogue, aura themes and the display-name policy that blocks handles, links and phone
  numbers (`src/domain/avatar.ts`).
- Five-second voice verification analysis + deterministic capture simulator
  (`src/domain/voiceCheck.ts`).
- Room catalogue with diaspora/campus wedges and lobby filters (`src/domain/rooms.ts`).
- Reducer store and onboarding flow: welcome → avatar/aura/name → voice check → lobby.
- Static room detail screen.

Tests added (35): `tests/avatar.test.ts` (11), `tests/voiceCheck.test.ts` (11),
`tests/rooms.test.ts` (8), `tests/store.test.ts` (5, onboarding flow only).

Bug caught by tests: `BodyText` missing the `numberOfLines` prop surfaced as a `tsc` error, not a
runtime one.

---

## Phase 2 — Live rooms

**Commit** `d5e54c0` · 5 files.

What shipped:

- Stage model (`src/domain/stage.ts`): fixed seat row with seat 0 as the host, first-come hand-raise
  queue, admit-next-seat, leave, mic toggle, host-seat protection, remove-from-room.
- Voice transport boundary (`src/voice/VoiceEngine.ts`): `VoiceEngine` interface, `MockVoiceEngine`
  that records the calls a real SDK would receive, `canPublish` role map.
- Room screen rebuilt around the stage: seats, queue position, admit-by-host simulation, mic
  controls, audience roster, reaction bar, connection badge.

Tests added (22): `tests/stage.test.ts` (14), `tests/voiceEngine.test.ts` (8).

Bug caught by tests: `createDemoStage` seated two guests in a 2-seat room, overflowing the row.
Fixed by clamping speakers to `room.stageSeats`.

---

## Phase 3 — Micro-games

**Commit** `b45420e` · 7 files.

What shipped:

- Seeded RNG + shuffle (`src/domain/rng.ts`).
- Trivia engine with 8 questions, 5-card seeded deck, base 100 / streak +25 scoring, end state
  (`src/domain/games/trivia.ts`).
- Two Truths and a Lie with statement validation (exactly three, exactly one lie, unique, length
  capped), guess, reveal, 60-point scoring (`src/domain/games/twoTruths.ts`).
- Voice charades with timed ticks, solved/skipped tracking, early end
  (`src/domain/games/charades.ts`).
- Bottom-sheet game overlay wired into the room (`src/ui/GameOverlay.tsx`).

Tests added (19): `tests/games.test.ts`.

---

## Phase 4 — Progressive trust and safety

**Commit** `d2780f9` · 13 files.

What shipped:

- Trust ledger (`src/domain/trust.ts`): voice-minute accrual, 15-minute threshold, request / accept,
  mutual unlock, media visibility, seeded peer directory.
- Safety module (`src/domain/safety.ts`): toxicity scoring across harassment/threat/doxxing/spam,
  strike escalation (warn → mute → remove), privacy-first settings, face-blur policy.
- Profile screen (`src/screens/YouScreen.tsx`): per-peer progress bars, unlock actions, safety
  toggles, live classifier demo.
- Store gains `trust`, `safety`, `notice` and the `you` route; rooms accrue minutes only from time
  on a mic with another speaker.

Tests added (26): `tests/trust.test.ts` (10), `tests/safety.test.ts` (12),
`tests/store.test.ts` (+4 trust/safety reducer cases).

Bug caught by tests: `assessMessage` and `applyModeration` disagreed about when a mic gets muted
(content severity vs strike count). Fixed by making scoring answer only "how bad is this line" and
leaving escalation to `applyModeration`.

---

## Phase 5 — Economy and priority matching

**Commit** `7a8aff6` · 13 files.

What shipped:

- Economy (`src/domain/economy.ts`): 4 coin packs with bonuses, 5 gifts, 55/45 host split with cent
  rounding, 4 cosmetics, 30-minute priority pass with extension, affordability helpers.
- Wallet + cosmetics store in the profile screen; gift bar in the room.
- Priority match screen (`src/screens/MatchScreen.tsx`): pass gate, search state, matched partner,
  call timer, mute, in-call games, end-call trust accrual.
- Lobby entry point for "Skip the line".

Tests added (20): `tests/economy.test.ts` (18), `tests/store.test.ts` (+2 economy cases).

Bug caught by tests: priority-pass stacking maths (extension runs from the existing expiry, not from
"now"); the test assertion, not the code, was corrected after checking the intended rule.

---

## Verification summary

| Check | Result | Notes |
| --- | --- | --- |
| `tsc --noEmit` | clean after every phase | strict mode, tests included |
| `vitest run` | 122/122 passing | see [TESTING.md](./TESTING.md) |
| Metro web bundle | HTTP 200 after every phase | 2.4 MB dev bundle; not a production build |
| Dev server | HTTP 200 on port 3000 | Expo web preview shown in the Browser panel |
| iOS / Android runtime | **not run** | no device, simulator or Expo Go session |
| UI click-through | **not run** | see [LIMITATIONS.md](./LIMITATIONS.md) |
