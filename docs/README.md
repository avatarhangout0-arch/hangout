# Hangout docs

Project documentation lives in this folder, not in source comments or chat history. When a phase
ships, update the relevant file here in the same commit.

| File | What it answers |
| --- | --- |
| [PHASES.md](./PHASES.md) | What each phase shipped, which files it touched, which tests it added, commit hash, and how it was verified |
| [TESTING.md](./TESTING.md) | Full test inventory (10 files / 122 specs), what each spec proves, how to run, and what is not covered |
| [LIMITATIONS.md](./LIMITATIONS.md) | Verified vs not-verified, known functional limits, and what blocks a production launch |
| [ROADMAP.md](./ROADMAP.md) | Prioritised improvements (P0/P1/P2) with effort, dependency and why it matters |

## Conventions

- One section per phase in `PHASES.md`, never rewritten after the fact — corrections go in a new
  paragraph, so the history stays honest.
- Every claim in `LIMITATIONS.md` must say how it was checked, or say plainly that it was not.
- Tests are listed by file in `TESTING.md`; if a spec file is added, add its row and update the
  totals there and in `PHASES.md`.
- Suggestions are ranked in `ROADMAP.md`; move items to `PHASES.md` when they ship.

## Handover

- [SETUP-REQUIRED.md](./SETUP-REQUIRED.md) — the seven things that need your accounts, credentials or
  devices, with exact steps, verification and common failures: LiveKit audio, in-app purchases, host
  payouts, push notifications, hosted moderation, durable database, and device/visual/accessibility QA.
