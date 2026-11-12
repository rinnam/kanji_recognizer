# Validation Quickstart: AI Speaking, Shadowing & Kanji Recognition

Ensure `GEMINI_API_KEY`, `SUPADATA_API_KEY`, and `DATABASE_URL` are configured in `backend/.env`.

## 1. Start Backend & Expo Web/Mobile

```powershell
npm run dev --prefix backend
npm run web --prefix mobile
```

## 2. Manual Verification Checklist

1. **AI Speaking & Cleanup (`US1`)**: Open `/practice/speaking`, enter `/practice/speaking/room`, trigger a turn so AI TTS plays or mic is active, then switch to another bottom tab or navigate back; verify TTS audio, mic indicator, and timers stop immediately.
2. **Shadowing, Supadata Cache & 2/Day Quota (`US2`)**: Open `/practice/listening`, play a curated video, then paste 2 distinct custom YouTube URLs on a Free account to confirm transcript extraction and translation caching; submit a 3rd distinct custom link and confirm the 2/day quota error and quota banner appear.
3. **Kanji Recognition & Writing (`US3`)**: Open `/practice/writing` or `HandwritingModal`, draw a multi-stroke kanji (e.g., `水` or `学`) to verify candidate suggestions, then submit a short Japanese paragraph for AI writing evaluation.
