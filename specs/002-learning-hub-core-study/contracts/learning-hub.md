# Learning Hub Contracts (`002-learning-hub-core-study`)

## Onboarding and Study-State Boundary

- First-time launch checks `profile-store.ts` for `onboarding_completed_at`. Incomplete profiles redirect to `/onboarding` before entering `/(tabs)/app`.
- Study preferences (`jlpt_level`, `primary_goal`, `daily_goal_minutes`) persist locally first and synchronize through `GET /api/auth/study-state` and `PUT /api/auth/study-state`.
- Active study tracking (`use-study-tracker.ts`) sends bounded `POST /api/membership/heartbeat` intervals (`elapsedSeconds <= 60`, `meaningfulActions`) and updates the 52-week heatmap and daily progress bar.

## Dictionary, Lessons, and Flashcard SRS Boundary

- `GET /api/dictionary/search?q=<query>` accepts kanji, kana, romaji, and Vietnamese queries, returning ranked vocabulary and kanji entries plus Kuromoji morphological tokens (`tokenizer.service.ts`).
- `GET /api/lessons`, `GET /api/lessons/:id`, `GET /api/lessons/materials/:materialId/file`, and `POST /api/lessons/:id/save-flashcards` serve curated JLPT lessons and materialize personal flashcard decks without duplicating cards on repeat saves.
- `flashcard.routes.ts` and `srs.service.ts` apply deterministic SM-2 scheduling across ratings `1`–`4` (`Again`, `Hard`, `Good`, `Easy`) matching `packages/core/src/srs/`.

## Grammar and AI Reading Boundary

- `GET /api/grammar` and `GET /api/grammar/summary` serve structured JLPT grammar points filtered by level.
- `POST /api/ai/reading` and `POST /api/ai/reading/complete-srs` generate level-appropriate Japanese reading passages with Zod-validated payloads (`level`, `genre`, optional `folderId`) and mark practiced vocabulary as reviewed.
