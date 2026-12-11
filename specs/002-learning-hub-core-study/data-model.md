# Data Model: Kanji Nest Learning Hub (`002-learning-hub-core-study`)

All synchronized entities preserve `updated_at` (Last-Write-Wins merge) and `deleted_at` (tombstone deletion) and maintain 1-to-1 compatibility with the client-side `LocalFolder` and `LocalVocabulary` interfaces.

## 1. Client Local Storage Schemas

### Learning Profile (`profile-store.ts`)

```json
{
  "display_name": "Learner",
  "jlpt_level": "N3",
  "primary_goal": "JLPT_EXAM",
  "daily_goal_minutes": 30,
  "onboarding_completed_at": "2026-11-23T08:00:00Z"
}
```

### Daily Study Progress (`use-study-tracker.ts`)

```json
{
  "date": "2026-11-23",
  "goal_seconds": 1800,
  "seconds": 420,
  "completed": false,
  "timezone": "Asia/Ho_Chi_Minh"
}
```

## 2. Domain Entities

### 2.1 Learner Profile & Study Tracking

- **`user_learning_profiles`**:
  - `user_id` (PK, FK -> `users.id`)
  - `jlpt_level`: `'BEGINNER' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1'`
  - `primary_goal`: `'DAILY_CONVERSATION' | 'JLPT_EXAM' | 'TRAVEL' | 'WORK' | 'CULTURE'`
  - `daily_goal_minutes`: `5 | 10 | 15 | 30 | 60`
  - `onboarding_completed_at`: `timestamptz | null`
  - `updated_at`, `deleted_at`
- **`daily_study_logs`**:
  - `id` (UUID PK), `user_id`, `study_date` (`DATE`), `goal_seconds`, `active_seconds`, `intervals_json` (`JSONB`), `timezone`, `completed` (`BOOLEAN`), `updated_at`, `deleted_at`
  - Unique index on `(user_id, study_date)` supporting the 52-week activity heatmap, `current_streak`, `longest_streak`, and `total_days`.

### 2.2 Dictionary & Kanji Lookup

- **`vocab_entries`**:
  - `id`, `kanji`, `kana_readings` (`TEXT[]`), `han_viet`, `jlpt_level`, `senses` (`JSONB`), `examples` (`JSONB`)
- **`kanji_entries`**:
  - `character` (PK), `han_viet`, `kunyomi` (`TEXT[]`), `onyomi` (`TEXT[]`), `stroke_count`, `radical`, `radical_number`, `frequency_rank`, `stroke_order_svg` (`TEXT`)
- **`lookup_history`**:
  - `id`, `user_id`, `query`, `kind` (`'words' | 'kanji'`), `created_at`

### 2.3 Lessons & Flashcard SRS

- **`lessons`**:
  - `id` (UUID/slug PK), `title`, `jlpt_level` (`N5`–`N1`), `pos_category`, `source_series`, `order_index`, `vocab_count`, `updated_at`, `deleted_at`
- **`lesson_items`**:
  - `id`, `lesson_id`, `word`, `reading`, `meaning`, `sino_vietnamese`, `example`, `order_index`
- **`lesson_materials`**:
  - `id`, `lesson_id`, `kind` (`'file' | 'link'`), `title`, `file_path`, `mime_type`, `url`
- **`folders` / `flashcard_decks`** (maps 1-1 to `LocalFolder`):
  - `id`, `user_id`, `name`, `parent_id`, `order`, `created_at`, `updated_at`, `deleted_at`
- **`vocabularies` / `flashcard_cards`** (maps 1-1 to `LocalVocabulary`):
  - `id`, `user_id`, `word`, `meaning`, `reading`, `sino_vietnamese`, `example`, `example_meaning`, `note`, `tags`, `jlpt_level`, `folder_ids`, `srs_interval`, `srs_repetition`, `srs_ease_factor`, `srs_next_review`, `created_at`, `updated_at`, `deleted_at`

### 2.4 Grammar & AI Reading Practice

- **`grammar_points`**:
  - `id`, `title`, `jlpt_level`, `structure`, `meaning`, `explanation`, `examples_json`, `updated_at`, `deleted_at`
- **`ai_study_jobs`**:
  - `id`, `user_id`, `feature_key` (`'reading' | 'writing' | 'flashcards'`), `status`, `result_json`, `created_at`, `updated_at`
