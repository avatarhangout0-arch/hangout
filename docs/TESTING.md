# Testing

Runner: **Vitest 3** (Node, no device needed). Suite: **10 files, 122 specs**, all passing.

```bash
npm test            # vitest run
npm run typecheck   # tsc --noEmit (strict, includes tests)
```

The architecture exists to make this possible: every product rule is a pure function in
`src/domain/` with no React Native imports, so it runs on Node in about two seconds.

## Inventory

| File | Specs | What it proves |
| --- | --- | --- |
| `tests/avatar.test.ts` | 11 | Avatar/aura catalogue integrity, fallbacks for unknown ids, display-name rules (length, handles, links, phone numbers, emoji, trimming), profile creation, `isProfileComplete` requires a passed voice check |
| `tests/voiceCheck.test.ts` | 11 | Capture is exactly 5s and deterministic per seed; every register passes; silence fails with a reason; a flat synthetic tone fails on human confidence; short capture rejected; out-of-band pitch rejected; register thresholds at 155/215 Hz |
| `tests/rooms.test.ts` | 8 | Unique room ids, one room per launch wedge, community filters, case-insensitive search over title/topic/host/tags, filter+query combination, buzz ordering without mutating source, listener totals |
| `tests/stage.test.ts` | 14 | Host on seat 0, seat row sized to the room, queue positions, duplicate/non-member hand raises rejected, hand lowering, admission order, skipping people who left, full-room failure, empty-queue failure, mic toggle, leave-stage returns to audience muted, host seat protected, removal from room |
| `tests/voiceEngine.test.ts` | 8 | Status transitions, role changes carry publish permission, mic events, errors when disconnected instead of silent no-ops, speaking levels clamped 0..1, disconnect reason, listener unsubscribe, factory wiring |
| `tests/games.test.ts` | 19 | Trivia deck determinism and size, base scoring, streak bonus and reset, end-of-deck freeze, question bank validity, progress; two-truths validation (count, exactly one lie, empty/duplicate/overlong), trimming, single-score reveal, out-of-range guesses; charades ready/running/done transitions, countdown, solved vs skipped, no answers before start, deck exhaustion, early end |
| `tests/trust.test.ts` | 10 | Seeded minutes and requests, positive-only accrual, progress and remaining minutes, request blocked under threshold, request once eligible, duplicate and "they asked first" errors, mutual unlock via peer acceptance, accepting an incoming request, no accept without a request, handles hidden until mutual |
| `tests/safety.test.ts` | 12 | Ordinary text allowed, harassment flagged and warned, threats score above insults, doxxing via phone/address, spam via links, shout escalation capped at 1, mute reserved for severe lines, strike pipeline warn→mute→remove, clean messages leave strikes untouched, default settings, single-key toggle without mutation, blur always in rooms and only relaxed in an unlocked 1-on-1 |
| `tests/economy.test.ts` | 18 | Welcome balance, affordability, pack credit incl. bonus, unknown pack, deduct + lifetime spend, overdraw message, invalid amounts, 55/45 split with rounding, gift charging and host credit, insufficient funds leave state untouched, unknown gift, cosmetics single purchase and store filtering, priority pass activation/expiry/extension, pass refused without funds |
| `tests/store.test.ts` | 11 | Draft collection, profile creation + lobby landing, re-check preserves state, room open/back, profile route, trust accrue→request→peer-accept→unlock, incoming request accept, safety toggle, coin purchase + gift + cosmetic through the reducer, priority pass + match route, unknown action returns the same object |

Totals: 11 + 11 + 8 + 14 + 8 + 19 + 10 + 12 + 18 + 11 = **122**.

## What is deliberately not unit-tested

- **Screens and components.** No React Testing Library, no snapshot tests. Rendering is covered only
  by the Metro web bundle compiling and the dev server answering — that is not a rendering test.
- **Native modules.** `expo-linear-gradient`, `Switch`, `Modal`, `Animated`, `StatusBar` are trusted
  platform components; nothing asserts their behaviour.
- **Timers in the UI.** The host-admit delay, room minute accrual, match countdown and charades
  interval are exercised only through the pure functions they call (`admitNext`, `tick`), not through
  a running component.
- **Audio.** No media path exists to test; `MockVoiceEngine` is tested as a state machine.
- **Network, payments, persistence.** Not implemented.

## Gaps worth closing next

1. Component tests with `@testing-library/react-native` for onboarding validation, the hand-raise
   flow and gift sending (the three highest-traffic interactions).
2. E2E on a real device with Maestro: onboarding → room → hand raise → admit → game → gift.
3. CI on every push: `npm ci && npm run typecheck && npm test` plus a production web export to catch
   bundler-only failures.
4. Property-based tests for economy invariants (balance never negative, host payouts never exceed
   gift value, split sums to the gift price).
