# Tasks: Kanji Nest Learning Hub & Core Study Experience

Use the [spec](spec.md), [plan](plan.md), [data model](data-model.md), and [UI design system](ui-design-system.md). All paths are relative to the repository root.

## Phase 1: Setup & Design System

- [X] T001 Configure universal Expo routing, shared theme tokens (`mobile/src/theme/nihongo-theme.ts`), and responsive `AppShell` (`mobile/src/components/AppShell.tsx`, `DesktopSidebar.tsx`, `FloatingBottomDock.tsx`, `TopHeader.tsx`).
- [X] T002 Wire shared DTO contracts and deterministic SRS/grading/merge engines in `packages/contracts/src/` and `packages/core/src/`.

## Phase 2: Foundational Navigation & Study State

- [X] T003 [P] Implement 5-tab layout in `mobile/app/(tabs)/_layout.tsx` (`app`, `lookup`, `lessons`, `practice`, `profile`) and entry redirect in `mobile/app/index.tsx`.
- [X] T004 [P] Implement study-state persistence and sync endpoints in `backend/src/services/study-state.service.ts` and `backend/src/routes/auth.routes.ts` (`GET/PUT /api/auth/study-state`).

## Phase 3: US1 — Onboarding & Home Dashboard (P1)

- [X] T005 [US1] Implement 3-step onboarding flow (`JLPT level` -> `Primary goal` -> `Daily target`) in `mobile/app/onboarding.tsx` backed by `mobile/src/features/profile/profile-store.ts`.
- [X] T006 [US1] Implement Home dashboard in `mobile/app/(tabs)/app.tsx` with personalized greeting, `ShibaAvatar`, quick lookup bar, daily goal progress ring, 52-week heatmap, due flashcards card, and 4-skill grid.
- [X] T007 [US1] Implement active study heartbeat tracker in `mobile/src/features/study-tracker/use-study-tracker.ts` and 5-question daily challenge in `mobile/src/features/daily-challenge/daily-challenge.ts`.

## Phase 4: US2 — Dictionary Lookup & Japanese Tokenization (P1)

- [X] T008 [US2] Implement Kuromoji morphological tokenizer and dictionary search service in `backend/src/services/tokenizer.service.ts`, `backend/src/services/dictionary.service.ts`, and `backend/src/routes/dictionary.routes.ts`.
- [X] T009 [US2] Build Lookup screen in `mobile/app/(tabs)/lookup.tsx` supporting Japanese/kana/romaji/Vietnamese search, kanji details, and lookup history.

## Phase 5: US3 — Curated JLPT Lessons (P1)

- [X] T010 [US3] Implement lesson catalog, detail retrieval, material file download, and save-to-flashcards endpoints in `backend/src/services/lesson.service.ts`, `backend/src/controllers/lesson.controller.ts`, and `backend/src/routes/lesson.routes.ts`.
- [X] T011 [US3] Implement lessons catalog and detail screens in `mobile/app/(tabs)/lessons.tsx`, `mobile/app/lessons/[id].tsx`, and `mobile/src/features/lessons/lessons-api.ts`.

## Phase 6: US4 — Flashcard Decks & SM-2 Spaced Repetition (P1)

- [X] T012 [US4] Implement deck and SM-2 card review services in `backend/src/services/flashcard-deck.service.ts`, `backend/src/services/flashcard.service.ts`, `backend/src/services/srs.service.ts`, and `backend/src/routes/flashcard.routes.ts`.
- [X] T013 [US4] Implement flashcard deck list, creation, AI extraction modal, SM-2 session runner, and flashcard quiz in `mobile/app/flashcards/index.tsx`, `mobile/app/flashcards/new.tsx`, `mobile/app/flashcards/sessions/[uuid].tsx`, `mobile/app/practice/flashcard-quiz.tsx`, `mobile/src/features/flashcards/quizlet-srs.ts`, and `AiFlashcardModal.tsx`.

## Phase 7: US5 — Grammar, Reading & Learning Profile (P2)

- [X] T014 [US5] Implement JLPT grammar catalog API and screens in `backend/src/services/grammar.service.ts`, `backend/src/routes/grammar.routes.ts`, `mobile/app/practice/grammar/index.tsx`, and `mobile/src/features/grammar/grammar-api.ts`.
- [X] T015 [US5] Implement AI reading generation and SRS reinforcement in `backend/src/services/ai-study.service.ts`, `backend/src/routes/ai-study.routes.ts`, and `mobile/app/practice/reading/index.tsx`.
- [X] T016 [US5] Implement Practice Hub and Profile/Learning Preferences screens in `mobile/app/(tabs)/practice.tsx`, `mobile/app/(tabs)/profile.tsx`, and `mobile/app/profile/learning.tsx`.
