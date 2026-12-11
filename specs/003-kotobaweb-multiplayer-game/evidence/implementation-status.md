# Implementation Status: Spec 003 — Auth, RBAC & Real-Time Multiplayer Games

- **T001–T002 (WebSocket & Legacy Migration)**: Completed. `@fastify/websocket` is registered in `backend/src/server.ts`, and `backend/src/scripts/migrate-user1.ts` assigns legacy records idempotently.
- **T003–T005 (US1 — Auth, Google OAuth & RBAC)**: Completed. `scrypt` salted password hashing, JWT issuance/verification, Google login (`auth.service.ts`, `auth.routes.ts`), web OAuth redirect handling, and `mobile/app/login.tsx`, `register.tsx`, `auth-store.ts` are implemented.
- **T006–T008 (US2 — KotobaWeb Multiplayer Rooms)**: Completed. Multi-deck aggregation (`JLPT`, `Kana`, personal folders), room creation, public room lobby, WebSocket arena (`game-room.service.ts`, `game.routes.ts`), `GameDeckSelector.tsx`, `AntiAfkPromptModal.tsx`, and `mobile/app/games/` screens are implemented.
- **T009–T011 (US3 — Single-Player Arcade Modes)**: Completed. `use-game-vocab.ts`, Shiba Boss Raid (`mobile/app/games/bot.tsx` with unwanted auto-TTS on answer click removed), and Sushi Conveyor Belt (`mobile/app/games/sushi.tsx`) are implemented.
