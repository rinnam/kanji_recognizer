# Auth & Multiplayer Games Contracts (`003-kotobaweb-multiplayer-game`)

## Authentication & RBAC Boundary

- `POST /api/auth/register` validates credentials, hashes passwords with per-user salts using `scrypt`, assigns role `'user'`, and returns user info plus signed JWT token.
- `POST /api/auth/login` verifies salted `scrypt` password hashes in constant time and blocks banned accounts.
- `POST /api/auth/google` accepts Google OAuth credentials/redirects across web and mobile, provisioning or linking the account safely.
- `POST /api/auth/admin/login` restricts login strictly to users with `role === 'admin'`.
- `GET /api/auth/me` requires a valid `Bearer` JWT token and returns the authenticated user's `id`, `email`, `displayName`, and `role`.

## Multiplayer Game Room & WebSocket Boundary

- `GET /api/games/decks` returns built-in decks (JLPT `N5`–`N1`, `Kana`) plus the authenticated user's personal vocabulary folders.
- `GET /api/games/rooms` returns active public rooms (private rooms are omitted and joinable only by 6-character `roomCode`).
- `POST /api/games/rooms` creates a room with `{ name, isPrivate, mode: 'reading' | 'meaning', deckIds, scoreLimit, answerTimeSec, delaySec }`.
- `GET /api/games/ws/:roomCode` upgrades to a WebSocket session via `@fastify/websocket`, authenticating optional `userId` and player `name`, broadcasting round prompts, evaluating normalized answers server-side, enforcing AFK prompts, and announcing match completion when `scoreLimit` is reached.

## Single-Player Arcade Boundary

- `/games/bot` (Shiba Boss Raid) and `/games/sushi` (Sushi Match) load cards through `use-game-vocab.ts` and `GameDeckSelector.tsx`.
- Clicking an answer choice in Shiba Boss Raid evaluates damage/combo state immediately and MUST NOT auto-trigger TTS playback; audio plays only on explicit speaker interaction.
