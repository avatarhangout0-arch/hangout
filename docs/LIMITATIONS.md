# Verified, not verified, and limits

This file is the honest ledger. If something was not checked, it says so.

## 1. What was actually verified

| Check | Command / method | Result |
| --- | --- | --- |
| Type safety | `npx tsc --noEmit` (strict, tests included) | clean after every phase |
| Domain + store + server behaviour | `npx vitest run` | **249/249 passing** |
| LiveKit wiring | `tsc`, `voiceRuntime` tests, `expo export` | connector compiles, web bundle stays native-free, selection logic tested; never connected to a real server |
| Server boots | `npm run server`, `GET /rooms` on port 8787 | HTTP 200 with ranked room JSON |
| Server auth | `POST /auth/session` then `GET /me` | 201 then 200 with wallet; unauthenticated → 401 |
| Realtime rooms | real WebSocket clients in `tests/server.test.ts` | join, hand raise, moderator admit, disconnect cleanup broadcast to a second client |
| LiveKit token minting | `tests/serverAuth.test.ts` | correct `sub`, room, publish rights, expiry; wrong secret rejected |
| Web bundle (dev) | `GET /index.bundle?platform=web` | HTTP 200, ~2.5 MB dev bundle |
| Web bundle (production) | `npx expo export --platform web` | success, 694 KB JS + `index.html` |
| CI definition | `.github/workflows/ci.yml` | typecheck → tests → `expo export`; not yet run on GitHub (no push trigger executed here) |
| Persistence | `tests/persistence.test.ts` | round-trip, corrupt data, version mismatch, failing storage |

## 2. What was NOT verified

- **No UI click-through.** Nobody tapped through onboarding, raised a hand, played a game, sent a gift
  or filed a report in a live page. Handlers compile and the domain behind them is tested; that is not
  proof the screens behave.
- **No visual review.** No screenshots, no phone/tablet width checks. Overflow, contrast and spacing
  are unconfirmed.
- **No iOS or Android run.** No simulator, emulator, Expo Go session or EAS build. Microphone
  permissions and icons are configured but unproven on device.
- **No connection to a real LiveKit server.** Tokens are minted and decoded correctly, and the adapter
  is tested against a fake room object — but the LiveKit SDK is **not installed**, so the app still
  runs the mock engine.
- **No real payments or payouts.** Purchases are verified by a sandbox verifier; no Apple/Google
  receipt is ever validated and no money moves.
- **No accessibility or performance audit.** No VoiceOver/TalkBack, dynamic type, contrast, cold
  start, frame rate or memory measurement.
- **No multi-device or multi-user test.** Two WebSocket clients are simulated in tests; two real
  phones have never talked.
- **CI has not executed on GitHub.** The workflow file is written and the same commands pass locally,
  but no Actions run has happened.
- **No production deployment.** Nothing is hosted; the server has only run on loopback.

## 3. Known functional limits in this build

### Audio and identity

- The voice check is fed by `simulateVoiceSamples`; the analysis is real, the capture is not.
- Role promotion only works on real audio because the engine reconnects with a new token; that path is
  unit-tested with a fake room, never against LiveKit.
- LiveKit is installed and wired, but **off unless `EXPO_PUBLIC_LIVEKIT=1`** and the server holds
  LiveKit credentials. No one has connected to a real LiveKit project, so the first actual audio
  session is still untested; a native dev build is required (Expo Go cannot load the module).
- Rooms are seeded with fictional hosts. The host-admit step auto-fires 2.6 seconds after you reach the
  front of the queue on the client; on the server, only the host id or a moderator can admit.
- Voice minutes accrue at 30 seconds of stage time = 1 minute (client demo compression); the server
  endpoint accepts explicit minutes.

### Data and security

- The server keeps everything in memory: users, rooms, reports, receipts and the payout ledger are
  lost on restart. There is no database, no horizontal scaling and no shared cache.
- Sessions are 12-hour signed JWTs with no refresh, revocation list or device management. Anyone who
  extracts a token can use it until it expires. The server now refuses to start in production
  without `SESSION_SECRET`, but rotation is manual (restart invalidates every session).
- There is no HTTP rate limiting or request throttling; only the trust daily cap and the gift burst
  limiter exist (client-side and in the WS gift path).
- Moderation is a local regex scorer plus strike escalation. No hosted model, no human review UI
  beyond the API queue, no appeal UI (the domain supports appeals; the screen does not).
- Reports/auto-hide are advisory: nothing is actually hidden from discovery server-side yet.
- Face blur is a policy object; there is no camera pipeline to blur.
- Blocking is enforced on the client's lobby list and stored per user server-side, but the server does
  not filter room listings by block list.

### Commerce

- Coin packs credit instantly through the app; no store purchase flow, no receipt signature check.
- The dev verifier accepts any receipt starting with `sandbox-`; **it must be replaced before launch**.
- Payouts are ledger entries with the correct 55/45 arithmetic. There is no payout provider, KYC or
  tax handling, and no host can withdraw anything.

### Product surface

- English UI with two seeded Hindi strings; no localisation framework, no RTL.
- Avatars are emoji sigils on gradients, not illustration assets.
- No push notifications, deep-link routing (links parse, but nothing registers the scheme), analytics,
  offline mode or reconnect UX.
- No 1-on-1 recap view.
- `expo export` output is functional but unpolished: no image sprites, no bundle splitting.

## 4. What still blocks a production launch

| Blocker | Why it blocks | What is left |
| --- | --- | --- |
| Real audio | App still uses the mock engine | Install `@livekit/react-native`, implement a connector, create a LiveKit project, set `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` / `LIVEKIT_URL`, pass the connector into `selectVoiceEngine` |
| Durable backend | Server is single-process, in-memory | Swap `MemoryStore` for Postgres/D1; run multiple instances behind a shared store |
| Token lifecycle | 12h bearer with no revocation | Refresh tokens, revocation list, device sessions |
| Payments | Sandbox verifier only | RevenueCat/StoreKit/Play Billing, server-side receipt signature validation, webhook reconciliation |
| Payouts | Ledger only | Stripe Connect or Tango onboarding, KYC, payout schedule |
| Hosted moderation | Regex only | Streaming ASR + hosted classifier + review UI + appeal flow + report filtering in discovery |
| Store compliance | No age gate on web, no privacy policy | Age gate is in-app; add policy pages, data deletion, screenshots, store listings |
| Durable realtime | No reconnect/backfill | Socket resume tokens, state snapshots with revision numbers |
