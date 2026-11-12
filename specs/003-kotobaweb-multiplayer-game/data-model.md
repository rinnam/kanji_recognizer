# Data Model: Auth, RBAC & Real-Time Multiplayer Games (`003-kotobaweb-multiplayer-game`)

## 1. Authentication & Ownership Entities

- **`users`**:
  - `id` (UUID PK)
  - `email` (unique text)
  - `password_hash` (`salt:scryptHash` or null for Google-only accounts)
  - `display_name` (text)
  - `role` (`'user' | 'admin'`)
  - `google_id` (text | null)
  - `is_banned` (boolean)
  - `created_at`, `updated_at`
- **Legacy Ownership Mapping**:
  - `folders.user_id`, `vocabularies.user_id`, `listening_videos.owner_user_id` reference `users.id` (preserving `updated_at` and `deleted_at` tombstones).

## 2. Multiplayer Room & Deck Entities

- **`GameDeckOption` (API DTO)**:
  - `id` (`'jlpt-n5' .. 'jlpt-n1' | 'kana' | 'folder:<uuid>'`)
  - `label` (text)
  - `source` (`'jlpt' | 'kana' | 'folder'`)
  - `cardCount` (integer)
- **`GameRoomState` (In-Memory Real-Time Coordinator)**:
  - `roomCode` (6-char uppercase alphanumeric PK)
  - `name` (text)
  - `hostUserId` (string | null)
  - `isPrivate` (boolean)
  - `mode` (`'reading' | 'meaning'`)
  - `deckIds` (`string[]`)
  - `scoreLimit` (integer)
  - `answerTimeSec` (integer)
  - `delaySec` (integer)
  - `status` (`'lobby' | 'playing' | 'finished'`)
  - `players` (`Array<{ id, name, score, connected, afkStrikes }>`)
