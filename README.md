# Hangout

Avatar-only voice hangouts: live audio rooms, casual micro-games and 1-on-1 voice calls. No
selfies, no real names, no follower counts.

Built with Expo (React Native + TypeScript, SDK 58). Every product rule lives in plain TypeScript
under `src/domain/` so it can be unit-tested on Node without a device; screens only render state and
dispatch actions.

## Run

```bash
npm install
npm start          # Expo dev server (scan with Expo Go)
npm run web        # browser preview
npm run server     # HTTP + WebSocket backend on :8787
npm run typecheck  # tsc --noEmit
npm test           # vitest: domain, state, server, client (241 tests)
npm run ci         # typecheck + tests, same as CI
```

## What is shipped

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, design system, avatar-only onboarding, 5s voice check, lobby | shipped |
| 2 | Live rooms: mic seats, hand-raise queue, reactions, voice engine adapter | shipped |
| 3 | In-call micro-games: trivia, two truths, 60s voice charades | shipped |
| 4 | Progressive trust unlock + safety (toxicity scoring, face blur) | shipped |
| 5 | Monetisation: coins, gifts with host payouts, cosmetics, priority 1-on-1 match | shipped |
| 6 | Persistence, 18+ gate, reports/blocks, anti-farming caps, ranked discovery, invites | shipped |
| 7 | Backend (HTTP + WS), anonymous sessions, LiveKit tokens, API client, CI | shipped |

## Product rules that are enforced in code

- **No selfies, no real names.** Onboarding only has avatar + aura + display name. Names reject
  `@handles`, links and phone numbers so nobody can shortcut the trust unlock at minute zero.
- **5-second voice verification.** `src/domain/voiceCheck.ts` scores voiced coverage, human pitch
  band, and pitch variance (a flat synthetic tone fails), then estimates a voice register used for
  matching. No face, no ID, no stored voice print.
- **Host-run rooms.** Seat 0 is always the host; listeners raise a hand and are admitted first-come
  first-served into the next open mic seat.
- **Progressive trust.** Photos and handles stay blurred until 15 shared voice minutes *and* a
  mutual agreement. Minutes accrue only from time on a mic together — listening does not count.
- **Safety.** Face blur is on by default in every live room, transcripts are scored for harassment,
  threats, doxxing and spam, and two flags mute, three remove.
- **Free to talk.** Coins buy gifts, cosmetics and a peak-hour priority match pass only. Gifts pay
  the host 55%, which is what funds the creator loop.

## Architecture

```
src/
  domain/        pure rules + seed data, no React
    avatar.ts       catalogue, display-name policy, profile creation
    voiceCheck.ts   voice verification analysis + deterministic simulator
    rooms.ts        room catalogue, lobby filters
    stage.ts        mic seats, hand-raise queue, admit/mute/leave
    games/          trivia, two truths, charades engines
    trust.ts        voice-minute ledger, mutual unlock
    safety.ts       toxicity scoring, strike escalation, blur policy
    economy.ts      coin packs, gifts, payouts, cosmetics, priority pass
    rng.ts          seeded RNG for reproducible decks
  voice/         VoiceEngine interface + in-memory mock backend
  state/         single reducer store (onboarding, trust, safety, economy, routing)
  net/           typed API client for the backend
  screens/       Onboarding, Lobby, Room, You (profile/trust/safety), Match
  ui/            design primitives + game overlay
server/          HTTP + WebSocket backend, sessions, LiveKit tokens, ledger
tests/           241 vitest specs over domain, store, server and client
```

`VoiceEngine` is the seam for real audio. The app runs `MockVoiceEngine`, which records every call a
LiveKit/Agora SDK would receive. Swapping in a real backend means implementing `connect`,
`disconnect`, `setRole`, `setMicrophoneEnabled` and `on` — no screen changes.

## Documentation

All project docs live in [`docs/`](./docs/README.md) and are updated in the same commit as the code
they describe.

| Document | Contents |
| --- | --- |
| [docs/PHASES.md](./docs/PHASES.md) | Every phase: scope, files, tests, commit hash, verification gate |
| [docs/TESTING.md](./docs/TESTING.md) | Test inventory (20 files, 241 specs), what each proves, and untested areas |
| [docs/LIMITATIONS.md](./docs/LIMITATIONS.md) | Verified vs **not verified**, functional limits, launch blockers |
| [docs/ROADMAP.md](./docs/ROADMAP.md) | Prioritised improvements (P0 ship blockers → P3 craft) |
| [docs/SETUP-REQUIRED.md](./docs/SETUP-REQUIRED.md) | The seven external dependencies you must supply: audio, purchases, payouts, push, moderation, database, device QA |

## Known limits (summary)

- Audio still runs the mock engine in the app: the LiveKit token endpoint and adapter exist and are
  tested, but the LiveKit SDK is not installed and no LiveKit project is configured.
- Payments are verified by a sandbox verifier; no store billing, receipt signature check or payout
  provider is connected. Coin packs credit instantly.
- The backend keeps users, rooms, reports and the payout ledger in memory. Restarting the server
  resets them; the app's own state persists through AsyncStorage.
- Hosts are seeded, not real people; the client auto-admits you after the queue head so the flow is
  demoable on one device.
- Nothing has been clicked through, screenshot-reviewed or run on a device, and CI has not executed on
  GitHub yet. See [docs/LIMITATIONS.md](./docs/LIMITATIONS.md) for the full ledger.
