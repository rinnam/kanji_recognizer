# AI Speaking, Shadowing & Kanji Contracts (`004-ai-speaking-shadowing-kanji`)

## AI Interview & Audio Lifecycle Boundary

- `interview.routes.ts` exposes scenario startup, CV parsing (Pro-gated via `assertProForCvUpload`), Whisper audio transcription (`transcribeInterviewAudio`), and turn evaluation (`runInterviewTurn`) across stages `jikoshokai`, `jiko_pr`, `cv_q1..3`, `reverse_question`, and `closing`.
- `GET /api/tts` (`tts.routes.ts`) serves Japanese speech synthesis for speaking turns and vocabulary playback.
- `mobile/app/practice/speaking/room.tsx` and `use-japanese-mic.ts` MUST immediately stop playing AI TTS audio, release active microphone streams, and cancel all pending timers whenever the user switches tabs, navigates away, or unmounts the screen.

## Shadowing, Transcript Cache & Quota Boundary

- `GET /api/shadowing/videos` returns curated shadowing videos; `POST /api/shadowing/my-videos` and `DELETE /api/shadowing/my-videos/:videoId` manage user-saved entries.
- `GET /api/transcript?url=...` and `POST /api/transcript/translate-batch` retrieve Japanese transcripts via Supadata Transcript API (with fallback) and cache both raw segments and Vietnamese translations in PostgreSQL (Neon DB).
- Free-tier users are limited to **2 custom YouTube links per day** enforced server-side; exceeding the limit returns a structured quota error and displays the quota banner in `mobile/app/practice/listening/index.tsx`.
- `POST /api/analyze` tokenizes tapped Japanese sentences via Kuromoji so `WordDetailModal.tsx` can display readings and meanings.

## Kanji Handwriting & AI Writing Boundary

- `POST /api/kanji/recognize` validates `strokes` (`array<array<array<number>>>`, minimum 1 stroke) via Zod and returns ranked kanji candidates (`kanji-recognizer.service.ts`).
- `POST /api/ai/writing` evaluates Japanese writing submissions (`promptTitle`, `style`, `text`) and enforces daily feature quotas.
