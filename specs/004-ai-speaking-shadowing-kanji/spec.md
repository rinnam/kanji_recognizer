# Feature Specification: AI Speaking Interview, Shadowing & Kanji Recognition

**Feature Branch**: `004-ai-speaking-shadowing-kanji`

**Created**: 2026-11-23

**Status**: Completed

**Input**: Deliver the advanced interactive Japanese practice modules—AI interview and conversation roleplay with speech recognition and TTS, YouTube shadowing with Supadata transcript extraction, PostgreSQL/Neon caching, and a 2/day free custom-link quota, plus Kanji handwriting recognition and AI writing feedback.

**Reference Artifacts**: [Implementation Plan](plan.md) · [Tasks](tasks.md)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Conduct AI Japanese interview & speaking roleplay (Priority: P1)

A learner selects a Japanese speaking or interview scenario on `/practice/speaking`, optionally uploads a CV (Pro feature), enters the interactive room (`/practice/speaking/room`), speaks into their microphone (`use-japanese-mic.ts`) or triggers ritual actions (`knock`, `bow`), receives contextual AI interviewer responses with TTS audio (`GET /api/tts`), and has all audio, microphone streams, and timers cleanly torn down when switching tabs or leaving the route.

**Why this priority**: Real-time conversational practice with immediate spoken feedback bridges passive vocabulary study and active Japanese communication.

**Independent Test**: Open `/practice/speaking`, launch a scenario into `/practice/speaking/room`, complete an interview turn via mic or text, verify AI TTS playback works, and switch tabs or navigate away to confirm AI TTS audio, microphone recording, and pending timers stop immediately.

**Acceptance Scenarios**:

1. **Given** an authenticated learner starting a scenario at `/practice/speaking`, **When** the server validates session access (`interview.routes.ts`) and opens `/practice/speaking/room`, **Then** the 3D/visual scene (`InterviewScene3D.tsx`), stage progress (`jikoshokai` -> `jiko_pr` -> `cv_q1..3` -> `reverse_question` -> `closing`), and microphone controls initialize cleanly.
2. **Given** a recorded Japanese audio turn, **When** submitted for transcription (`whisper.service.ts` / `transcribeInterviewAudio`) and AI turn evaluation (`runInterviewTurn`), **Then** the interviewer replies naturally in Japanese with filler detection and synthesized TTS audio.
3. **Given** an active speaking session with TTS audio playing or microphone recording, **When** the learner switches tabs or navigates away from the room, **Then** active TTS audio, microphone capture, and pending timers are immediately halted with zero background leakage.

---

### User Story 2 - Practice YouTube shadowing with cached transcripts and daily free quota (Priority: P1)

A learner browses curated shadowing videos (`/practice/listening`), or pastes a custom YouTube URL to fetch time-aligned Japanese transcripts via Supadata (`transcript.service.ts`) with fallback handling, reads sentence-by-sentence Vietnamese translations cached in Neon PostgreSQL, taps tokens for Kuromoji/dictionary inspection (`WordDetailModal.tsx`), and sees a clear quota banner enforcing 2 free custom links per day.

**Why this priority**: Shadowing native Japanese audio with synchronized transcripts and instant word lookup accelerates listening and pronunciation mastery.

**Independent Test**: Open `/practice/listening`, play a curated video from `GET /api/shadowing/videos`, then paste a custom YouTube URL via `GET /api/transcript?url=...`, verify transcript and batch translations cache in PostgreSQL, and submit a 3rd custom link on a Free account to confirm the 2/day quota limit and banner trigger.

**Acceptance Scenarios**:

1. **Given** a learner opening `/practice/listening`, **When** they choose a curated shadowing video (`VideoCatalogView.tsx`), **Then** the video player (`ShadowingPlayer`), active sentence highlighter (`CurrentSentenceView.tsx`), and synchronized transcript list (`TranscriptListView.tsx`) load without consuming custom-link quota.
2. **Given** a Free-tier learner importing custom YouTube links, **When** they import up to 2 distinct links in one day, **Then** Supadata transcript extraction (with fallback) and translations are cached in PostgreSQL (`Neon DB`) so repeat opens hit cache; on a 3rd distinct custom link, the backend rejects with quota exceeded and the UI displays the quota banner.
3. **Given** a learner tapping any word in a transcript line, **When** `POST /api/analyze` or dictionary lookup runs, **Then** `WordDetailModal.tsx` displays reading, meaning, and part-of-speech details.

---

### User Story 3 - Draw Kanji for stroke recognition and practice AI writing (Priority: P2)

A learner opens `/practice/writing` (or the inline `HandwritingModal` from lookup) to draw Japanese kanji strokes on an interactive canvas, receives ranked kanji candidates (`POST /api/kanji/recognize`), and submits Japanese compositions for AI rubric grading (`POST /api/ai/writing`).

**Why this priority**: Handwriting input supports looking up unfamiliar kanji visually and strengthens character recall alongside writing evaluation.

**Independent Test**: Open `/practice/writing` or `HandwritingModal`, draw a multi-stroke kanji (e.g., `日` or `木`), verify candidate matches return from `/api/kanji/recognize`, and submit a short Japanese paragraph to verify structured rubric feedback.

**Acceptance Scenarios**:

1. **Given** a learner drawing strokes on `HandwritingModal`, **When** strokes are submitted to `POST /api/kanji/recognize`, **Then** `kanji-recognizer.service.ts` returns ranked candidate characters that can be selected into search or study.
2. **Given** a learner submitting Japanese writing on `/practice/writing`, **When** `POST /api/ai/writing` evaluates the text, **Then** the response returns structured corrections and rubric feedback while respecting tier quotas.

### Edge Cases

- Leaving `/practice/speaking/room` mid-response cancels pending TTS audio, mic tracks, and timeouts across both web and native platforms.
- If Supadata transcript retrieval fails or a video has no captions, fallback extraction or a clear user-facing error message is shown without consuming quota unfairly on invalid URLs.
- Empty handwriting canvas submissions are blocked by Zod schema validation (`strokes.min(1)`).
- Cached transcripts and translations in Neon PostgreSQL prevent redundant external API calls for previously fetched YouTube videos.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `interview.routes.ts` and `interview.service.ts` MUST support multi-stage Japanese interview scenarios, optional Pro CV parsing, audio transcription (`whisper.service.ts`), and Gemini-powered conversational turns (`gemini-client.ts`).
- **FR-002**: `mobile/app/practice/speaking/room.tsx` and `use-japanese-mic.ts` MUST stop AI TTS audio, release microphone streams, and clear pending timers on tab blur, route change, or unmount.
- **FR-003**: `tts.routes.ts` and `tts.service.ts` MUST serve Japanese pronunciation audio through a unified `/api/tts` endpoint.
- **FR-004**: `shadowing.routes.ts` and `transcript.routes.ts` MUST serve curated shadowing videos (`GET /api/shadowing/videos`), personal saved videos (`POST/DELETE /api/shadowing/my-videos`), transcript extraction (`GET /api/transcript`), batch translation (`POST /api/transcript/translate-batch`), and sentence morphological analysis (`POST /api/analyze`).
- **FR-005**: Transcript extraction MUST integrate the Supadata Transcript API with fallback, cache transcripts and translations in PostgreSQL (Neon DB), and enforce a 2/day free custom-link quota on the server with a client quota banner.
- **FR-006**: `kanji.routes.ts` / `transcript.controller.ts` (`POST /api/kanji/recognize`) and `HandwritingModal` MUST recognize stroke coordinate arrays (`number[][][]`) into ranked kanji candidates.
- **FR-007**: `ai-study.routes.ts` (`POST /api/ai/writing`) MUST grade Japanese writing submissions and return structured feedback subject to tier quota checks.

### Key Entities

- **Interview Scenario & Turn**: `scenarioId`, `stage`, `history`, `userMessage`, `cvSummary`, `fillersFromAudio`, `action`.
- **Shadowing Video & Cached Transcript**: `videoId`, `youtubeId`, `title`, `jlptLevel`, `segments` (`startMs`, `endMs`, `text`, `translation`), `ownerUserId`.
- **Custom Link Daily Quota**: `userId`, `dateKey`, `customLinksUsed`, `dailyLimit` (`2` for Free tier).
- **Kanji Stroke Payload**: `strokes` (`[strokeIndex][pointIndex][x, y]`) and ranked candidate list.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Navigating away from `/practice/speaking/room` or switching tabs stops 100% of active TTS audio, microphone listeners, and scheduled turn timers within one lifecycle cleanup.
- **SC-002**: Repeated requests for the same YouTube video transcript or translations resolve from PostgreSQL cache without re-invoking Supadata or translation APIs.
- **SC-003**: Free-tier users attempting a 3rd distinct custom YouTube link in a single day are blocked by server quota enforcement and shown the daily quota banner (`2/day`).
- **SC-004**: Submitting valid kanji stroke sequences to `POST /api/kanji/recognize` returns candidate characters suitable for immediate lookup insertion.
