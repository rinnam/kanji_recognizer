# Implementation Plan: Kanji Nest Learning Hub & Core Study Experience

**Branch**: `002-learning-hub-core-study` | **Date**: 2026-11-23 | **Spec**: [Learning Hub Spec](spec.md)

## Summary

Implement the full Kanji Nest learning hub inside the universal Expo app (`mobile/`) backed by the Fastify + Kysely + PostgreSQL API (`backend/`) and shared core engines (`packages/core/`, `packages/contracts/`). The architecture delivers 3-step onboarding, a responsive 5-tab navigation shell, real-time study tracking and 52-week heatmap, Japanese dictionary search with Kuromoji tokenization, structured JLPT lessons, SM-2 flashcard decks, grammar/reading practice, and synced learner preferences.

## Technical Context

- **Client**: Expo / React Native universal application (`mobile/app/`, `mobile/src/`) with TypeScript 6.0.3, responsive `AppShell` (`DesktopSidebar` + `FloatingBottomDock`), and `nihongo-theme.ts` tokens.
- **Shared Logic**: `packages/contracts/` for DTOs/enums and `packages/core/` for deterministic SM-2 SRS scheduling, vocabulary filtering, quiz grading, and LWW sync merge.
- **Backend**: Fastify 5.12.5, Kysely 0.29.6, PostgreSQL 18.4, Zod 4.6.5 validation, Kuromoji Japanese morphological tokenizer (`tokenizer.service.ts`), and Gemini AI integration (`gemini-client.ts`, `ai-study.service.ts`).
- **Persistence**: Local device storage for offline study preferences/cards plus PostgreSQL tables (`folders`, `vocabularies`, `lessons`, `lesson_items`, `grammar_points`, `study_state`, `daily_study_logs`).

## Constitution Check

| Gate | Status | Implementation Verification |
| --- | --- | --- |
| One interface | Passed | Unified `AppShell.tsx` adapts cleanly between `DesktopSidebar.tsx` and `FloatingBottomDock.tsx` across web, Android, and iOS. |
| Thin adapters | Passed | Storage, audio (`speak-japanese.ts`), and haptics (`haptics.ts`) live behind `mobile/src/utils/`; SM-2 and grading use `packages/core/`. |
| Local-first and sync | Passed | Local folder/card/profile stores survive restarts and reconcile via `updated_at` LWW and `deleted_at` tombstones. |
| Recoverable data | Passed | `LocalFolder` and `LocalVocabulary` schemas remain intact across lessons, flashcards, and sync routes. |
| Parity evidence | Passed | Verified all 5 tabs, onboarding, flashcard sessions, and practice screens with explicit loading, empty, error, and success states. |
| Server-enforced boundaries | Passed | AI reading/flashcard extraction and study-state endpoints validate schemas via Zod and enforce quotas on the backend. |

## Project Structure

### Documentation (this feature)

- [Feature Specification](spec.md)
- [Data Model](data-model.md)
- [UI Design System](ui-design-system.md)
- [Task Breakdown](tasks.md)

### Source Code (repository root)

- `mobile/app/onboarding.tsx`, `mobile/app/index.tsx`: Entry redirect and 3-step onboarding flow.
- `mobile/app/(tabs)/_layout.tsx`, `app.tsx`, `lookup.tsx`, `lessons.tsx`, `practice.tsx`, `profile.tsx`: 5-tab navigation shell and primary workspace screens.
- `mobile/app/lessons/[id].tsx`: Lesson detail, material download, and save-to-flashcards flow.
- `mobile/app/flashcards/index.tsx`, `new.tsx`, `sessions/[uuid].tsx`: Deck management, deck creation, and SM-2 study session runner.
- `mobile/app/practice/grammar/index.tsx`, `reading/index.tsx`, `flashcard-quiz.tsx`: Grammar catalog, AI reading practice, and flashcard quiz.
- `mobile/app/profile/learning.tsx`: JLPT target and daily study goal settings.
- `mobile/src/features/study-tracker/`, `daily-challenge/`, `lessons/`, `grammar/`, `flashcards/`, `profile/`: Feature state, API clients, and components.
- `backend/src/routes/dictionary.routes.ts`, `lesson.routes.ts`, `flashcard.routes.ts`, `grammar.routes.ts`, `ai-study.routes.ts`, `sync.routes.ts`: HTTP API endpoints.
- `backend/src/services/dictionary.service.ts`, `tokenizer.service.ts`, `lesson.service.ts`, `flashcard-deck.service.ts`, `flashcard.service.ts`, `srs.service.ts`, `grammar.service.ts`, `ai-study.service.ts`, `study-state.service.ts`: Domain business logic.
