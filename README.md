# Kanji Nest (`kanji_recognizer`)

**Kanji Nest** is a **local-first, cross-platform Japanese learning platform** across **Web, Android, and iOS**. It combines a deterministic SM-2 spaced-repetition vocabulary workspace with a structured JLPT learning hub, Kuromoji-powered dictionary lookup, real-time WebSocket multiplayer arenas, AI speaking interview roleplay, YouTube shadowing with cached transcripts, Kanji stroke recognition, membership tiers with SePay VietQR billing, and a role-guarded Admin Portal.

> **Spec-Driven Engineering**: This repository follows a formal Spec Kit lifecycle governed by [Kanji Nest Constitution v2.1.0](.specify/memory/constitution.md) and tracked in [MASTER_PLAN.md](MASTER_PLAN.md).

---

## Table of Contents

- [Core Capabilities](#core-capabilities)
- [System Architecture & Directory Structure](#system-architecture--directory-structure)
- [Feature Modules & Study Pipelines](#feature-modules--study-pipelines)
- [External Providers, Caching & Fallbacks](#external-providers-caching--fallbacks)
- [API & WebSocket Endpoint Reference](#api--websocket-endpoint-reference)
- [Environment Configuration](#environment-configuration)
- [Local Development Setup (Windows / PowerShell)](#local-development-setup-windows--powershell)
- [Testing & Quality Verification](#testing--quality-verification)
- [Deployment Topology](#deployment-topology)
- [Spec-Driven Development Index](#spec-driven-development-index)
- [License](#license)

---

## Core Capabilities

- **Cross-Platform Universal Workspace (`Web` + `Android` + `iOS`)**: Single Expo / React Native universal application (`mobile/`) sharing UI, themes, and study logic alongside shared DTO contracts and pure filter/grading helpers (`packages/contracts/`, `packages/core/`).
- **Local-First Study & Two-Way Smart Sync**: Vocabulary folders (`LocalFolder`) and cards (`LocalVocabulary`) operate offline and reconcile cleanly with PostgreSQL using `updated_at` Last-Write-Wins (LWW) and `deleted_at` tombstones, reinforced by automatic reconnect flushing (`mobile/src/features/sync/offline-sync.ts`, `mobile/src/utils/network-status.ts`) for pending library edits, study heartbeats, and grammar progress.
- **Learning Hub & Active Study Tracker**: 3-step onboarding, personalized Home dashboard with Shiba mascot, active study heartbeat timer, 52-week activity heatmap + streaks, and 5-question Daily Challenge.
- **Dictionary & Curated JLPT Lessons**: Japanese/kana/romaji/Vietnamese search with Kuromoji morphological tokenization (`tokenizer.service.ts`), kanji stroke/radical details, and JLPT `N5`–`N1` lessons with downloadable materials and one-click save-to-flashcards.
- **SM-2 Spaced Repetition & Quiz Engine**: Anki-style SM-2 flashcard sessions (`Again`, `Hard`, `Good`, `Easy`), AI flashcard extraction from text/images, and typing/multiple-choice quizzes.
- **Authentication, RBAC & Real-Time Multiplayer**: Email/password (`scrypt` salted hash), Google OAuth (web redirect + mobile), JWT tokens, `user`/`admin` RBAC, KotobaWeb-inspired WebSocket multiplayer rooms, plus single-player **Shiba Boss Raid** and **Sushi Match**.
- **AI Speaking, YouTube Shadowing & Kanji Handwriting**: Multi-stage Japanese AI interview room with strict audio/mic/timer teardown on navigation, YouTube shadowing powered by Supadata + Neon DB cache + 2/day free custom-link quota, stroke-based Kanji recognition, and AI writing grading.
- **Membership Tiers, SePay VietQR Billing & Admin Portal**: `free` / `plus` / `pro` tiers, KS Coin reward claims & shop redemption, bank-transfer-only VietQR checkout with idempotent SePay webhooks, and a full Admin Portal with audit logging.

---

## System Architecture & Directory Structure

```text
+-----------------------------------------------------------------------------+
|  Universal Client: Expo / React Native (mobile/) — Web, Android, iOS        |
|  - Responsive AppShell: DesktopSidebar (web/desktop) + FloatingBottomDock   |
|  - Thin Platform Adapters: *.web.tsx / native splits, audio, mic, haptics   |
+--------------------------------------+--------------------------------------+
                                       | Shared Contracts & Core Engine
                                       | (packages/contracts/ + packages/core/)
                                       v
+-----------------------------------------------------------------------------+
|  API & Real-Time Server: Fastify 5.12.5 + TypeScript 6.0.3 (backend/)       |
|  Layered Architecture: routes -> controllers -> services -> repositories    |
+----------+---------------------------+---------------------------+----------+
           |                           |                           |
           v                           v                           v
+--------------------+     +-----------------------+     +--------------------+
| PostgreSQL 18.4    |     | NLP & Recognition     |     | AI, Media & Billing|
| Kysely 0.29.6      |     | Kuromoji Tokenizer    |     | Gemini, Whisper,   |
| Neon DB + Tombstone|     | Kanji Stroke Engine   |     | TTS, Supadata API, |
| Sync & Cache       |     | SM-2 & Quiz Grader    |     | Google OAuth, SePay|
+--------------------+     +-----------------------+     +--------------------+
```

### Repository Tree

```text
kanji_recognizer/
├── .specify/                     # Spec Kit templates, scripts, and governance
│   └── memory/constitution.md    # Project Constitution v2.1.0 (Principles I–VI)
├── specs/                        # Complete English Spec Kit feature artifacts
│   ├── 001-bring-workspace-to-mobile/
│   ├── 002-learning-hub-core-study/
│   ├── 003-kotobaweb-multiplayer-game/
│   ├── 004-ai-speaking-shadowing-kanji/
│   └── 005-membership-billing-admin/
├── mobile/                       # Universal Expo app (Web, Android, iOS)
│   ├── app/                      # File-based Expo Router screens
│   │   ├── (tabs)/               # 5 primary tabs: app, lookup, lessons, practice, profile
│   │   ├── flashcards/           # Deck management, creation, SM-2 sessions
│   │   ├── games/                # Multiplayer lobby/room, Shiba Boss Raid, Sushi Match
│   │   ├── lessons/              # Lesson detail & materials
│   │   ├── practice/             # Grammar, Listening/Shadowing, Reading, Speaking, Writing
│   │   ├── admin/                # Admin login & management portal
│   │   └── plan.tsx, billing.tsx, login.tsx, register.tsx, onboarding.tsx
│   └── src/
│       ├── components/           # AppShell, DesktopSidebar, FloatingBottomDock, AdminShell
│       ├── features/             # Domain feature modules (admin, auth, flashcards, games, ...)
│       ├── theme/                # Design tokens (nihongo-theme.ts)
│       └── utils/                # Platform adapters (device, haptics, speak-japanese)
├── backend/                      # Fastify + Kysely + PostgreSQL API & WebSocket server
│   └── src/
│       ├── config/               # Env schema (Zod) & Kysely/pg pool setup
│       ├── routes/               # HTTP & WebSocket route registrations (/api/*)
│       ├── controllers/          # Request/response boundary handlers
│       ├── services/             # Domain business logic (SRS, sync, games, AI, billing, admin)
│       ├── repositories/         # Kysely SQL data access layer
│       ├── validators/           # Zod request schemas
│       ├── scripts/              # Idempotent migration & seed scripts
│       └── utils/                # admin-guard, audit-log, errors, row-mappers
├── packages/
│   ├── contracts/                # Shared TypeScript DTO contracts (study.ts)
│   └── core/                     # Shared pure vocabulary filter & quiz grading helpers
├── docs/                         # Architecture Decision Records (ADRs), DB schema, guides & CS2028 package
│   └── cs2028/evidence/          # 46 PlantUML/PNG diagrams + 30 UI screenshots
├── .github/workflows/ci.yml      # GitHub Actions CI (backend/mobile typecheck, build, unit tests)
├── MASTER_PLAN.md                # Cross-feature master architecture & delivery plan
├── CONTEXT.md                    # Ubiquitous domain glossary
└── render.yaml                   # Render backend deployment manifest
```

---

## Feature Modules & Study Pipelines

### 1. Cross-Platform Workspace & Local-First Sync (`001`)

1. **Local Persistence**: Vocabulary folders (`LocalFolder`) and word entries (`LocalVocabulary`) are stored locally on the client so browsing, organizing, studying flashcards, and taking quizzes work offline.
2. **Atomic Revision Tracking**: Local edits, SM-2 ratings, and deletions record monotonic pending revisions before pushing `POST /api/sync/push` in parent-before-child order.
3. **Two-Way Merge**: `GET /api/sync/pull` reconciles server state using `updated_at` LWW (`deleted_at` tombstones win/propagate accurately, and equal timestamps tie-break cleanly without duplicating records).

### 2. Learning Hub, Lessons, Dictionary & SM-2 Flashcards (`002`)

1. **Onboarding & Dashboard**: New users configure `jlpt_level`, `primary_goal`, and `daily_goal_minutes` in `/onboarding`, then enter `/(tabs)/app` inside the 5-tab `AppShell`.
2. **Study Tracker**: `use-study-tracker.ts` sends bounded heartbeats (`elapsedSeconds <= 60`, `meaningfulActions`) to `POST /api/study/heartbeat` to update daily rings, streaks, and the 52-week heatmap.
3. **Dictionary & Lessons**: `GET /api/dictionary/search` returns kanji, kana, Sino-Vietnamese (Han-Viet), examples, and Kuromoji tokens; `GET /api/lessons/:id` provides materials and `POST /api/lessons/:id/save-flashcards` materializes personal decks.
4. **SM-2 Flashcards & Grammar/Reading**: `/flashcards/sessions/[uuid]` applies deterministic SM-2 scheduling across ratings `1`–`4`; `/practice/grammar` and `/practice/reading` cover JLPT grammar catalogs and AI reading comprehension.

### 3. Auth, RBAC & Real-Time Multiplayer Games (`003`)

1. **Authentication & Security**: `POST /api/auth/register` and `POST /api/auth/login` hash passwords with per-user salted `crypto.scrypt`; `POST /api/auth/google` supports Google OAuth (including web redirect callback handling); JWT tokens carry `id`, `email`, and `role` (`'user' | 'admin'`).
2. **KotobaWeb Multiplayer Arena (`/games`)**: Hosts create public or private (6-character `roomCode`) rooms with multi-deck aggregation (`JLPT N5`–`N1`, `Kana`, or personal folders), `reading`/`meaning` modes, score limits, and round timers over `@fastify/websocket` (`/api/games/ws/:roomCode`) with AFK checks (`AntiAfkPromptModal.tsx`).
3. **Single-Player Arcade**: **Shiba Boss Raid** (`/games/bot`) and **Sushi Match** (`/games/sushi`) reuse shared deck loaders (`use-game-vocab.ts`) with manual-only pronunciation triggers (no unintended auto-TTS on answer click).

### 4. AI Speaking Interview, Shadowing & Kanji Recognition (`004`)

1. **AI Interview Room (`/practice/speaking`)**: Multi-stage Japanese job/conversation roleplay (`jikoshokai` -> `jiko_pr` -> `cv_q1..3` -> `reverse_question` -> `closing`) with optional Pro CV upload, Whisper transcription, Gemini interviewer replies, and `/api/tts` audio. Switching tabs or leaving the room immediately stops AI TTS audio, microphone streams, and pending timers.
2. **YouTube Shadowing Pipeline (`/practice/listening`)**:
   - **Catalog & Custom Import**: Curated videos load via `GET /api/shadowing/videos`; custom YouTube URLs fetch time-aligned Japanese captions through the **Supadata Transcript API** with fallback.
   - **Neon PostgreSQL Caching**: Both raw transcript segments and batch Vietnamese translations (`POST /api/transcript/translate-batch`) are cached in PostgreSQL to eliminate redundant external calls.
   - **2/Day Free Custom-Link Quota**: Free-tier users are capped at 2 distinct custom YouTube links per day on the server and shown a live quota banner in the UI.
   - **Interactive Token Lookup**: Tapping any word runs Kuromoji analysis (`POST /api/analyze`) and opens `WordDetailModal.tsx`.
3. **Kanji Handwriting & AI Writing (`/practice/writing`)**: `HandwritingModal` captures stroke coordinates (`number[][][]`) for `POST /api/kanji/recognize`, while `POST /api/ai/writing/grade` grades Japanese compositions.

### 5. Membership Tiers, SePay VietQR Billing & Admin Portal (`005`)

1. **Membership & KS Coins (`/plan`)**: Enforces `free`, `plus`, and `pro` daily quotas server-side (`membership.service.ts`), awards KS Coins for daily goals/challenges/streaks/games, and allows redeeming tickets or trials in the KS Shop.
2. **Bank-Only SePay VietQR Checkout (`/billing`)**: `POST /api/membership/checkout/initiate` generates bank-transfer VietQR checkout orders; `POST /api/hooks/sepay-payment` validates `SEPAY_WEBHOOK_API_KEY` (`Apikey` / `Bearer`) and upgrades subscriptions idempotently.
3. **Admin Portal (`/admin`)**: Guarded by `admin-guard.ts` (`role === 'admin'`), exposing overview metrics, order/subscription management, plan quota configuration, user role/ban/points moderation, content CRUD (lessons, materials up to 24 MB, flashcards, grammar, shadowing), and `audit-log.ts` trails.

---

## External Providers, Caching & Fallbacks

| Capability | Primary Provider / Mechanism | Cache / Fallback / Guardrail |
| --- | --- | --- |
| **YouTube Transcripts** | Supadata Transcript API (`SUPADATA_API_KEY`) | Cached in Neon PostgreSQL (`transcript.service.ts`); fallback extraction when unavailable; **2/day** free custom-link server quota |
| **Translations (JA -> VI)** | Batch translation pipeline (`/api/transcript/translate-batch`) | Cached per video segment in PostgreSQL to avoid repeat external calls |
| **AI Conversation, Reading, Writing & Cards** | Google Gemini API (`GEMINI_API_KEY`, `gemini-client.ts`) | Server-side Zod validation + daily tier quota enforcement (`membership.service.ts`) |
| **Speech Recognition & TTS** | Whisper transcription (`whisper.service.ts`) & `/api/tts` (`tts.service.ts`) | Cleanup of active audio/mic/timers enforced on route or tab exit |
| **Japanese Morphology** | Server-side Kuromoji (`tokenizer.service.ts`) | Keeps large dictionary assets off client bundles |
| **Payments** | Bank-transfer VietQR via SePay (`POST /api/hooks/sepay-payment`) | Verified against `SEPAY_WEBHOOK_API_KEY` and deduplicated idempotently per transaction/order |
| **OAuth Login** | Google OAuth (`GOOGLE_CLIENT_ID`) | Supports web redirect flow and mobile token verification; local `scrypt` login always available |

---

## API & WebSocket Endpoint Reference

All backend routes are mounted under `/api` (plus `/health` at root) in `backend/src/server.ts`:

| Domain | Endpoints |
| --- | --- |
| **Health** | `GET /health` |
| **Sync & Workspace** | `GET/POST/PATCH/DELETE /api/folders`, `/api/vocabularies`, `/api/flashcards`, `/api/quizzes`, `POST /api/sync/push`, `GET /api/sync/pull` |
| **Auth & Study State** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/admin/login`, `GET /api/auth/me`, `GET/PUT /api/auth/study-state` |
| **Dictionary & Lessons** | `GET /api/dictionary/search`, `GET /api/lessons`, `GET /api/lessons/:id`, `GET /api/lessons/materials/:materialId/file`, `POST /api/lessons/:id/save-flashcards` |
| **Grammar & AI Study** | `GET /api/grammar`, `GET /api/grammar/summary`, `POST /api/ai/reading/generate`, `GET /api/ai/reading/latest`, `POST /api/ai/reading/complete-srs`, `POST /api/ai/writing/grade`, `GET /api/ai/writing/latest`, `POST /api/ai/flashcards/extract`, `POST /api/ai/flashcards/mnemonic` |
| **Games (REST + WS)** | `GET /api/games/decks`, `GET /api/games/rooms`, `POST /api/games/rooms`, `WS /api/games/ws/:roomCode` |
| **AI Speaking & TTS** | `GET /api/tts`, `/api/interview/*` (scenarios, start session, turn, parse CV, transcribe) |
| **Shadowing, Transcript & Kanji** | `GET /api/shadowing/videos`, `POST/DELETE /api/shadowing/my-videos`, `GET /api/transcript`, `GET /api/transcript/translate`, `POST /api/transcript/translate-batch`, `POST /api/analyze`, `POST /api/kanji/recognize` |
| **Membership & Billing** | `GET /api/membership/summary`, `POST /api/study/heartbeat`, `POST /api/membership/checkout/initiate`, `POST /api/membership/checkout/confirm`, `GET /api/membership/checkout/status/:orderId`, `POST /api/hooks/sepay-payment` |
| **Admin Portal** | `GET /api/admin/overview`, `/api/admin/orders`, `/api/admin/subscriptions`, `/api/admin/plans`, `/api/admin/users`, `/api/admin/lessons`, `/api/admin/shadowing`, `/api/admin/grammar`, `/api/admin/flashcards` |

---

## Environment Configuration

Copy `backend/.env.example` to `backend/.env` and supply values for your environment (never commit `.env` or secrets):

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | No | `development` \| `test` \| `production` (default: `development`) |
| `HOST` / `PORT` | No | Fastify bind host/port (defaults: `127.0.0.1` / `3000`) |
| `LOG_LEVEL` | No | Pino log level (default: `info`) |
| `DATABASE_URL` | **Yes** | PostgreSQL 18.4 / Neon connection string |
| `LOCAL_OWNER_ID` | **Yes** | Default UUID for single-owner fallback compatibility |
| `JWT_SECRET` | **Recommended (Required in Production)** | Secret key for signing/verifying HS256 JWT tokens (`auth.service.ts`); always set a strong random value in production environments |
| `GEMINI_API_KEY` | Optional | Enables AI speaking, reading, writing, and card extraction |
| `SUPADATA_API_KEY` | Optional | Enables Supadata YouTube transcript retrieval |
| `GOOGLE_CLIENT_ID` | Optional | Enables Google OAuth login verification |
| `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_HOLDER`, `SEPAY_WEBHOOK_API_KEY` | Optional | Enables bank-transfer VietQR generation and webhook signature validation |

---

## Local Development Setup (Windows / PowerShell)

### Prerequisites

- **Node.js** `24.14.1` (Active LTS) and **npm** `>= 11`
- **PostgreSQL** `18.4` (local instance or Neon PostgreSQL connection string)

### 1. Database Schema & Optional Seed Scripts

Apply the database schema and optionally run idempotent seed/migration helpers:

```powershell
# Apply SQL schema
psql "$env:DATABASE_URL" -f docs/database/schema.sql

# Optional: migrate legacy unowned rows, seed admin account, and seed demo tiers
npx tsx --prefix backend backend/src/scripts/migrate-user1.ts
npx tsx --prefix backend backend/src/scripts/seed-admin.ts
npx tsx --prefix backend backend/src/scripts/seed-demo-tiers.ts
```

### 2. Install Dependencies & Start Backend API

```powershell
npm ci --prefix backend
npm run dev --prefix backend
```

### 3. Install Dependencies & Start Expo Universal Client

In a second terminal:

```powershell
npm ci --prefix mobile
npm run web --prefix mobile
```

For native Android/iOS development builds, use Expo Go or EAS development clients configured in `mobile/app.json` and `mobile/eas.json`.

---

## Testing & Quality Verification

```powershell
# Backend static checks, build, full Vitest suite (clean clone, no .env required) & guard
npm run typecheck --prefix backend
npm run build --prefix backend
npm test --prefix backend
npm run test:guard --prefix backend

# Universal Client (Expo) static typecheck & Android APK preview build
npm run typecheck --prefix mobile
npm run build:apk --prefix mobile
```

> **Verification snapshot (`main`, 2026-12-11) & CI (`.github/workflows/ci.yml`):** `backend` typecheck PASS (0 errors), `backend` build PASS, `backend` Vitest suite PASS on clean clone without `.env` (**12 files / 70 tests**, including Auth, Gemini client thought-token/cooldown mock, AI Interview rubrics, and `test:guard`), `mobile` typecheck PASS (0 errors). See full verification matrix and technical risk register in [docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md](docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md).

---

## Deployment Topology

| Component | Target Platform | Configuration File |
| --- | --- | --- |
| **Web Frontend** | Vercel (static Expo web export) | `mobile/vercel.json` |
| **Mobile Apps (Android / iOS)** | Expo EAS Build | `mobile/eas.json`, `mobile/app.json` |
| **Backend API & WebSocket** | Render Web Service | `render.yaml` |
| **PostgreSQL Database** | Neon Serverless PostgreSQL | `neon.ts`, `DATABASE_URL` |

---

## Spec-Driven Development Index

| Document | Scope | Link |
| --- | --- | --- |
| **Constitution (v2.1.0)** | Engineering principles, platform boundaries, and security rules | [.specify/memory/constitution.md](.specify/memory/constitution.md) |
| **Master Plan** | Cross-feature architecture, dependencies, and release readiness | [MASTER_PLAN.md](MASTER_PLAN.md) |
| **Spec 001** | Mobile Workspace, Local-First Study & Two-Way Sync | [specs/001-bring-workspace-to-mobile/spec.md](specs/001-bring-workspace-to-mobile/spec.md) |
| **Spec 002** | Learning Hub, Onboarding, Heatmap, Lookup, Lessons & SM-2 Flashcards | [specs/002-learning-hub-core-study/spec.md](specs/002-learning-hub-core-study/spec.md) |
| **Spec 003** | Auth (`scrypt`, Google OAuth, RBAC) & KotobaWeb Multiplayer + Arcade Games | [specs/003-kotobaweb-multiplayer-game/spec.md](specs/003-kotobaweb-multiplayer-game/spec.md) |
| **Spec 004** | AI Speaking Interview, YouTube Shadowing (Supadata + 2/day Quota) & Kanji Recognition | [specs/004-ai-speaking-shadowing-kanji/spec.md](specs/004-ai-speaking-shadowing-kanji/spec.md) |
| **Spec 005** | Membership Tiers, KS Coins, Bank-Only SePay VietQR & Admin Portal | [specs/005-membership-billing-admin/spec.md](specs/005-membership-billing-admin/spec.md) |

Each feature directory (`001`–`005`) contains its full Spec Kit suite: `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `contracts/`, `checklists/requirements.md`, `research.md`, `quickstart.md`, and `evidence/implementation-status.md`.

---

## CS2028 Course Deliverables Index (Chuyên đề 4 — AI Product Development)

| Deliverable | Coverage | Link |
| --- | --- | --- |
| **Final Project Report (Markdown)** | Full End-to-End CS2028 Report (Chapters 1–6 / Syllabus Ch. 1–9) | [docs/cs2028/FINAL_REPORT_CS2028.md](docs/cs2028/FINAL_REPORT_CS2028.md) |
| **AI Usage & Prompt Engineering Log** | CLO2 & CLO3 evidence: Context Engineering + 10 real Prompt/Bug Iterations | [docs/cs2028/AI_USAGE_AND_PROMPT_LOG.md](docs/cs2028/AI_USAGE_AND_PROMPT_LOG.md) |
| **Verification, Security & Responsible AI** | CLO1 & CLO3: Test matrix, Hallucination mitigation, Technical Debt & Security Audit | [docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md](docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md) |
| **Team Contribution & Coordination Log** | CLO4: Git history breakdown (232 commits, PR #1–#10) & feature ownership | [docs/cs2028/TEAM_CONTRIBUTION_LOG.md](docs/cs2028/TEAM_CONTRIBUTION_LOG.md) |
| **Presentation Slides & Defense Playbook** | CLO4: 16-slide outline, 5-min Demo script, 12 Q&A + interactive HTML deck | [docs/cs2028/PRESENTATION_SLIDES_AND_DEFENSE.md](docs/cs2028/PRESENTATION_SLIDES_AND_DEFENSE.md) · [slides.html](docs/cs2028/slides.html) |
| **UML & UI Evidence Repository** | CLO3 & CLO4: 46 PlantUML/PNG diagrams + 30 actual UI screenshots in Git | [docs/cs2028/evidence/README.md](docs/cs2028/evidence/README.md) |
| **Automated CI Workflow** | CLO3 & CLO4: GitHub Actions verifying BE/Mobile typecheck, build, 70 tests & `test:guard` | [.github/workflows/ci.yml](.github/workflows/ci.yml) |

### CS2028 Rubric Evidence Checklist (CLO1–CLO4)

Factual self-audit mapped to the CS2028 syllabus and final project rubric (verified on `main`, 2026-12-11):

- **CLO1 — Generative AI Concepts, Limitations, Risks & Responsible AI**
  - [x] Hybrid Deterministic Core (SM-2, LWW Sync, Kuromoji, KanjiCanvas, RBAC/SePay) separated from Generative AI (Gemini, Whisper) to control hallucination and cost.
  - [x] Responsible AI, privacy, security scan (`0` hardcoded API keys/DB URLs, PII removed from repo), and hallucination mitigation documented in [docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md](docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md).
- **CLO2 (30%) — Prompt Engineering & Generative AI Tools in SDLC**
  - [x] 4-layer Context Engineering (`AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `constitution.md` v2.1.0, `PROGRESS.md`, 11 custom skills in `.agents/skills/` including updated Expo `ui-design/SKILL.md`).
  - [x] Multi-layer runtime prompts with role locking, anti-metagaming, STT homophone disambiguation, 5 rubrics (`PREP`/`STAR`/`HORENSO`/`SERVICE`/`MEDICAL`), JSON output mode, thought-token filter, and model waterfall cooldown (`interview.service.ts`, `gemini-client.ts`, `ai-study.service.ts`).
  - [x] Direct AI usage & 10 commit-backed prompt/bug iterations logged in [docs/cs2028/AI_USAGE_AND_PROMPT_LOG.md](docs/cs2028/AI_USAGE_AND_PROMPT_LOG.md).
- **CLO3 (35%) — Requirements, Architecture, Verification & Systematic Improvement**
  - [x] Full requirements & architecture suite: `docs/prd.md`, `MASTER_PLAN.md`, `specs/001`–`005`, 6 ADRs (`docs/adr/0001`–`0006`), `docs/database/schema.sql`, and **46 PlantUML/PNG diagrams** ([docs/cs2028/evidence/README.md](docs/cs2028/evidence/README.md)).
  - [x] Automated verification & GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)): `backend` typecheck (`0` errors), `backend` build PASS, `mobile` typecheck (`0` errors), `backend` Vitest suite PASS on clean clone without `.env` (**12/12 files, 70/70 tests**, including Auth, Gemini mock, Interview rubrics & `test:guard`), plus 12 System/UAT scenarios backed by **30 UI screenshots**.
  - [x] Systematic critique of AI outputs & comprehensive Security / Architecture Risk Register (`RISK-01`–`RISK-08`) documented in [docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md](docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md), with prioritized remediation roadmap for the next maintenance sprint.
- **CLO4 (35%) — Product Delivery, Report, Presentation & Teamwork**
  - [x] Functional cross-platform product (`Web` / `Android` / `iOS`) with production deployment configs (`mobile/vercel.json`, `mobile/eas.json`, `render.yaml`, `neon.ts`).
  - [x] CS2028 Final Report ([docs/cs2028/FINAL_REPORT_CS2028.md](docs/cs2028/FINAL_REPORT_CS2028.md)), 16-slide interactive deck ([docs/cs2028/slides.html](docs/cs2028/slides.html)), 5-minute demo script, 12 defense Q&As, UML/UI evidence archive ([docs/cs2028/evidence/](docs/cs2028/evidence/README.md)), and transparent Git teamwork breakdown across PR #1–#10 ([docs/cs2028/TEAM_CONTRIBUTION_LOG.md](docs/cs2028/TEAM_CONTRIBUTION_LOG.md)).

---

## License

Released under the [MIT License](LICENSE).
