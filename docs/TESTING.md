# Testing

Runner: **Vitest 3** (Node, no device needed). Suite: **21 files, 249 specs**, all passing.

```bash
npm test            # vitest run
npm run typecheck   # tsc --noEmit (strict, includes tests)
npm run ci          # typecheck + tests (what CI runs)
npm run server      # tsx server/index.ts on PORT (default 8787)
```

Every product rule is a pure function in `src/domain/` with no React Native imports, so it runs on
Node in a few seconds. The server is exercised over real HTTP and real WebSocket connections in
`tests/server.test.ts` — no mocks of the transport.

## Inventory

| File | Specs | What it proves |
| --- | --- | --- |
| `tests/avatar.test.ts` | 11 | Avatar/aura catalogue, unknown-id fallbacks, display-name policy (length, handles, links, phone numbers, emoji, trimming), profile creation, completeness requires voice check |
| `tests/voiceCheck.test.ts` | 11 | 5s capture determinism, register mapping at 155/215 Hz, silence rejected, flat synthetic tone rejected, short capture rejected, out-of-band pitch rejected |
| `tests/rooms.test.ts` | 8 | Unique rooms, one per launch wedge, community filters, case-insensitive search, filter+query, ordering, listener totals |
| `tests/stage.test.ts` | 14 | Host on seat 0, seat row sized to the room, queue positions, duplicate/non-member hands, lowering, admit order, skipping left waiters, full room, empty queue, mic toggle, leave returns to audience muted, host seat protected, removal |
| `tests/voiceEngine.test.ts` | 8 | Mock engine status/role/mic events, errors when disconnected, speaking clamp, disconnect reason, unsubscribe |
| `tests/games.test.ts` | 19 | Trivia determinism/scoring/streak/end, two-truths validation and reveal scoring, charades clock/solve/skip/exhaustion |
| `tests/trust.test.ts` | 10 | Seeded minutes/requests, positive-only accrual, threshold, blocked requests, duplicate and peer-first errors, mutual unlock, accept path, handles hidden until mutual |
| `tests/safety.test.ts` | 12 | Ordinary text allowed, harassment warned, threats rank above insults, doxxing, spam, shout cap, mute reserved for severe lines, strike pipeline warn→mute→remove, clean messages, defaults, toggle, blur policy |
| `tests/economy.test.ts` | 18 | Welcome balance, affordability, pack credit incl. bonus, deduct + lifetime spend, overdraw, invalid amounts, 55/45 split with rounding, gift host credit, insufficient funds, cosmetics purchase/store filter, pass activation/extension/refusal |
| `tests/store.test.ts` | 16 | Drafts, profile creation, re-check, room open/back, profile route, trust accrue→request→peer→unlock, incoming accept, safety toggle, coins/gift/cosmetic through the reducer, pass + match route, age confirm, hydrate, daily cap, block/report |
| `tests/age.test.ts` | 8 | Birth-year parsing, exactly 18 accepted, under-18 message with years left, junk/short/long input, range limits, trimming, age helper, guidelines copy |
| `tests/persistence.test.ts` | 10 | Serialise/parse round-trip, null profile, corrupt/missing JSON, version mismatch, malformed sections, non-boolean age flag, save/load/clear through the store, failing storage never throws |
| `tests/guardrails.test.ts` | 15 | UTC day keys, per-peer/day minutes, remaining allowance, accrual clamps, cap reached, invalid amounts, distinct-session days, unlock guard, session recording, gift burst limit and window expiry |
| `tests/moderation.test.ts` | 12 | Report creation/trim, self-report and unknown reason, urgent reasons, dedupe, urgent-first queue, reviewed hidden, appealed stays, one appeal, blocks/unblocks, blocked room filtering, auto-hide needs two reporters |
| `tests/discovery.test.ts` | 11 | Language/community/campus boosts, bounded buzz, time-of-day affinity, ranking order and reasons, Hindi room surfacing, no mutation, tonight picks one per community, campus email domains |
| `tests/invite.test.ts` | 10 | Scheme and https links, referrer validation, invalid ids throw, bad referrer dropped, parse both shapes, traversal/junk rejection, whitespace, round-trip, invite copy |
| `tests/serverAuth.test.ts` | 12 | Session sign/verify, tamper and wrong-secret rejection, expiry, weak-secret refusal, bearer parsing, LiveKit token claims (room, publish rights, expiry), wrong-secret rejection, env config |
| `tests/voiceRuntime.test.ts` | 8 |
| `tests/server.test.ts` | 20 | 401 without a token, anonymous session + wallet, forged token, ranked rooms, unknown room, seeded stage, mock voice token, WS join/broadcast, hand raise, listener denied vs moderator admit, leaving participant, report + moderator-only queue + review, self/unknown report, purchase idempotency, bad receipt, gift charge + payout ledger, unaffordable gift, trust accrual cap, block user |
| `tests/net.test.ts` | 8 | Client stores the session token and sends it, `ApiError` carries status/code/message, room query building, gift/report/purchase payloads, token swap, http→ws URL mapping, env base validation |
| `tests/livekitEngine.test.ts` | 9 | LiveKit adapter connects with a server token, publish rights per role, mic/permission forwarding, token failure surfaces an error, mic control refused before connect, disconnect event, engine selection (mock default, LiveKit when wired) |

**Total: 249.**

## What is deliberately not unit-tested

- **Screens and components.** No React Testing Library or snapshots. Rendering is covered only by
  the Metro dev bundle and the production `expo export` both compiling — not a rendering test.
- **Native modules.** `expo-linear-gradient`, `Switch`, `Modal`, `Animated`, `StatusBar`,
  `AsyncStorage`, `expo-clipboard` are trusted platform components.
- **UI timers.** Host-admit delay, room-minute accrual, match countdown and the charades interval are
  tested through the pure functions they call (`admitNext`, `tick`, `accrueWithGuardrail`), not through
  a mounted component.
- **Audio.** No media path exists to test; `MockVoiceEngine` is tested as a state machine and the
  LiveKit adapter against a fake room object.
- **Consent to actual LiveKit servers, App Store/Play billing, Stripe Connect, push and hosted
  moderation** — those need accounts and devices.

## Known gaps

1. Component tests (`@testing-library/react-native`) for onboarding validation, hand raise and gifting.
2. E2E on a device with Maestro: onboarding → room → hand raise → admit → game → gift.
3. Server tests for concurrent joins under load and for token reuse after revocation.
4. Property-based tests for economy invariants (balance never negative, payout ≤ gift value).
