# Tasks: AI Speaking Interview, Shadowing & Kanji Recognition

Use the [spec](spec.md) and [plan](plan.md). All paths are relative to the repository root.

## Phase 1: Setup & Shared AI / Media Infrastructure

- [X] T001 Configure Gemini client, Whisper transcription, and TTS synthesis services in `backend/src/services/gemini-client.ts`, `backend/src/services/whisper.service.ts`, `backend/src/services/tts.service.ts`, and `backend/src/routes/tts.routes.ts`.
- [X] T002 Seed curated shadowing videos in `backend/src/seeds/shadowing-seed.data.ts` and configure transcript cache schema in PostgreSQL.

## Phase 2: US1 — AI Speaking & Interview Roleplay (P1)

- [X] T003 [US1] Implement multi-stage Japanese interview engine, CV parsing, and audio transcription endpoints in `backend/src/services/interview.service.ts` and `backend/src/routes/interview.routes.ts`.
- [X] T004 [US1] Build speaking scenario selector, interactive 3D/scene room, microphone hook, and prop modals in `mobile/app/practice/speaking/index.tsx`, `mobile/app/practice/speaking/room.tsx`, and `mobile/src/features/interview/`.
- [X] T005 [US1] Enforce deterministic teardown of AI TTS audio, microphone recording streams, and pending timers on tab or route switch in `mobile/app/practice/speaking/room.tsx` and `mobile/src/features/interview/use-japanese-mic.ts`.

## Phase 3: US2 — Shadowing Practice & Supadata Transcript Pipeline (P1)

- [X] T006 [US2] Integrate Supadata Transcript API with fallback and Neon PostgreSQL caching for transcripts and batch translations in `backend/src/services/transcript.service.ts`, `backend/src/controllers/transcript.controller.ts`, and `backend/src/routes/transcript.routes.ts`.
- [X] T007 [US2] Implement curated catalog, user video library, and server-side 2/day free custom-link quota enforcement in `backend/src/services/shadowing.service.ts`, `backend/src/controllers/shadowing.controller.ts`, and `backend/src/routes/shadowing.routes.ts`.
- [X] T008 [US2] Build universal Shadowing Player, synchronized transcript list, token word-detail lookup modal, and daily quota banner in `mobile/app/practice/listening/index.tsx` and `mobile/src/features/shadowing/`.

## Phase 4: US3 — Kanji Handwriting Recognition & AI Writing (P2)

- [X] T009 [P] [US3] Implement stroke-based kanji recognition in `backend/src/services/kanji-recognizer.service.ts`, `backend/src/services/kanji.service.ts`, and `backend/src/routes/kanji.routes.ts`.
- [X] T010 [P] [US3] Build cross-platform handwriting canvas modal and writing practice screen with AI grading in `mobile/src/features/handwriting/HandwritingModal.tsx`, `HandwritingModal.web.tsx`, `mobile/app/practice/writing/index.tsx`, and `backend/src/routes/ai-study.routes.ts`.
