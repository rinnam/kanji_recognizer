<!--
Sync Impact Report
Version change: 2.0.0 to 2.1.0.
Principles added: VI. Security, Quotas, and Server-Enforced Boundaries.
Project Boundaries: updated to reflect the active Expo universal app (mobile/), shared packages (packages/), and Fastify + Kysely + PostgreSQL backend (backend/).
Ratification: confirmed 2026-11-23.
-->
# Kanji Nest Constitution

## Core Principles

### I. One Shared Interface Across Platforms

The existing workspace in `frontend/` and the unified Expo universal application in `mobile/` MUST provide a consistent visual and behavioral experience across browser, Android, and iOS. Reusable domain logic, contracts, and design tokens MUST reside in shared packages (`packages/contracts/`, `packages/core/`, `mobile/src/theme/`) before screens are extended. Compact mobile layouts MUST adapt cleanly across responsive breakpoints without hiding essential study actions. Any intentional divergence across platforms MUST be documented in the relevant feature spec.

### II. Thin Platform Adapters

Platform shells MUST expose device capabilities through typed adapters when behavior differs across targets. Local storage, file selection, audio recording, speech playback, haptic feedback, and canvas input are examples. Feature screens MUST execute the same study, SRS scheduling, grading, and game rules on every target. A platform wrapper MUST NOT implement a duplicate scheduler, quiz grader, quota counter, or import parser. This keeps a learner's study outcomes consistent regardless of the device used.

### III. Local-First Study and Reliable Sync

Learners MUST be able to access locally saved vocabulary folders, cards, study preferences, and review progress while the backend is unreachable. A confirmed local save MUST survive an app restart. Synced records MUST preserve Last-Write-Wins rules, update timestamps (`updated_at`), and deletion tombstones (`deleted_at`) defined in [ADR 0001](../../docs/adr/0001-two-way-smart-merge.md). Reconnecting MUST reconcile pending local revisions without duplicating records or silently reviving deleted items.

### IV. Recoverable User Data

Storage and schema changes MUST preserve the field names of `LocalFolder` and `LocalVocabulary`, record identifiers, folder memberships, SM-2 review schedules, and pending work. Before any migration replaces or backfills user data, the operator MUST verify a backup and rehearse restoration on an isolated copy. Seed scripts (`backend/src/scripts/seed-*.ts`) MUST execute idempotently and target only designated development or test records.

### V. Evidence of Parity

Each feature workflow MUST have verifiable acceptance checks covering its core user scenarios across supported targets (web, Android, and iOS where applicable). Checks MUST validate layout consistency, keyboard navigation on web, touch interaction on mobile, and explicit loading, empty, error, and success states. Any target lacking runtime verification MUST be recorded as unverified in its feature checklist or evidence log.

### VI. Security, Quotas, and Server-Enforced Boundaries

Authentication, authorization, membership tiers, daily feature quotas, and payment webhooks MUST be enforced on the server, never solely on the client. Passwords MUST be hashed with per-user salts (`scrypt`), JWT tokens MUST guard protected user routes, and administrative endpoints MUST enforce role checks via dedicated guards (`backend/src/utils/admin-guard.ts`) with audit logging. Daily usage limits (such as AI speaking turns, AI writing/reading jobs, and free custom shadowing links) and SePay VietQR payment confirmations MUST execute idempotently and never expose database or API secrets in client bundles.

## Project Boundaries

All clients MUST communicate with the backend exclusively through its Fastify HTTP and WebSocket API boundaries (`backend/src/routes/`). Client code in `mobile/app/` and `mobile/src/` MUST respect layered/FSD boundaries and consume shared types and core engines from `packages/contracts/` and `packages/core/`. Backend requests MUST flow through routes and controllers (`backend/src/controllers/`) into services (`backend/src/services/`) and repositories (`backend/src/repositories/`) backed by Kysely and PostgreSQL (`backend/src/config/database.ts`). Database credentials and third-party API keys (`GEMINI_API_KEY`, `SUPADATA_API_KEY`, `SEPAY_WEBHOOK_API_KEY`, `JWT_SECRET`) MUST stay strictly on the server. The [Expo decision](../../docs/adr/0006-expo-universal-workspace.md) documents the universal client architecture.

## Delivery and Review

Feature specs MUST capture user scenarios with priorities, independent tests, edge cases, functional requirements, key entities, and measurable success criteria. Implementation plans MUST identify technical context, constitution gates, and concrete file paths across `mobile/`, `packages/`, and `backend/`. Task breakdowns MUST group work into Setup, Foundational, and User Story phases with verifiable deliverables. Changes to SRS scheduling, quiz grading, sync merge, quota enforcement, or billing webhooks MUST include deterministic tests. All Spec Kit artifacts (`spec.md`, `plan.md`, `tasks.md`, `data-model.md`) MUST use English and UTF-8 without a BOM. Japanese learning content MUST be preserved verbatim unless translation or romanization is explicitly requested.

## Governance

The project owner MUST approve constitutional amendments. Each proposal MUST state the reason, affected principles, and impact on active feature specs. Reviews MUST verify compliance with all applicable principles. Incompatible changes to principles require a major version increment, added or expanded obligations a minor increment, and wording clarifications a patch increment. Each adopted amendment MUST update the version and amendment date below.

**Version**: 2.1.0 | **Ratified**: 2026-11-23 | **Last Amended**: 2026-11-23
