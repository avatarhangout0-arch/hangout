# Improvement roadmap

Status after phases 6 and 7. **Done** means code exists and is covered by tests; **needs you** means
it cannot be finished without an account, credential or device that this workspace does not have.

## Shipped since the first roadmap (phases 6–7)

| Area | What exists now | Still needs you |
| --- | --- | --- |
| Persistence | `src/state/persistence.ts` + AsyncStorage adapter; versioned, defensive parsing, debounced saves, hydration on boot | Nothing for device storage; server sync when auth lands |
| Anonymous auth | `server/auth.ts` signed sessions, bearer middleware, 401s tested | Refresh tokens + revocation list |
| Backend + realtime | `server/app.ts`: rooms, ranked discovery, stage actions over WebSocket, reports queue, wallet, gift ledger, trust accrual, block list; tested with real HTTP/WS clients | Postgres/D1 instead of `MemoryStore`, multi-instance, reconnect/backfill |
| LiveKit | Server mints scoped tokens (`server/livekit.ts`, tested) and a `LiveKitVoiceEngine` adapter exists (tested against a fake room) | `npm i @livekit/react-native livekit-client`, write the connector, create a LiveKit project, set `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` / `LIVEKIT_URL`, pass the connector into `selectVoiceEngine` |
| Age gate | 18+ birth-year gate with guidelines and checkbox, persisted | Privacy policy + terms pages, store age ratings |
| Reports & blocks | Report reasons/queue/review/appeal domain, in-room report sheet, block list, urgent-first moderation queue, auto-hide signal | Moderation staff UI, filtering blocked people out of server-side discovery |
| Anti-farming | Daily minute cap per peer, two-separate-calls rule before unlock, gift burst limiter | Device-level rate limits, fraud scoring |
| Discovery | Transparent ranking on language/community/campus/time/buzz, tonight picks | Real presence counts from the server room store |
| Invites | Scheme + https link builders/parsers, copy link in the room | Register the `hangout://` scheme handler and universal links |
| CI | `.github/workflows/ci.yml`: typecheck → tests → production web export | First run on GitHub, branch protection |
| Payments (server) | Idempotent receipt verification endpoint + wallet credits | RevenueCat/StoreKit/Play Billing, real receipt signature validation |

## What is left, in order

### P0 — before any real user

1. **LiveKit wiring** (above). Everything else about audio is done; this is installation + credentials.
2. **Durable store**: implement the `MemoryStore` interface against Postgres or D1, keep the tests.
3. **Payments**: replace the `sandbox-` verifier with RevenueCat + Apple/Google signature checks;
   reconcile webhooks into the wallet.
4. **Payouts**: Stripe Connect onboarding + ledger export, minimum threshold and KYC.
5. **Session hardening**: refresh tokens, revocation, device list, HTTPS-only origin.

### P1 — safety maturity

6. **Hosted moderation**: streaming ASR + a hosted classifier behind `assessMessage`, with a review
   UI and appeal screen for users (domain already supports appeals).
7. **Report-driven hiding**: exclude targets with open urgent reports or auto-hide threshold from
   discovery and from joining rooms.
8. **Server-side block filtering** in room discovery and matching.
9. **Abuse telemetry**: structured logs, alerting on report spikes, gift anomaly detection.

### P2 — growth and retention

10. **Push notifications** for community rooms and host schedules (Expo Notifications + APNs/FCM).
11. **Deep-link routing** for invite links on both platforms.
12. **Host program**: payout dashboard, weekly incentives, host onboarding/training.
13. **Campus verification**: `.edu`/`.ca` email proof wired to the campus boost that already exists in
    `discovery.ts`.
14. **1-on-1 recap card** after a call, safe to share, no identity exposure.
15. **Analytics + experiments** (PostHog): onboarding funnel, join → hand raise → gift.

### P3 — craft

16. **Illustrated avatars** replacing emoji sigils; accessories as cosmetics.
17. **Localisation** (Hindi, Punjabi, Tagalog, Mandarin, Spanish) + RTL.
18. **Accessibility pass**: screen-reader labels, dynamic type, reduce motion, contrast.
19. **Component tests + device E2E** (RNTL, Maestro).
20. **Reconnect UX** and revision-based state backfill.

## What I could not do here, and why

- **Install and verify LiveKit** — needs your LiveKit project and keys; the SDK also brings native
  modules that cannot be exercised without a device.
- **Process real payments/payouts** — needs Apple/Google/RevenueCat and Stripe accounts, plus store
  builds signed with your certificates.
- **Push notifications** — needs APNs/FCM credentials and a physical device.
- **Device, visual and accessibility verification** — no simulator, camera, microphone or screen in
  this workspace.
- **Hosted moderation** — needs an ASR/moderation provider and its API key.
