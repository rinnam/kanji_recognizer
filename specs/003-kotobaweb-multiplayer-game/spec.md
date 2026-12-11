# Feature Specification: Authentication, RBAC & Real-Time Multiplayer Vocabulary Games

**Feature Branch**: `003-kotobaweb-multiplayer-game`

**Created**: 2026-11-23

**Status**: Completed

**Input**: Deliver secure multi-user authentication (email/password with salted `scrypt` hashing, Google OAuth on web and mobile, JWT tokens, and `user`/`admin` RBAC), migrate existing single-owner PostgreSQL data to the default user account, and implement KotobaWeb-style real-time WebSocket multiplayer rooms plus single-player arcade modes (Shiba Boss Raid and Sushi Conveyor Belt).

**Reference Artifacts**: [Implementation Plan](plan.md) · [Tasks](tasks.md)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Authenticate with Email/Password or Google OAuth and enforce RBAC (Priority: P1)

A learner creates an account or signs in using email/password or Google OAuth across web and mobile, receives JWT credentials with role claims (`user` or `admin`), and accesses their isolated folders, vocabulary, and study state without losing legacy single-user records.

**Why this priority**: Multi-user isolation and role-based access control are prerequisites for multiplayer rooms, cloud sync, memberships, and administrative tooling.

**Independent Test**: Register a new account via `POST /api/auth/register`, sign in via `POST /api/auth/login` or `POST /api/auth/google`, verify `GET /api/auth/me` returns the authenticated profile and role, and verify legacy migrated records remain accessible under the default owner account.

**Acceptance Scenarios**:

1. **Given** an unregistered user on `/register`, **When** they submit a valid email, password, and display name, **Then** the server hashes the password with a unique salt using `scrypt`, creates the account with role `user`, and issues a signed JWT token.
2. **Given** a returning learner on `/login`, **When** they sign in with email/password or Google OAuth (web redirect flow or mobile OAuth flow), **Then** `auth-store.ts` persists the session and loads the user's synced study state.
3. **Given** an unauthenticated or non-admin user requesting an admin endpoint, **When** the request hits the server guard, **Then** the server rejects the request with `401` or `403`.

---

### User Story 2 - Host and compete in real-time KotobaWeb multiplayer rooms (Priority: P1)

A learner visits the Games Lobby (`/games`), browses public rooms or creates a new public/private room (`/games/create`) by selecting one or more decks (JLPT `N5`–`N1`, `Kana`, or personal vocabulary folders), choosing a question mode (`reading` or `meaning`), and configuring score limit and answer timers, then competes against other players in real time over WebSockets (`/games/ws/:roomCode`).

**Why this priority**: Real-time multiplayer competition is the primary social engagement loop of the games module.

**Independent Test**: Open two browser/client sessions, create a room at `/games/create` with selected decks and score limit, join via the 6-character room code at `/games/[roomCode]`, start the match, submit matching hiragana/romaji or meaning answers, and confirm live scores, round transitions, and winner announcement synchronize across both clients.

**Acceptance Scenarios**:

1. **Given** a host on `/games/create`, **When** they select multiple decks (`GET /api/games/decks`), configure `isPrivate`, `mode`, `scoreLimit`, `answerTimeSec`, and `delaySec`, and submit, **Then** `POST /api/games/rooms` returns a 6-character `roomCode` and public rooms appear on `GET /api/games/rooms`.
2. **Given** two or more players connected via WebSocket `/api/games/ws/:roomCode`, **When** the host starts the match, **Then** the server broadcasts identical prompts, evaluates normalized reading/meaning answers on first-correct-wins or per-round scoring, updates the leaderboard, and ends the match when `scoreLimit` is reached.
3. **Given** an inactive player in a room, **When** no response is detected across rounds, **Then** `AntiAfkPromptModal.tsx` prompts the player before disconnecting or marking idle.

---

### User Story 3 - Play single-player arcade modes (Shiba Boss Raid & Sushi Match) (Priority: P2)

A solo learner plays Shiba Boss Raid (`/games/bot`) to defeat an AI boss by answering vocabulary prompts or Sushi Conveyor Belt (`/games/sushi`) to match falling/moving Japanese words before time runs out, with explicit manual pronunciation controls and zero unwanted auto-TTS playback on answer clicks.

**Why this priority**: Single-player arcade modes ensure learners can practice speed recall anytime even when no multiplayer opponents are online.

**Independent Test**: Open `/games/bot`, select a deck via `GameDeckSelector.tsx`, answer both correctly and incorrectly, confirm clicking an answer does NOT auto-trigger TTS audio while manual audio playback works, and verify score and daily game reward claiming. Open `/games/sushi` and complete a round.

**Acceptance Scenarios**:

1. **Given** a learner in `/games/bot`, **When** they select a deck and click an answer choice, **Then** boss/player HP and combo scores update immediately without triggering unwanted automatic TTS playback on answer click.
2. **Given** a learner in `/games/sushi`, **When** they match target words on the conveyor belt, **Then** score accumulates and eligible daily game rewards (`POST /api/membership/games/claim`) can be claimed upon completion.

### Edge Cases

- Invalid or expired room codes on `/games/[roomCode]` show a clear "Room not found or ended" state with a quick return link to `/games`.
- WebSocket disconnects clean up player slots and promote/close empty rooms without crashing active matches.
- Passwords are never stored or logged in plaintext; legacy migration script (`migrate-user1.ts`) runs idempotently.
- Google OAuth web redirects handle callback state cleanly without leaving stale query parameters or broken sessions.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `auth.routes.ts` and `auth.service.ts` MUST support registration (`POST /api/auth/register`), login (`POST /api/auth/login`), Google OAuth (`POST /api/auth/google`), admin login (`POST /api/auth/admin/login`), and profile lookup (`GET /api/auth/me`).
- **FR-002**: Passwords MUST be hashed using Node's `crypto.scrypt` with per-user salts, and tokens MUST carry `id`, `email`, and `role` (`'user' | 'admin'`).
- **FR-003**: `migrate-user1.ts` MUST idempotently assign unowned legacy database records to the default owner account.
- **FR-004**: `game.routes.ts` and `game-room.service.ts` MUST expose `GET /api/games/decks`, `GET /api/games/rooms`, `POST /api/games/rooms`, and WebSocket endpoint `GET /api/games/ws/:roomCode`.
- **FR-005**: Multiplayer rooms MUST support public/private visibility, 6-character room codes, multi-deck composition (JLPT `N5`–`N1`, Kana, and user folders), `reading` and `meaning` modes, configurable timers, and anti-AFK checks (`AntiAfkPromptModal.tsx`).
- **FR-006**: Solo arcade routes `/games/bot` (Shiba Boss Raid) and `/games/sushi` (Sushi Match) MUST reuse shared deck selection (`GameDeckSelector.tsx`, `use-game-vocab.ts`) and keep pronunciation playback strictly user-triggered rather than auto-playing on answer clicks.

### Key Entities

- **User Account**: `id`, `email`, `passwordHash` (`scrypt` + salt), `displayName`, `role` (`'user' | 'admin'`), `googleId`, `isBanned`, `createdAt`, `updatedAt`.
- **Game Room**: `roomCode` (6 chars), `name`, `hostUserId`, `isPrivate`, `mode` (`'reading' | 'meaning'`), `deckIds`, `scoreLimit`, `answerTimeSec`, `delaySec`, `status`, `players`.
- **Game Deck Option**: `id`, `label`, `source` (`'jlpt' | 'kana' | 'folder'`), `cardCount`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Email/password and Google OAuth authentication flows succeed on web and mobile with zero plaintext password storage.
- **SC-002**: Two or more concurrent players in a WebSocket room see synchronized round questions, score updates within `< 200 ms` on local/LAN connections, and deterministic winner resolution.
- **SC-003**: Multi-deck room creation accurately aggregates cards across all ticked JLPT levels and personal folders without duplicates.
- **SC-004**: Clicking an answer option in Shiba Boss Raid (`/games/bot`) produces zero unintended TTS audio playback while updating HP and score accurately.
