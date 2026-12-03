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
| 6 | `bf1b384` | Persistence, age gate, reports/blocks, ranked discovery | 71 | 193 |
| 7 | `8ce450c` | Backend, realtime, LiveKit tokens, API client, CI | 44 | 237 |
| 8 | *(this commit)* | LiveKit transport installed and wired behind an env flag | 8 | 249 |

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


---

## Phase 6 — Persistence, age gate, reports, ranked discovery

**Commit** `bf1b384`.

- `src/state/persistence.ts`: injectable key/value store, versioned snapshot, defensive parsing,
  debounced saves, hydration on boot; AsyncStorage adapter kept out of the reducer import graph so
  Node tests do not need native modules.
- 18+ age gate with birth-year parsing, guidelines and a persisted acceptance flag
  (`src/domain/age.ts`, `AgeStep`).
- Reporting/blocking domain (`src/domain/moderation.ts`): reasons, urgent-first queue, review
  decisions, one appeal, block lists, auto-hide signal; in-room report sheet and copyable invite
  links.
- Anti-farming guard rails (`src/domain/guardrails.ts`): 60-min/day per peer cap, two-separate-calls
  rule before an unlock request, gift burst limiter.
- Ranked discovery (`src/domain/discovery.ts`) with explainable reasons, wired into the lobby.
- Invite links (`src/domain/invite.ts`), scheme and https, parsed strictly.

Tests added (71): persistence 10, guardrails 15, moderation 12, discovery 11, invite 10, age 8,
store +5.

---

## Phase 7 — Backend, realtime, LiveKit tokens, client, CI

- `server/app.ts`: HTTP + WebSocket server on `node:http` + `ws`. Anonymous sessions, ranked room
  listing, room snapshots, stage actions (raise/lower hand, admit, mic, leave), reactions, gifts with
  ledger, reports + moderator queue, trust accrual with the daily cap, block list, idempotent purchase
  verification, LiveKit token endpoint. `MemoryStore` is the only storage touchpoint.
- `server/auth.ts`: HS256 session tokens, bearer parsing, 12-hour TTL.
- `server/livekit.ts`: scoped room tokens with explicit publish rights and 15-minute TTL.
- `src/net/api.ts`: typed client (`HangoutApi`) and room WebSocket URL helper.
- `src/voice/LiveKitVoiceEngine.ts` + `selectVoiceEngine`: real adapter behind the existing
  `VoiceEngine` interface, tested against a fake room.
- CI: typecheck → tests → production web export, artifact upload.
- Scripts: `npm run server`, `npm run ci`; fixed the server ignoring `PORT`.

Tests added (44): server 19, serverAuth 10, net 7, livekitEngine 8.

Bug caught by tests: the WebSocket broadcast compared `readyState` to an instance constant that `ws`
does not define, so no state was ever sent; fixed by comparing to `WebSocket.OPEN`. Also fixed
`jsonwebtoken` rejecting a session sign that passed both `subject` and a payload `sub`.

## Post-phase fixes

Four defects found after phase 7 in a follow-up audit, each fixed with a regression test
(commit "Fix three post-audit defects"):

- **Private queue messages were broadcast room-wide.** `applyStage` sent every stage message to all
  listeners, so "You are #2 in line" and rejection reasons leaked to the room. Messages are now sent
  only to the acting socket; only "X is on the mic" is broadcast.
- **Production could start with the public dev session secret.** `resolveSecret` now refuses to boot
  with `NODE_ENV=production` unless `SESSION_SECRET` is set (and long enough).
- **The API client crashed on non-JSON error bodies.** A proxy returning HTML threw a raw
  `SyntaxError`; it now surfaces as `ApiError('unparsable-body')`.
- Test corrections (not product bugs): two-truths admission room/queue assumptions and the expired
  token clock.

Tests: 237 → **241**.

## Phase 8 — LiveKit transport wired

**Code complete, not verified against a real LiveKit server.**

- Installed `@livekit/react-native` 3.2.0, `livekit-client` 2.26.2,
  `@livekit/react-native-webrtc` 150.2.0, `@livekit/react-native-expo-plugin` 1.2.0 and
  `@config-plugins/react-native-webrtc`; both config plugins registered in `app.json` with
  `audioType: "communication"`.
- `src/voice/livekitRuntime.native.ts`: real connector — `registerGlobals()`, a `Room` with adaptive
  stream/dynacast, and `AudioSession.startAudioSession()` around connect/disconnect.
- `src/voice/livekitRuntime.ts`: web/Node fallback returning `null`, so the web bundle and the test
  suite never load native WebRTC (verified: production export unchanged at 699 KB).
- `src/voice/runtime.ts`: the switch. LiveKit only when `EXPO_PUBLIC_LIVEKIT=1`, a native connector
  exists and `EXPO_PUBLIC_API_URL` is set; otherwise the mock engine with a stated reason.
- Token fetch: one anonymous session per engine (failed attempts retried, not cached), then
  `POST /voice/token`; a server `mode: "mock"` becomes a visible error instead of silence.
- `LiveKitVoiceEngine`: role promotion mints a **new token and rejoins** when the SDK cannot change
  permissions (LiveKit bakes publish rights into the token); role and mic calls are serialised so the
  mic opens after the rejoin, not during it; mic failures (permission denied, no hardware) emit an
  error event instead of rejecting.
- Server reads `.env` (dependency-free loader, real environment wins); `.env.example` documents every
  key; `.env` is git-ignored.

Tests added (9): `voiceRuntime` 8 (flag/connector/URL gating, token fetch, single session, server
mock reason, retry after failure) and the reconnect-on-promotion case.

Not verified here: connecting to a real LiveKit server, audible audio, a native build, two devices.
Those need your project keys and hardware — see [SETUP-REQUIRED.md](./SETUP-REQUIRED.md#1-real-audio-livekit).

## Verification summary

| Check | Result | Notes |
| --- | --- | --- |
| `tsc --noEmit` | clean after every phase | strict mode, tests included |
| `vitest run` | 249/249 passing | see [TESTING.md](./TESTING.md) |
| Metro web bundle | HTTP 200 after every phase | 2.4 MB dev bundle; not a production build |
| Dev server | HTTP 200 on port 3000 | Expo web preview shown in the Browser panel |
| Server boots | `npm run server` then `GET /rooms` | HTTP 200 with ranked rooms |
| Production web export | `npx expo export --platform web` | success, 694 KB JS |
| CI workflow | `.github/workflows/ci.yml` | written; not yet executed on GitHub |
| iOS / Android runtime | **not run** | no device, simulator or Expo Go session |
| UI click-through | **not run** | see [LIMITATIONS.md](./LIMITATIONS.md) |
