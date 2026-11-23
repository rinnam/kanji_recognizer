# Kanji Nest (`kanji_recognizer`)

**Kanji Nest** is a local-first, cross-platform Japanese learning platform across **Web, Android, and iOS** featuring SM-2 spaced-repetition flashcards, JLPT lessons, dictionary lookup with Kuromoji tokenization, real-time WebSocket multiplayer games, AI speaking interviews, YouTube shadowing with cached transcripts, Kanji handwriting recognition, membership tiers with SePay VietQR billing, and an Admin Portal.

## Project Documentation & Specifications

- **Master Plan**: [MASTER_PLAN.md](MASTER_PLAN.md)
- **Constitution**: [Kanji Nest Constitution v2.1.0](.specify/memory/constitution.md)
- **Feature Specifications**:
  - [001 — Mobile Workspace & Local-First Sync](specs/001-bring-workspace-to-mobile/spec.md)
  - [002 — Learning Hub & Core Study Experience](specs/002-learning-hub-core-study/spec.md)
  - [003 — Authentication, RBAC & Real-Time Multiplayer Games](specs/003-kotobaweb-multiplayer-game/spec.md)
  - [004 — AI Speaking Interview, Shadowing & Kanji Recognition](specs/004-ai-speaking-shadowing-kanji/spec.md)
  - [005 — Membership Tiers, SePay VietQR Billing & Admin Portal](specs/005-membership-billing-admin/spec.md)

## Repository Structure

- `mobile/` — Universal Expo / React Native client (Web, Android, iOS)
- `backend/` — Fastify + TypeScript + Kysely + PostgreSQL API & WebSocket server
- `packages/` — Shared DTO contracts (`packages/contracts/`) and deterministic SM-2/grading/sync core (`packages/core/`)
- `specs/` — Spec Kit specifications, implementation plans, tasks, data models, contracts, and checklists
- `docs/` — Architecture Decision Records (ADRs), database schema, and engineering guides

## Quickstart

```powershell
# 1. Start backend API & WebSocket server
npm ci --prefix backend
npm run dev --prefix backend

# 2. Start Expo universal client (Web / Mobile)
npm ci --prefix mobile
npm run web --prefix mobile
```

## License

Released under the [MIT License](LICENSE).
