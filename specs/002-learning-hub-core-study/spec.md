# Feature Specification: Kanji Nest Learning Hub & Core Study Experience

**Feature Branch**: `002-learning-hub-core-study`

**Created**: 2026-11-23

**Status**: Completed

**Input**: Deliver the core Kanji Nest Japanese learning workspace across web, Android, and iOS—covering 3-step onboarding, the personalized Home dashboard with study timer and 52-week activity heatmap, dictionary lookup with Japanese tokenization, structured JLPT lessons, flashcard decks with SM-2 spaced repetition, grammar and reading practice, and learner profile settings.

**Reference Artifacts**: [Implementation Plan](plan.md) · [Data Model](data-model.md) · [UI Design System](ui-design-system.md) · [Tasks](tasks.md)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Complete onboarding and track daily study on the Home dashboard (Priority: P1)

A learner launches Kanji Nest for the first time, completes a 3-step onboarding flow (JLPT level, primary goal, and daily study goal), and lands on the Home dashboard inside a responsive 5-tab navigation shell. The dashboard tracks active study time in real time, renders a 52-week activity heatmap with streaks, surfaces due flashcards, and offers a 5-question daily challenge.

**Why this priority**: Onboarding, the 5-tab navigation shell, and the study tracker form the structural backbone of the entire application across web and mobile viewports.

**Independent Test**: Clear local storage, open the app, finish `/onboarding` across all three steps, navigate to `/(tabs)/app`, trigger meaningful study actions, and verify the daily progress bar increments, the 52-week heatmap updates for the current date, and all 5 bottom/sidebar navigation tabs switch cleanly.

**Acceptance Scenarios**:

1. **Given** a first-time learner with no completed onboarding timestamp, **When** they open the app and select a JLPT level (`BEGINNER`, `N5`–`N1`), primary goal, and daily target (`5`–`60` minutes), **Then** preferences persist locally and sync to the server profile, redirecting the learner to `/(tabs)/app`.
2. **Given** an active learner on the Home dashboard, **When** they interact with study screens or complete actions, **Then** the study tracker records active intervals (`use-study-tracker.ts`) via heartbeats and updates the daily progress bar, current streak, and 52-week heatmap without inflating idle time.
3. **Given** a learner launching the 5-question Daily Challenge, **When** they complete all 5 vocabulary/kanji prompts, **Then** their score is graded immediately and eligible daily challenge rewards can be claimed.

---

### User Story 2 - Look up Japanese vocabulary, kanji, and tokenized sentences (Priority: P1)

A learner searches for words in kanji, kana, romaji, or Vietnamese meaning from the Home quick-search bar or the Lookup tab, inspects full dictionary entries (readings, Sino-Vietnamese/Han-Viet, JLPT tags, senses, and examples), and views stroke/compound breakdowns for kanji.

**Why this priority**: Fast vocabulary and kanji lookup is essential during reading, lesson review, and self-study.

**Independent Test**: Navigate to `/(tabs)/lookup`, submit a query in Japanese (`食べる`), kana (`たべる`), or Vietnamese, and verify matching dictionary entries, Kuromoji-tokenized breakdown where applicable, and lookup history persistence.

**Acceptance Scenarios**:

1. **Given** a learner on `/(tabs)/lookup` or the Home search bar, **When** they enter a Japanese word, kana reading, or Vietnamese keyword, **Then** `GET /api/dictionary/search?q=...` returns ranked vocabulary and kanji entries with readings, Han-Viet meanings, and examples.
2. **Given** an authenticated learner performing lookups, **When** searches complete, **Then** recent lookup history is preserved for quick re-access and empty/no-match queries render a clear empty state.

---

### User Story 3 - Study structured JLPT lessons and save decks to flashcards (Priority: P1)

A learner browses curated JLPT lessons grouped by level (`N5`–`N1`) and category, opens a lesson detail view to study its vocabulary items and downloadable study materials, and saves the lesson directly into their personal flashcard decks.

**Why this priority**: Curated JLPT lessons give learners structured progression before they build custom decks.

**Independent Test**: Open `/(tabs)/lessons`, filter by JLPT level, open `/lessons/[id]`, inspect vocabulary items and materials, and trigger "Save to Flashcards" to confirm a corresponding deck appears in `/flashcards`.

**Acceptance Scenarios**:

1. **Given** the lessons catalog on `/(tabs)/lessons`, **When** the learner filters by JLPT level or searches by title, **Then** `GET /api/lessons` renders matching lessons with vocabulary counts and level badges.
2. **Given** a lesson detail screen `/lessons/[id]`, **When** the learner inspects items or downloads attached materials (`GET /api/lessons/materials/:materialId/file`), **Then** content loads cleanly and `POST /api/lessons/:id/save-flashcards` creates or links a personal flashcard deck.

---

### User Story 4 - Create flashcard decks and study with SM-2 spaced repetition (Priority: P1)

A learner manages custom or saved flashcard decks, creates new cards manually or via AI extraction, and reviews due cards using an Anki-style SM-2 spaced repetition session or a flashcard quiz.

**Why this priority**: Flashcard SRS is the core retention engine of Kanji Nest and must remain deterministic and consistent across devices.

**Independent Test**: Open `/flashcards/new`, create a deck with 3 cards, open `/flashcards/sessions/[uuid]`, rate cards across `Again`/`Hard`/`Good`/`Easy`, and verify next review intervals, repetitions, and ease factors update according to SM-2 rules.

**Acceptance Scenarios**:

1. **Given** a learner on `/flashcards`, **When** they create a new deck via `/flashcards/new` or extract cards from text/image via `AiFlashcardModal.tsx`, **Then** the deck and cards persist and appear in the deck list with due counts.
2. **Given** an active review session at `/flashcards/sessions/[uuid]`, **When** the learner flips a card, plays pronunciation audio, and submits a rating (`1`–`4`), **Then** `srs.service.ts` / `quizlet-srs.ts` recalculates `interval`, `repetition`, `easeFactor`, and `nextReview` deterministically.
3. **Given** a learner choosing quiz mode from a deck (`/practice/flashcard-quiz`), **When** they answer multiple-choice or typing prompts, **Then** accuracy and review outcomes are recorded at session end.

---

### User Story 5 - Practice grammar, reading, and manage learning preferences (Priority: P2)

A learner accesses the Practice Hub (`/(tabs)/practice`) to study JLPT grammar catalogs and AI-assisted reading passages with SRS vocabulary reinforcement, and configures their learning profile, theme, and daily targets in `/(tabs)/profile` and `/profile/learning`.

**Why this priority**: Grammar, reading comprehension, and customizable study targets round out the four-skill learning loop.

**Independent Test**: Navigate to `/(tabs)/practice`, open `/practice/grammar` and `/practice/reading`, verify grammar points and reading generation/SRS completion, then open `/profile/learning` to update daily goal minutes and confirm the Home progress ring reflects the new target.

**Acceptance Scenarios**:

1. **Given** a learner on `/practice/grammar`, **When** they browse by JLPT level (`GET /api/grammar`, `GET /api/grammar/summary`), **Then** grammar patterns, explanations, and examples load cleanly.
2. **Given** a learner on `/practice/reading`, **When** they request a passage by JLPT level and genre (`POST /api/ai/reading`), **Then** an interactive Japanese passage with vocabulary highlights is displayed and marking words reviewed updates SRS state.
3. **Given** a learner on `/profile/learning`, **When** they update their JLPT target or daily study minutes, **Then** changes persist via `profile-store.ts` and `PUT /api/auth/study-state` and immediately reflect on the Home dashboard.

### Edge Cases

- Reaching `/app` before onboarding is complete redirects cleanly to `/onboarding` without losing partial profile edits.
- Study tracker heartbeats ignore backgrounded or idle tabs (`elapsedSeconds` capped at `60` per heartbeat) so daily goals reflect active study.
- Empty flashcard decks, zero search results in dictionary lookup, and missing lesson materials display actionable empty or error states rather than blank views.
- Switching between compact mobile bottom dock (`FloatingBottomDock.tsx`) and desktop sidebar (`DesktopSidebar.tsx`) preserves active route state and keyboard focus.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST guide new learners through a 3-step onboarding flow (`/onboarding`) capturing JLPT level, primary goal, and daily study target before entering `/(tabs)/app`.
- **FR-002**: The navigation shell (`AppShell.tsx`, `(tabs)/_layout.tsx`) MUST expose five primary tabs (`Home`, `Lookup`, `Lessons`, `Practice`, `Profile`) adapting between desktop sidebar and mobile floating dock.
- **FR-003**: The study tracker (`use-study-tracker.ts`, `POST /api/membership/heartbeat`) MUST accumulate active study seconds, update the daily goal progress bar, and render a 52-week heatmap with current and longest streak calculations.
- **FR-004**: The Daily Challenge (`daily-challenge.ts`) MUST serve 5 deterministic or level-matched questions per day and allow claiming completion rewards.
- **FR-005**: Dictionary lookup (`GET /api/dictionary/search`) MUST support Japanese kanji/kana, romaji, and Vietnamese queries, powered by Kuromoji tokenization (`tokenizer.service.ts`) and curated vocabulary/kanji records.
- **FR-006**: Curated lessons (`GET /api/lessons`, `GET /api/lessons/:id`, `GET /api/lessons/materials/:materialId/file`) MUST support filtering, material downloads, and one-click saving to personal flashcard decks (`POST /api/lessons/:id/save-flashcards`).
- **FR-007**: Flashcard management (`/flashcards`, `/flashcards/new`, `/flashcards/sessions/[uuid]`, `flashcard.routes.ts`) MUST support CRUD on decks/cards, AI card extraction (`POST /api/ai/flashcards/extract`), and SM-2 spaced repetition scheduling (`srs.service.ts`).
- **FR-008**: Practice modules MUST include JLPT Grammar (`/practice/grammar`, `grammar.routes.ts`) and AI Reading (`/practice/reading`, `POST /api/ai/reading`, `POST /api/ai/reading/complete-srs`).
- **FR-009**: Profile and learning preferences (`/(tabs)/profile`, `/profile/learning`) MUST persist locally and synchronize with `GET/PUT /api/auth/study-state`.

### Key Entities

- **User Learning Profile**: `displayName`, `jlptLevel`, `primaryGoal`, `dailyGoalMinutes`, and `onboardingCompletedAt`.
- **Daily Study Log**: `studyDate`, `goalSeconds`, `activeSeconds`, `intervals`, `timezone`, and `completed` flag for heatmap and streak tracking.
- **Dictionary & Kanji Entry**: `kanji`, `kanaReadings`, `hanViet`, `jlptLevel`, `senses`, `examples`, stroke counts, and radicals.
- **Lesson & Lesson Material**: `id`, `title`, `jlptLevel`, `posCategory`, `sourceSeries`, `vocabCount`, `items`, and attached files/links.
- **Flashcard Deck & Card**: `LocalFolder` / `flashcard_decks` and `LocalVocabulary` / `flashcard_cards` with SM-2 `srsInterval`, `srsRepetition`, `srsEaseFactor`, `srsNextReview`, `updatedAt`, and `deletedAt`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new learner completes `/onboarding` in under 30 seconds and lands directly on `/(tabs)/app` with personalized targets active.
- **SC-002**: Switching between all 5 tabs (`app`, `lookup`, `lessons`, `practice`, `profile`) renders without layout overflow on both mobile (`390px`) and desktop (`1280px`) viewports.
- **SC-003**: Dictionary queries return structured vocabulary/kanji results with readings and meanings in a single round-trip, and empty queries display a guided prompt.
- **SC-004**: SM-2 flashcard ratings (`1`–`4`) produce deterministic `srsInterval`, `srsRepetition`, `srsEaseFactor`, and `srsNextReview` values matching `packages/core/src/srs/` unit tests.
- **SC-005**: Saving a JLPT lesson to flashcards creates a deck whose card count matches the lesson vocabulary count, and study progress survives app restarts.
