# Research Decisions: Auth, RBAC & Multiplayer Games (`003-kotobaweb-multiplayer-game`)

| Decision | Rationale and evidence | Alternative considered |
| --- | --- | --- |
| Hash passwords using Node's built-in `crypto.scrypt` with per-user random salt. | Memory-hard password hashing with zero native C++ addon build failures across Windows/Linux/Render deployments. | `bcrypt` native bindings often fail cross-platform builds on newer Node LTS releases. |
| Run multiplayer room state and timers inside `@fastify/websocket` (`game-room.service.ts`). | Enables sub-second round broadcasts, shared deck shuffling, server-authoritative answer grading, and clean disconnect handling in one process. | HTTP polling would add latency and drift across concurrent player timers. |
| Aggregate multi-deck selections (`JLPT N5–N1`, `Kana`, personal folders) server-side in `listAvailableDecks` / `createGameRoom`. | Keeps room card pools consistent for all connected players regardless of whether guests own the host's personal folders. | Client-side deck broadcasting would trust untrusted player payloads and risk desync. |
| Disable automatic TTS playback on answer option clicks in Shiba Boss Raid (`/games/bot`). | Prevents overlapping audio interruptions during rapid speed-recall rounds while preserving manual pronunciation buttons. | Auto-speaking every clicked option created audio lag and distracted players during timed boss raids. |
