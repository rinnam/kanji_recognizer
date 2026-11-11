# Tasks: Authentication, RBAC & Real-Time Multiplayer Vocabulary Games

Use the [spec](spec.md) and [plan](plan.md). All paths are relative to the repository root.

## Phase 1: Setup & Legacy Ownership Migration

- [X] T001 Register `@fastify/websocket` in `backend/src/server.ts` and verify CORS/origin rules for web and Expo clients.
- [X] T002 Implement idempotent legacy data migration in `backend/src/scripts/migrate-user1.ts` to assign unowned records to the default user account.

## Phase 2: US1 — Authentication, Google OAuth & RBAC (P1)

- [X] T003 [P] [US1] Implement `scrypt` salted password hashing, JWT token issuance/verification, Google login verification, and role checks (`user` / `admin`) in `backend/src/services/auth.service.ts`.
- [X] T004 [P] [US1] Expose `/api/auth/register`, `/api/auth/login`, `/api/auth/google`, `/api/auth/admin/login`, and `/api/auth/me` in `backend/src/controllers/auth.controller.ts` and `backend/src/routes/auth.routes.ts`.
- [X] T005 [US1] Build login, registration, Google OAuth web redirect handling, and client auth store in `mobile/app/login.tsx`, `mobile/app/register.tsx`, and `mobile/src/features/auth/auth-store.ts`.

## Phase 3: US2 — KotobaWeb Real-Time Multiplayer Rooms (P1)

- [X] T006 [US2] Implement deck aggregation (JLPT `N5`–`N1`, Kana, user folders), room creation, public room listing, and WebSocket match engine in `backend/src/services/game-room.service.ts` and `backend/src/routes/game.routes.ts`.
- [X] T007 [US2] Build Games Lobby and Multi-Deck Room Creator in `mobile/app/games/index.tsx`, `mobile/app/games/create.tsx`, and `mobile/src/components/GameDeckSelector.tsx`.
- [X] T008 [US2] Build real-time WebSocket match room UI with live scores, answer input, round feedback, and AFK prompt in `mobile/app/games/[roomCode].tsx` and `mobile/src/components/AntiAfkPromptModal.tsx`.

## Phase 4: US3 — Single-Player Arcade Modes (P2)

- [X] T009 [P] [US3] Implement shared game vocabulary loader in `mobile/src/features/games/use-game-vocab.ts`.
- [X] T010 [P] [US3] Build Shiba Boss Raid bot battle in `mobile/app/games/bot.tsx` with manual pronunciation triggers and no automatic TTS playback on answer clicks.
- [X] T011 [P] [US3] Build Sushi Conveyor Belt matching game in `mobile/app/games/sushi.tsx` with score tracking and daily reward claim integration.
