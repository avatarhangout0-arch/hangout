# What you need to supply (handover)

Seven things cannot be finished inside this workspace. Each section says what already exists, the
accounts/credentials you need, the exact steps, how to prove it works, and what usually goes wrong.
Costs are approximate as of late 2025 and worth re-checking.

Order matters: **1 (audio) → 6 (database) → 2/3 (money) → 4/5 (push/moderation) → 7 (QA)**. Audio is
what makes the product real; money and safety need durable data underneath them.

---

## 1. Real audio (LiveKit)

**Status: code done — waiting on your project and two phones.** The SDK is installed, the native
connector lives in `src/voice/livekitRuntime.native.ts`, the switch is `src/voice/runtime.ts`, and both
room screens already create their engine through it. Everything stays on the mock engine until
`EXPO_PUBLIC_LIVEKIT=1`, so the demo build is unaffected.

What remains needs your account or hardware:

1. **Create the project.** cloud.livekit.io → New project (free tier ≈ 5,000 participant-minutes/month).
   Copy the `wss://…` URL, the API key and the API secret from Settings → Keys.
2. **Fill `.env`** (git-ignored): `cp .env.example .env`, then set `SESSION_SECRET` (32+ random
   characters), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `EXPO_PUBLIC_LIVEKIT=1`.
   Set `EXPO_PUBLIC_API_URL` to your computer's LAN address, e.g. `http://192.168.1.10:8787` — on a
   phone `localhost` points at the phone, not your machine. Keep `HOST=0.0.0.0` (already in
   `.env.example`) or the server only listens on loopback and the phone cannot connect; allow port
   8787 through your firewall if the phone still times out.
3. **Start the server:** `npm run server` (it now reads `.env`). Confirm the token path returns real
   credentials before touching the app:
   `curl -X POST http://127.0.0.1:8787/voice/token -H "authorization: Bearer <session-token>" -H 'content-type: application/json' -d '{"roomId":"room-late-night-immigrant","canPublish":true}'`
   must answer `{"mode":"livekit","url":"wss://…","token":"eyJ…"}`. `mode:"mock"` means a key is
   missing or the server was started before `.env` existed.
4. **Build a development client** — WebRTC is native, so Expo Go cannot load it:
   `npx expo run:ios` (Mac + Xcode) or `npx expo run:android` (Android SDK), or
   `eas build --profile development`. The first run applies both config plugins via prebuild.
5. **Open the same room on two devices.** Expected: both hear each other; a listener stays silent until
   admitted; raise hand → host admits → the listener is heard (the app mints a new token and rejoins at
   that moment, which briefly drops audio).
6. **Check the audio paths:** earpiece vs speaker, Bluetooth headset, backgrounding the app during a
   room, an incoming phone call, microphone permission denied, and airplane-mode reconnect.
7. **If it fails, check in this order:** the token endpoint (step 3) → device logs for
   `registerGlobals`/WebRTC errors → that `EXPO_PUBLIC_LIVEKIT=1` was inlined (Expo inlines
   `EXPO_PUBLIC_*` at bundle time, so rebuild after editing `.env`) → phone and server on the same
   network → the LiveKit dashboard's participant list.

Known gaps in this wiring: no background-audio mode, no audio-device picker, no reconnect backoff, and
the promotion rejoin drops audio for about a second.

## 2. Real payments (in-app purchases)

**Already built:** `POST /purchases` verifies a receipt through `verifyPurchase` (`server/app.ts:83`),
dedupes by receipt id, credits the wallet, and returns the balance. The default verifier rejects
anything that does not start with `sandbox-`; the coin catalogue lives in `src/domain/economy.ts`.

**What you need:** Apple Developer Program (99 USD/year), Google Play Console (25 USD one-off), and a
RevenueCat account (free up to ~2.5k USD monthly tracked revenue) or a direct StoreKit/Play Billing
integration. Products must be created in both stores before any code can buy them.

1. Decide product IDs and keep them server-side, e.g. `coins_100`, `coins_550`, `coins_1200`; map each
   ID to a coin amount in one table. Never let the client send the coin quantity.
2. Create the same product IDs in App Store Connect (consumables) and Play Console, with prices and
   localisations; they must be approved before sandbox purchases work.
3. Set the bundle/application IDs in `app.json` and build a development client — billing cannot be
   tested in Expo Go.
4. Install RevenueCat (`react-native-purchases`) or `expo-iap`; configure offerings/entitlements and
   the public SDK keys per platform.
5. In the app: fetch the offering, purchase, then send the **store transaction/receipt** to your
   server. Update the wallet only after the server confirms.
6. Replace the dev verifier with server-side validation: RevenueCat's receipt endpoint (secret key)
   or Apple `verifyReceipt`/App Store Server API and Google Play Developer API. Check product ID →
   coin mapping, purchase state, environment (sandbox vs production), and dedupe transaction IDs.
7. Add the RevenueCat/Store webhook so refunds and chargebacks reverse coins, and handle
   pending/deferred payments (ask-to-buy) without crediting early.
8. Implement "restore purchases" and make the coin balance survive reinstall (server-side wallet).
9. Test with an Apple sandbox tester and a Play license-testing account: buy, cancel, refund, replay
   the same receipt (must not double-credit).

**Common failures:** trusting the client's coin amount; accepting production receipts in dev or vice
versa; not deduping (replay = free coins); forgetting refunds.

---

## 3. Host payouts

**Already built:** every gift writes a ledger entry with the 55/45 split and a host payout amount
(`GiftLedgerEntry`), and `/me` exposes earnings. No money moves.

**What you need:** a Stripe account with Connect enabled, a registered business or sole-trader
identity, a bank account, and KYC documents. Check Stripe Connect country availability — hosts must be
in a supported country, and tax forms are your responsibility (1099-NEC / W-8BEN).

1. Enable Connect (Express is simplest) and complete the platform profile: business details, statement
   descriptor, support email, payout schedule.
2. For each host, create a connected account and send them through Stripe's onboarding via an Account
   Link; store the `acct_…` id and the `charges_enabled` / `payouts_enabled` flags.
3. Add a payout table: host, period, gross, platform fee, net, status (`pending` → `approved` → `paid`
   → `failed`), Stripe transfer id. Derive amounts from the ledger, never from user input.
4. Hold funds for a refund window (7–14 days), enforce a minimum (e.g. 10 USD), and batch transfers
   with an idempotency key per (host, period) so retries cannot double-pay.
5. Handle webhooks: `account.updated` (onboarding complete), `transfer.created/failed`,
   `payout.paid/failed`; show status in the host's wallet screen.
6. Add the clawback policy: a refund or chargeback after payout creates a negative balance, recovered
   from future earnings.
7. Build an admin review screen (list pending payouts, approve/hold, export CSV for accounting).
8. Legal: creator terms, tax collection/reporting, sanctions screening, and your platform's liability
   for negative connected-account balances.

**Common failures:** paying out before the refund window; no idempotency (double payouts on retry);
treating the client's displayed earnings as the source of truth; ignoring FX and Stripe fees.

---

## 4. Push notifications

**Already built:** nothing. `app.json` already declares `scheme: "hangout"`, and
`src/domain/invite.ts` builds/parses invite links, but nothing registers the scheme or handles an
incoming link.

**What you need:** a physical device (simulators do not receive remote push), a free Expo account,
an Apple Developer account with an APNs auth key (`.p8`, Key ID, Team ID), and a Firebase project with
FCM credentials for Android.

1. `npx expo install expo-notifications expo-device expo-linking` and rebuild the dev client.
2. Upload the APNs key with `eas credentials` (iOS) and add the FCM service account to EAS or your
   server; enable the Push Notifications capability in the iOS project.
3. On app start, request permission **in context** (after the user joins a room or follows a host,
   not on first launch), get the Expo push token, and `POST /devices` with the token + platform.
4. Server: store tokens per user with platform and last-seen; send through the Expo Push API (or FCM
   directly), and process receipts to delete `DeviceNotRegistered` tokens.
5. Notification types worth having: "your community room is live", "a host you follow started a
   room", "your gift was received", "someone accepted your call". Add per-type preferences and quiet
   hours.
6. Deep links: handle `Linking.getInitialURL` and the `url` event in `src/App.tsx`, route
   `hangout://room/<id>` and `https://…/room/<id>` to the room screen, and register the scheme and
   universal links (apple-app-site-association / assetlinks.json).
7. Test on device: app killed, backgrounded, foregrounded; tap from a cold start; token rotation after
   reinstall; notification while already in the room (should be suppressed).

**Common failures:** Expo Go cannot receive remote push in current SDKs; missing APNs entitlement;
sending to stale tokens without pruning; notification spam that gets the app muted.

---

## 5. Hosted moderation

**Already built:** `src/domain/safety.ts` scores text with heuristics and escalates warn → mute →
remove through strikes; `src/domain/moderation.ts` has reports, urgent-first queue, one appeal, blocks
and an auto-hide signal; the server exposes `POST /reports` and a moderator-only queue with review.

**What you need:** a streaming ASR provider (Deepgram, AssemblyAI, or LiveKit's built-in
transcription/egress), a hosted classifier (OpenAI moderation, Hive, AWS Comprehend/Rekognition), a
retention policy reviewed by a lawyer, and humans to work the queue.

1. Pipe room audio to ASR: LiveKit Egress to a worker, or Deepgram's streaming API per published
   track. Keep it opt-in per room and disclose it in the guidelines.
2. Feed transcripts into `assessMessage`-shaped input so the existing strike pipeline and report queue
   stay the single source of truth; map classifier labels to severity, and keep thresholds in config.
3. Store evidence (redacted excerpt, timestamp, room, participants) with a retention window (e.g. 30
   days) and access control; delete on timer.
4. Build the moderator console on top of the existing queue: claim, review, warn/mute/remove, escalate
   to ban, leave notes, and an append-only audit log.
5. Ship the user-facing side: appeal form, status, SLA (e.g. 72 hours), and a copy of the outcome.
6. Filter reported/blocked users out of discovery and joining (the server-side piece that is still
   missing), and rate-limit reporting to stop brigading.
7. Measure: false-positive rate, time-to-action, appeal overturn rate; publish a transparency summary.
8. Legal/compliance: recording consent (some regions require all-party consent), GDPR/DPDP deletion
   requests, age assurance, and a named safety contact for store reviews.

**Common failures:** recording without consent; unbounded evidence retention; moderation that only
works on text while the abuse is spoken; no appeal path (stores ask about this).

---

## 6. Durable backend

**Already built:** `server/app.ts` (HTTP + WebSocket) with `MemoryStore` holding users, stage state,
reports, receipts and the ledger (`server/app.ts:103`). Sessions, ranked rooms, stage actions, gifts,
purchases, trust and reports are all tested end-to-end, but every restart wipes them and only one
process can serve a room.

**What you need:** a managed Postgres (Neon, Supabase, RDS) or Cloudflare D1 if you go Workers-first;
Redis for presence, rate limits and cross-instance fan-out; object storage (S3/R2) for moderation
evidence; a host (Fly.io, Render, Railway, AWS ECS).

1. Write the schema: `users`, `rooms`, `room_seats`, `room_queue`, `reports`, `purchases`,
   `wallet_ledger` (append-only), `gift_ledger`, `blocks`, `trust_minutes`, `devices`.
2. Implement the same surface as `MemoryStore` against Postgres, keeping `ServerOptions` unchanged so
   tests can still inject the in-memory adapter.
3. Make money transactional: unique constraint on receipt id, and credit coins in the same transaction
   that inserts the purchase row. Derive balances from the ledger or lock the wallet row.
4. Move presence and room state to Redis with TTLs and heartbeats; use Redis pub/sub so a broadcast
   reaches sockets on every instance.
5. Run migrations in CI, take backups with point-in-time recovery, and add structured logs + metrics
   (join latency, gift failures, report volume).
6. Add HTTP rate limiting and abuse protection at the edge (per-IP and per-session), plus request size
   caps on JSON and WS frames.
7. Deploy two instances behind a load balancer, then verify: two devices in one room on different
   instances, reconnect after an instance restart, and no double-credit when a purchase is retried.
8. Add a session story: refresh tokens, revocation, and a rotation plan for `SESSION_SECRET` (today
   rotating it logs everyone out).

**Common failures:** non-transactional wallet updates (double spend); per-process room maps that make
two instances disagree; missing idempotency on purchase/gift retries; no backup restore drill.

---

## 7. Device, visual and accessibility QA

**Already built:** the domain is tested (241 specs), but nobody has looked at a screen. Typecheck and
bundling prove the code compiles, not that it renders, fits, or is usable.

**What you need:** a Mac with Xcode (iOS simulator) or a physical iPhone, an Android device or
emulator, a dev build for native modules, a screen reader, and TestFlight / Play internal testing for
distribution.

1. Run `npx expo start` and walk the whole flow on device: onboarding (avatar, name rules, 5-second
   voice check, age gate), lobby ranking and filters, room join, hand raise/admit, each game, gift
   send, report and block, invite copy/open, profile, wallet, 1-on-1 match.
2. Capture screenshots at 320, 375, 414 and 768 pt widths; check truncated names, safe areas, keyboard
   overlap on inputs, and the room layout with 2 vs 8 seats.
3. Accessibility: VoiceOver/TalkBack labels on icon-only buttons (add `accessibilityLabel`/`role`
   where missing), dynamic type at 200%, reduce-motion behaviour, and 4.5:1 contrast for text on the
   gradient surfaces.
4. Failure paths: microphone permission denied, airplane mode mid-call, app backgrounded during a
   room, incoming phone call, low-power mode, and a slow 3G profile.
5. Performance: cold start under 3 seconds, no dropped frames scrolling the lobby, and a memory check
   after 15 minutes in a room.
6. Fix what you find, then add `@testing-library/react-native` component tests for the flows you keep
   breaking, and Maestro E2E for onboarding → room → hand raise → gift once they stabilise.
7. Test store requirements early: privacy nutrition labels, data-deletion path, screenshots, age
   rating, and the review notes explaining avatar-only audio (no camera, no face).

**Common failures:** testing only in Expo Go and missing native-module crashes; assuming a phone-sized
layout works on a tablet; shipping without an accessibility pass and failing store review or user
trust.
