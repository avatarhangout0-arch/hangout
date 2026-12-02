# Verified, not verified, and limits

This file is the honest ledger. If something was not checked, it says so.

## 1. What was actually verified

| Check | Command / method | Result |
| --- | --- | --- |
| Type safety | `npx tsc --noEmit` (strict, tests included) | clean after each of the 5 phases |
| Domain + store behaviour | `npx vitest run` | 122/122 passing, ~2s |
| Web bundle compiles | `GET /index.bundle?platform=web&dev=true` against Metro | HTTP 200, ~2.4 MB dev bundle, after each phase |
| Dev server serves | `GET http://127.0.0.1:3000` | HTTP 200; preview iframe opened in the Browser panel |
| Git state | `git log`, `git status` | 5 feature commits on `main`, clean tree, pushed |

## 2. What was NOT verified

- **No UI click-through.** I never tapped through onboarding, raised a hand, played a game or sent a
  gift in a live page. Buttons compile and their handlers are type-correct; that is not proof they
  behave as intended at runtime.
- **No visual review.** No screenshots or layout inspection at phone/tablet widths. Overflow,
  contrast and spacing are unconfirmed.
- **No iOS or Android run.** No simulator, emulator, Expo Go session or EAS build. `app.json`
  permissions and icons are configured but unproven on a device.
- **No native build or store submission.** Nothing has been built for the App Store or Play Store.
- **No real audio.** No microphone was captured, no WebRTC connection was made, no latency or echo
  behaviour was measured.
- **No accessibility audit** (VoiceOver/TalkBack, dynamic type, reduce motion, contrast ratios).
- **No performance measurement.** No cold start, frame rate, memory or bundle-size optimisation
  beyond noting the 2.4 MB dev bundle.
- **No E2E, no CI.** No pipeline runs the checks on push; they were run manually.
- **No multi-device or multi-user testing.** Every flow is single-device with simulated peers.

## 3. Known functional limits in this build

### Audio and identity

- The 5-second voice check is fed by `simulateVoiceSamples`, a deterministic generator. The analysis
  is real; the capture is not.
- Rooms run `MockVoiceEngine`: it records what a real SDK would receive and emits events, but no audio
  is transmitted.
- The "host admits you" step fires 2.6 seconds after you reach the front of the queue. There is no
  host client.
- Hosts, guests and trust peers are seeded constants. There is no user directory or real presence.
- Voice "minutes" in the room accrue at 30 seconds of stage time = 1 minute. That compression is a
  demo choice, not a product rule.

### Data and security

- All state lives in memory in `src/state/store.tsx`. Restarting the app resets coins, trust,
  cosmetics and safety settings. No `AsyncStorage`, MMKV, or server.
- No authentication, sessions, tokens or per-user data isolation. Anyone with the bundle is "the
  user".
- No rate limiting, device fingerprinting or gift-fraud checks.
- Moderation is a local regex scorer, not a model. It will miss paraphrased abuse and can flag
  innocuous text containing phone-number-like strings.
- Faces are never actually processed: the blur policy is a rule object, there is no camera pipeline.

### Commerce

- Coin packs credit instantly on tap. There is no IAP, no receipt validation, no server ledger.
- Host payouts are computed (55% split with rounding) and stored as a number. There is no payout
  rail, tax handling or KYC.
- Prices are display strings; no currency conversion or storefront price tiers.

### Product surface

- English UI with two seeded Hindi strings; no localisation framework, no RTL support.
- Avatars are emoji sigils on gradients, not illustration assets.
- No push notifications, deep links, referral links, sharing or offline handling.
- No 1-on-1 call recording/transcript UI; no "report user" button in the room (moderation exists,
  reporting does not).
- Rooms are static seeded data; no scheduling, capacity enforcement or discovery ranking.

## 4. What blocks a production launch

| Blocker | Why it blocks | Needs |
| --- | --- | --- |
| Real audio transport | The app cannot carry a voice call | LiveKit/Agora account, token endpoint, `LiveKitVoiceEngine` |
| Backend + realtime state | Rooms, queues and presence are single-device | Server with rooms/membership/presence (Supabase, Convex, PartyKit) |
| Auth | No user identity means no trust, coins or moderation history | Sign-in + per-user token issuance |
| Persistence | Everything resets on restart | Device storage now, server sync later |
| Payments | Coins are free | RevenueCat/StoreKit + server receipt validation |
| Host payouts | 55% split is arithmetic only | Payout provider (Stripe Connect / Tango) + KYC |
| Real moderation | Regex will not hold up at scale | Streaming ASR + hosted classifier + review queue + appeals |
| Store compliance | 18+ audio social apps need age gating and reporting | Age gate, report/block, privacy policy, data deletion |
