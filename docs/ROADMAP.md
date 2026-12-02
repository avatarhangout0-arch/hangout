# Improvement roadmap

Ranked by what unblocks the next layer of the product. Effort: **S** ≤ ½ day, **M** 1–3 days,
**L** 1–2 weeks. Nothing here is started; this is the backlog after the five shipped phases.

## P0 — Ship blockers (a real user cannot use the app without these)

| # | Improvement | Why it matters | Where it lands | Effort |
| --- | --- | --- | --- | --- |
| 1 | **Real audio transport** (LiveKit preferred: RN SDK, per-participant mute, active-speaker events) | Without it there is no voice product, only voice-shaped UI | `src/voice/LiveKitVoiceEngine.ts` implementing the existing `VoiceEngine` interface; server route to mint tokens | L |
| 2 | **Backend + realtime room state** | Seats, hands and presence must be shared across devices or rooms are fiction | Server room model mirroring `src/domain/stage.ts`; subscribe/publish; keep pure rules as the authority | L |
| 3 | **Auth and per-user identity** | Trust minutes, coins and moderation history are meaningless without a stable user | Anonymous device session first, upgrade to account; user id into `Profile`, engine tokens, D1/Postgres rows | M |
| 4 | **Persistence** | Coins, unlocks and settings vanish on restart today | AsyncStorage/MMKV adapter behind a store middleware, then server sync | S–M |
| 5 | **Payments with receipt validation** | Coin packs currently credit for free | RevenueCat for IAP; server validates receipts before crediting `economy.ts` | M |
| 6 | **Host payouts** | The 55% split is arithmetic only | Stripe Connect (or Tango) onboarding, payout ledger derived from `splitGift` | L |

## P1 — Trust, safety depth, and the gaming risk around it

| # | Improvement | Why it matters | Effort |
| --- | --- | --- | --- |
| 7 | **Report / block buttons in the room**, with a review queue | Moderation without user reporting misses most harassment; app stores expect it | M |
| 8 | **Streaming ASR + hosted classifier** replacing the regex scorer | Regex misses paraphrase, sarcasm and code words; keep `assessMessage` as the interface | M |
| 9 | **Appeals and strike history** | Auto-removal without appeal churns good users | S–M |
| 10 | **Gift fraud and self-gifting checks**, rate limits on gifts/hand raises | First place a coin economy gets abused | S |
| 11 | **Age gate + community guidelines acceptance** | 18+ audio social apps need it for both stores | S |
| 12 | **Trust abuse guards**: cap minutes per peer per day, require two distinct sessions | Otherwise two colluding accounts farm unlocks | S |

## P2 — Growth, retention, and the wedge

| # | Improvement | Why it matters | Effort |
| --- | --- | --- | --- |
| 13 | **Room discovery ranking** by language, community, timezone and freshness; a "tonight" schedule | The lobby is a static list; the wedge depends on the right room being visible at the right hour | M |
| 14 | **Host program**: host onboarding, payout dashboard, weekly incentives | Gift revenue depends on hosts showing up consistently | M |
| 15 | **Campus verification** (`.edu` / `.ca`) for campus lounges | The blueprint's second wedge needs a trust signal | S–M |
| 16 | **Invites and shareable room cards** (deep link into a room) | Cheapest acquisition loop for diaspora communities | S–M |
| 17 | **Return hooks**: notifications when your communities open, "your trust minutes with X", host streaks | 30-minute sessions are the goal; a reason to come back is required | M |
| 18 | **1-on-1 recap** ("you talked 12 min, played 2 rounds") with a safe shareable card | Turns a good call into a referral without exposing identity | S |
| 19 | **Analytics + experiments** (PostHog): onboarding funnel, room join → hand raise → gift | Every pricing and discovery choice above will otherwise be guesswork | S |

## P3 — Craft, accessibility, localisation

| # | Improvement | Why it matters | Effort |
| --- | --- | --- | --- |
| 20 | **Illustrated avatars** replacing emoji sigils; layered accessories as cosmetics | Emoji avatars undermine the "expressive avatar" promise and cap cosmetic revenue | M |
| 21 | **Localisation**: Hindi, Punjabi, Tagalog, Mandarin, Spanish; RTL plumbing | The wedge is diaspora communities; English-only limits it | M |
| 22 | **Accessibility pass**: screen-reader labels, dynamic type, reduce-motion, contrast | Voice-only social apps are used by low-vision users; also store review | M |
| 23 | **Motion and haptics system** for mic changes, gift sending, hand raised | Cheap perceived quality; reinforces state changes | S |
| 24 | **Performance**: production web export, bundle budget, list virtualisation, image sprites | 2.4 MB dev bundle is not a number to ship on | S–M |
| 25 | **Reconnect and degraded-network UX** (audio dropping, room full, pass expired) | Voice apps are judged on the bad-network case | M |

## Quick wins worth doing next (all S, no new dependencies)

1. **CI**: GitHub Actions running `npm ci && npm run typecheck && npm test` on every push — the gate
   used manually for all five phases, automated.
2. **Component tests** for onboarding validation, hand raise and gift sending with
   `@testing-library/react-native`.
3. **Persistence adapter** for the store (AsyncStorage) so coins and unlocks survive restart.
4. **Report button** in the room wired to `assessMessage` + a host queue (moderation exists, the
   report path does not).
5. **Age gate screen** before onboarding — cheapest compliance win before any store submission.
6. **Replace the demo admit timer** with a "you are #1, host is deciding" state plus a manual
   "simulate host" toggle in a debug menu, so demos don't look automatic.

## Sequencing suggestion

`1 (audio) + 2 (backend) + 3 (auth)` are one chunk — build them together on a single room server.
`4 (persistence)` and `5 (payments)` follow immediately after, then `7–10 (safety depth)` before any
public launch, because the first abuse wave arrives with the first real users.
