# Implementation Plan: Authentication, RBAC & Real-Time Multiplayer Vocabulary Games

**Branch**: `003-kotobaweb-multiplayer-game` | **Date**: 2026-11-23 | **Spec**: [Auth & Multiplayer Games Spec](spec.md)

## Summary

Implement multi-user authentication (salted `scrypt` email/password, Google OAuth with web redirect handling, JWT tokens, and RBAC) alongside KotobaWeb-inspired real-time WebSocket multiplayer rooms and single-player arcade modes (Shiba Boss Raid and Sushi Match) across the Expo client (`mobile/`) and Fastify backend (`backend/`).

## Technical Context

- **Authentication**: Custom salted `scrypt` password hashing, JWT signing/verification, Google ID token/OAuth verification (`auth.service.ts`), and `auth-store.ts` client session persistence.
- **Real-Time Transport**: `@fastify/websocket` registered in `backend/src/server.ts`, stateful room coordinator in `game-room.service.ts`, and WebSocket client room UI in `mobile/app/games/[roomCode].tsx`.
- **Client Game Modules**: `mobile/app/games/` (`index.tsx`, `create.tsx`, `[roomCode].tsx`, `bot.tsx`, `sushi.tsx`) sharing `GameDeckSelector.tsx`, `use-game-vocab.ts`, and `AntiAfkPromptModal.tsx`.
- **Data Migration**: `backend/src/scripts/migrate-user1.ts` assigns legacy unowned records to the default user idempotently.

## Constitution Check

| Gate | Status | Implementation Verification |
| --- | --- | --- |
| One interface | Passed | Lobby, room creation, live match scoreboard, and arcade modes share responsive layouts across web and mobile. |
| Thin adapters | Passed | Audio playback and haptics remain isolated in `mobile/src/utils/`; room scoring runs authoritatively on the server. |
| Local-first and sync | Passed | Authenticated `userId` scopes personal folders/decks and sync state cleanly without breaking local storage. |
| Recoverable data | Passed | Legacy owner migration preserves all existing `folders`, `vocabularies`, and `listening_videos` IDs and fields. |
| Parity evidence | Passed | Tested login, Google OAuth web redirect, room creation, multi-client WebSocket play, and Shiba Boss Raid answer behavior. |
| Server-enforced boundaries | Passed | Passwords hashed with `scrypt`; JWT and `admin-guard.ts` enforced on server; room state transitions validated server-side. |

## Project Structure

### Documentation (this feature)

- [Feature Specification](spec.md)
- [Task Breakdown](tasks.md)

### Source Code (repository root)

- `mobile/app/login.tsx`, `mobile/app/register.tsx`: Email/password and Google OAuth authentication screens.
- `mobile/src/features/auth/auth-store.ts`: Client token, user profile, and role session management.
- `mobile/app/games/index.tsx`, `create.tsx`, `[roomCode].tsx`: Multiplayer lobby, multi-deck room configurator, and WebSocket arena.
- `mobile/app/games/bot.tsx`, `sushi.tsx`: Single-player Shiba Boss Raid and Sushi Conveyor Belt modes.
- `mobile/src/features/games/use-game-vocab.ts`, `mobile/src/components/GameDeckSelector.tsx`, `AntiAfkPromptModal.tsx`: Shared deck loader, selector, and AFK guard.
- `backend/src/routes/auth.routes.ts`, `backend/src/controllers/auth.controller.ts`, `backend/src/services/auth.service.ts`: Authentication & study-state API.
- `backend/src/routes/game.routes.ts`, `backend/src/services/game-room.service.ts`: Deck catalog, room lifecycle, and WebSocket match engine.
- `backend/src/scripts/migrate-user1.ts`: Idempotent legacy data ownership migration script.
