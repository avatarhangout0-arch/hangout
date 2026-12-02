# Hangout

Avatar-only voice hangouts: live audio rooms, casual micro-games and 1-on-1 voice calls. No
selfies, no real names, no follower counts.

Built with Expo (React Native + TypeScript). Domain rules live in plain TypeScript under
`src/domain/` so they can be unit-tested on Node without a device.

## Run

```bash
npm install
npm start          # Expo dev server (scan with Expo Go)
npm run web        # browser preview
npm run typecheck  # tsc --noEmit
npm test           # vitest, domain + state tests
```

## Phase plan

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, design system, avatar-only onboarding, 5s voice check, lobby, room detail | shipped |
| 2 | Live rooms: mic seats, hand-raise queue, reactions, voice engine adapter | next |
| 3 | In-call micro-games: trivia, two truths, charades | planned |
| 4 | Progressive trust unlock + safety (toxicity, face blur) | planned |
| 5 | Monetisation: coins, gifting, host payouts, cosmetics, priority match | planned |

## Notes on the voice check

`src/domain/voiceCheck.ts` implements the full analysis: voiced-ratio coverage, human pitch band,
pitch variance (rejects flat synthetic tones) and a register estimate. The app currently feeds it a
simulated five-second capture because this build has no audio device; swapping in a real recorder
only means passing real metered frames into `analyseVoiceSamples`.
