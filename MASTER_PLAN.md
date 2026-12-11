# Master Plan: Kanji Nest Universal Japanese Learning Platform

**Created**: 2026-11-23 | **Last Verified**: 2026-12-11 (`f6b1e27`, PR #10) | **Status**: Active / Delivered | **Constitution**: [Kanji Nest Constitution v2.1.0](.specify/memory/constitution.md)

## 1. Executive Summary & Product Vision

**Kanji Nest** (package namespace `kanji_recognizer`) is a cross-platform Japanese learning platform built around a local-first vocabulary and SM-2 spaced-repetition core, expanded into a full multi-user study ecosystem across **Web, Android, and iOS**.

The platform unites five cohesive feature tracks:
1. **Cross-Platform Local-First Workspace** (`001-bring-workspace-to-mobile`) — Portable folder tree, vocabulary management, SM-2 flashcards, typing quiz, and reliable LWW sync across web and mobile.
2. **Learning Hub & Core Study Experience** (`002-learning-hub-core-study`) — 3-step onboarding, Home dashboard with active study tracker and 52-week heatmap, Daily Challenge, Kuromoji-backed dictionary lookup, curated JLPT lessons, SM-2 flashcard decks, grammar catalog, and AI reading.
3. **Authentication, RBAC & Real-Time Multiplayer Games** (`003-kotobaweb-multiplayer-game`) — Multi-user isolation with salted `scrypt` + Google OAuth + JWT RBAC, KotobaWeb-style WebSocket multiplayer arenas, and single-player arcade modes (Shiba Boss Raid & Sushi Match).
4. **AI Speaking Interview, Shadowing & Kanji Recognition** (`004-ai-speaking-shadowing-kanji`) — Interactive AI interview rooms with clean audio/mic/timer teardown, YouTube shadowing via Supadata + Neon DB cache + 2/day free custom-link quota, stroke-based Kanji recognition, and AI writing feedback.
5. **Membership Tiers, SePay VietQR Billing & Admin Portal** (`005-membership-billing-admin`) — `free`/`plus`/`pro` entitlements, KS Coin rewards & shop, bank-only SePay VietQR checkout with idempotent webhooks, and a role-guarded Admin Portal with audit logging.

---

## 2. Constitutional Governance

All implementation and delivery work adheres to [Kanji Nest Constitution v2.1.0](.specify/memory/constitution.md):

| Principle | Mandate Summary | Enforcement Mechanism |
| --- | --- | --- |
| **I. One Shared Interface Across Platforms** | Consistent layout, labels, and study behavior across web, Android, and iOS. | Unified Expo app (`mobile/`) with responsive `AppShell` (`DesktopSidebar` + `FloatingBottomDock`) and shared `nihongo-theme.ts`. |
| **II. Thin Platform Adapters** | Isolate storage, audio, mic, haptics, and canvas behind typed platform adapters. | `.web.tsx` / native splits (`ShadowingPlayer`, `HandwritingModal`, `FolderDragItem`) + `packages/core/` single source of truth. |
| **III. Local-First Study and Reliable Sync** | Study continues offline; reconnect reconciles via LWW without duplicates. | `LocalFolder` / `LocalVocabulary` + `updated_at` LWW + `deleted_at` tombstones + pending revision protocol. |
| **IV. Recoverable User Data** | Preserve IDs, folder links, SM-2 schedules, and run idempotent migrations/seeds. | Schema compatibility checks and idempotent scripts (`migrate-user1.ts`, `seed-admin.ts`, `seed-demo-tiers.ts`). |
| **V. Evidence of Parity** | Every workflow carries verifiable acceptance checks and explicit loading/empty/error/success states. | Feature `checklists/requirements.md`, `contracts/`, and `evidence/implementation-status.md`. |
| **VI. Security, Quotas, and Server-Enforced Boundaries** | Auth, RBAC, daily quotas, and payment webhooks execute on the server. | Salted `scrypt`, JWT, `admin-guard.ts`, `audit-log.ts`, server quota guards, and `SEPAY_WEBHOOK_API_KEY` verification. |

---

## 3. System Architecture & Locked Tech Stack

```text
+-----------------------------------------------------------------------+
|  Clients: Expo Universal App (mobile/) — Web / Android / iOS          |
|  Shared Contracts & Core: packages/contracts/  +  packages/core/      |
+-----------------------------------+-----------------------------------+
                                    | HTTPS REST + WebSocket (@fastify/websocket)
                                    v
+-----------------------------------------------------------------------+
|  API Server: Fastify 5.12.5 + TypeScript 6.0.3 + Zod 4.6.5 (backend/) |
|  Layered Architecture: routes -> controllers -> services -> repos     |
+--------+-------------------+-------------------+----------------------+
         |                   |                   |
         v                   v                   v
+----------------+  +------------------+  +-----------------------------+
| PostgreSQL 18.4|  | NLP & Media      |  | External AI & Payments      |
| (Neon / Kysely)|  | Kuromoji, Kanji  |  | Gemini, Whisper, Supadata,  |
|                |  | Recognizer, TTS  |  | Google OAuth, SePay VietQR  |
+----------------+  +------------------+  +-----------------------------+
```

- **Runtime & Language**: Node `24.14.1`, npm `>= 11`, TypeScript `6.0.3` (locked across `backend/`, `mobile/`, `packages/`).
- **Client**: Expo / React Native universal workspace (`mobile/app/`, `mobile/src/`), React `19.3.0`.
- **Backend**: Fastify `5.12.5`, Kysely `0.29.6`, `pg 8.23.0`, Zod `4.6.5`, `@fastify/cors`, `@fastify/websocket`.
- **Database**: PostgreSQL `18.4` (local/Neon) with `updated_at` and `deleted_at` on synchronized tables.
- **Testing**: Vitest `5.0.2` across unit, integration, and architecture guard suites.

---

## 4. Feature Portfolio & Phased Delivery Map

| Phase | Feature ID | Title | Primary Modules & Routes | Spec Artifacts | Status |
| --- | --- | --- | --- | --- | --- |
| **Phase 1** | `001-bring-workspace-to-mobile` | Mobile Workspace & Sync Core | `packages/core/`, `sync.routes.ts`, `mobile/src/Workspace*` | [spec](specs/001-bring-workspace-to-mobile/spec.md) · [plan](specs/001-bring-workspace-to-mobile/plan.md) · [tasks](specs/001-bring-workspace-to-mobile/tasks.md) | Delivered (Expo migration tracked) |
| **Phase 2** | `002-learning-hub-core-study` | Learning Hub & Core Study | `onboarding`, `(tabs)/`, `dictionary.routes.ts`, `lesson.routes.ts`, `flashcard.routes.ts`, `grammar.routes.ts` | [spec](specs/002-learning-hub-core-study/spec.md) · [plan](specs/002-learning-hub-core-study/plan.md) · [tasks](specs/002-learning-hub-core-study/tasks.md) | Completed |
| **Phase 3** | `003-kotobaweb-multiplayer-game` | Auth, RBAC & Multiplayer Games | `auth.routes.ts`, `game.routes.ts`, `mobile/app/login.tsx`, `mobile/app/games/` | [spec](specs/003-kotobaweb-multiplayer-game/spec.md) · [plan](specs/003-kotobaweb-multiplayer-game/plan.md) · [tasks](specs/003-kotobaweb-multiplayer-game/tasks.md) | Completed |
| **Phase 4** | `004-ai-speaking-shadowing-kanji` | AI Speaking, Shadowing & Kanji | `interview.routes.ts`, `shadowing.routes.ts`, `transcript.routes.ts`, `kanji.routes.ts`, `tts.routes.ts` | [spec](specs/004-ai-speaking-shadowing-kanji/spec.md) · [plan](specs/004-ai-speaking-shadowing-kanji/plan.md) · [tasks](specs/004-ai-speaking-shadowing-kanji/tasks.md) | Completed |
| **Phase 5** | `005-membership-billing-admin` | Membership, SePay & Admin Portal | `membership.routes.ts`, `admin.routes.ts`, `mobile/app/plan.tsx`, `billing.tsx`, `admin/` | [spec](specs/005-membership-billing-admin/spec.md) · [plan](specs/005-membership-billing-admin/plan.md) · [tasks](specs/005-membership-billing-admin/tasks.md) | Completed |

### Dependency Sequencing

1. **Foundation (`001` + `packages/`)**: Establishes `LocalFolder`, `LocalVocabulary`, deterministic SM-2 scheduler, quiz grader, and LWW sync protocol.
2. **Core Learning Shell (`002`)**: Adds the 5-tab `AppShell`, onboarding, study tracker, dictionary lookup, JLPT lessons, flashcard decks, grammar, and reading practice.
3. **Multi-User & Real-Time Layer (`003`)**: Introduces `users`, salted `scrypt` passwords, Google OAuth, JWT RBAC, legacy ownership migration (`migrate-user1.ts`), and WebSocket game rooms.
4. **AI & Media Practice Layer (`004`)**: Integrates Gemini, Whisper, TTS, Supadata transcript caching in PostgreSQL, 2/day shadowing custom-link limits, and Kanji stroke recognition.
5. **Monetization & Operations Layer (`005`)**: Enforces tier quotas (`free`/`plus`/`pro`), KS Coin rewards, bank-only SePay VietQR webhook upgrades, and the role-guarded Admin Console.

---

## 5. Cross-Cutting Security, Data & Reliability Rules

- **Authentication & Secrets**: Database URLs, `JWT_SECRET`, `GEMINI_API_KEY`, `SUPADATA_API_KEY`, and `SEPAY_WEBHOOK_API_KEY` reside exclusively in server environment configuration (`backend/.env` / Render env).
- **Idempotency**:
  - `POST /api/sync/push` + `GET /api/sync/pull` reconcile pending local revisions without duplicating rows.
  - `POST /api/hooks/sepay-payment` validates the API key header and processes transactions idempotently by order/transaction ID.
  - Daily reward claims (`goal`, `challenge`, `streak`, `game`) deduplicate per `(user_id, dateKey)`.
- **Resource Lifecycle**: Interactive audio/mic screens (`mobile/app/practice/speaking/room.tsx`) enforce deterministic cleanup of AI TTS audio, microphone streams, and pending timers on tab or route switch.

---

## 6. Verification & Release Readiness

### Automated Verification Commands

```powershell
# Backend typecheck, build, Vitest suite (70/70 PASS, no .env required) & guard test
npm run typecheck --prefix backend
npm run build --prefix backend
npm test --prefix backend
npm run test:guard --prefix backend

# Mobile/Web Expo client typecheck (0 errors on f6b1e27) and Android APK build
npm run typecheck --prefix mobile
npm run build:apk --prefix mobile
```

### CS2028 Governance & Audit Package

- Full CS2028 report, AI prompt iteration evidence, verification/security risk register, team contribution log, and defense slides live in [`docs/cs2028/`](docs/cs2028/FINAL_REPORT_CS2028.md).

### Deployment Topology

- **Web Client**: Expo static web export deployed via Vercel (`mobile/vercel.json`).
- **Mobile Builds**: EAS Build (`mobile/eas.json`) targeting Android and iOS.
- **API & WebSocket Server**: Fastify service deployed on Render (`render.yaml`).
- **Database**: Neon PostgreSQL (`neon.ts` / `DATABASE_URL`).
