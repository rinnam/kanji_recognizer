# Validation Quickstart: Auth, RBAC & Multiplayer Games

Ensure `DATABASE_URL` and `JWT_SECRET` (plus optional Google OAuth client IDs) are set in `backend/.env`.

## 1. Start Services

```powershell
npm run dev --prefix backend
npm run web --prefix mobile
```

## 2. Optional Legacy Data Migration Check

```powershell
npx tsx --prefix backend backend/src/scripts/migrate-user1.ts
```

## 3. Manual Verification Checklist

1. **Auth & Google OAuth (`US1`)**: Register at `/register`, sign in at `/login`, test Google OAuth redirect on web, and confirm `GET /api/auth/me` returns the expected user and `role`.
2. **Multiplayer Room (`US2`)**: Open two browser tabs, create a room at `/games/create` selecting multiple decks (`N5` + personal folder), join with the 6-character `roomCode` at `/games/[roomCode]`, start the match, submit reading/meaning answers, and verify real-time score sync and winner completion.
3. **Arcade Modes (`US3`)**: Play a round in `/games/bot` (Shiba Boss Raid) and confirm clicking answer options does not auto-play TTS audio; then complete a round in `/games/sushi`.
