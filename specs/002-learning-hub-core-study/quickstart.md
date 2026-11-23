# Validation Quickstart: Learning Hub & Core Study Experience

Use isolated test credentials in `backend/.env` and a clean browser/device profile when verifying onboarding, lookup, lessons, flashcards, and practice modules.

## 1. Start Backend & Expo Client

From the repository root in separate terminals:

```powershell
npm ci --prefix backend
npm run dev --prefix backend
```

```powershell
npm ci --prefix mobile
npm run web --prefix mobile
```

## 2. Run Automated Checks

```powershell
npm run typecheck --prefix backend
npm test --prefix backend
npm run typecheck --prefix mobile
```

## 3. Manual Verification Checklist

1. **Onboarding & Home (`US1`)**: Open `/onboarding`, complete all 3 steps, verify redirect to `/(tabs)/app`, confirm daily goal ring and 52-week heatmap render, and complete the 5-question Daily Challenge.
2. **Dictionary Lookup (`US2`)**: Open `/(tabs)/lookup`, query kanji (`食べる`), kana (`たべる`), and Vietnamese text; verify readings, Han-Viet meanings, and examples appear.
3. **Lessons (`US3`)**: Open `/(tabs)/lessons`, filter by JLPT level, open `/lessons/[id]`, and trigger **Save to Flashcards** to confirm deck creation in `/flashcards`.
4. **Flashcards & SM-2 (`US4`)**: Create a deck in `/flashcards/new`, open `/flashcards/sessions/[uuid]`, rate cards `1`–`4`, and verify due intervals update and persist across reload.
5. **Grammar, Reading & Profile (`US5`)**: Open `/practice/grammar`, `/practice/reading`, and `/profile/learning` to verify catalog filters, AI reading generation, and updated daily goal targets.
