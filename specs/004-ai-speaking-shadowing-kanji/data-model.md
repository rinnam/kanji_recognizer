# Data Model: AI Speaking, Shadowing & Kanji Recognition (`004-ai-speaking-shadowing-kanji`)

## 1. AI Interview Entities

- **`InterviewTurnRequest`**:
  - `scenarioId` (string)
  - `stage` (`'jikoshokai' | 'jiko_pr' | 'cv_q1' | 'cv_q2' | 'cv_q3' | 'reverse_question' | 'closing'`)
  - `history` (`Array<{ role: 'interviewer' | 'candidate', text: string }>`)
  - `userMessage` (string)
  - `cvSummary` (string | undefined)
  - `fillersFromAudio` (`string[] | undefined`)
  - `action` (`'knock' | 'bow' | 'speak' | undefined`)

## 2. Shadowing & Transcript Cache Entities

- **`listening_videos` / `shadowing_videos`**:
  - `id` (UUID/slug PK), `owner_user_id` (`null` for curated system catalog), `youtube_id`, `title`, `channel_name`, `duration_seconds`, `jlpt_level`, `created_at`, `updated_at`, `deleted_at`
- **`transcript_cache` (Neon PostgreSQL)**:
  - `youtube_id` (PK/unique), `language`, `segments_json` (`Array<{ index, startMs, endMs, text, translationVi }>`), `source` (`'supadata' | 'fallback'`), `updated_at`
- **`shadowing_daily_quota`**:
  - `user_id`, `date_key` (`YYYY-MM-DD`), `custom_link_count` (integer; max `2` per day for Free tier)

## 3. Kanji Handwriting & Writing Entities

- **`KanjiRecognizeRequest`**:
  - `strokes`: `number[][][]` (strokes -> sampled `[x, y]` points, `min(1)` stroke)
- **`KanjiRecognizeResponse`**:
  - `candidates`: ranked array of recognized kanji characters and scores
- **`AiWritingRequest`**:
  - `promptTitle`, `style`, `text` -> rubric feedback and corrections JSON
