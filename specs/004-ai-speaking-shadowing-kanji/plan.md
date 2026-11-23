# Implementation Plan: AI Speaking Interview, Shadowing & Kanji Recognition

**Branch**: `004-ai-speaking-shadowing-kanji` | **Date**: 2026-11-23 | **Spec**: [AI Speaking, Shadowing & Kanji Spec](spec.md)

## Summary

Implement interactive AI speaking/interview roleplay, YouTube shadowing with Supadata transcript extraction + PostgreSQL caching + 2/day free custom-link quota enforcement, and Kanji handwriting recognition + AI writing evaluation across `mobile/` and `backend/`.

## Technical Context

- **AI & Speech Services**: Gemini API (`gemini-client.ts`, `interview.service.ts`, `ai-study.service.ts`), Whisper transcription (`whisper.service.ts`), and `/api/tts` synthesis (`tts.service.ts`).
- **Transcript & Shadowing Pipeline**: Supadata Transcript API + fallback (`transcript.service.ts`, `scripts/get-transcript.py`), Neon PostgreSQL transcript/translation cache, Kuromoji sentence analyzer (`tokenizer.service.ts`), and server-enforced 2/day custom-link quota (`shadowing.service.ts`, `membership.service.ts`).
- **Platform Adapters**: `.web.tsx` / native split for `ShadowingPlayer` and `HandwritingModal`, plus `use-japanese-mic.ts` for microphone lifecycle management and strict cleanup on route/tab blur.

## Constitution Check

| Gate | Status | Implementation Verification |
| --- | --- | --- |
| One interface | Passed | Speaking, Shadowing, and Writing screens share consistent layouts and controls across web and mobile. |
| Thin adapters | Passed | YouTube/video playback (`ShadowingPlayer.tsx`/`.web.tsx`), handwriting canvas (`HandwritingModal.tsx`/`.web.tsx`), and mic capture (`use-japanese-mic.ts`) isolate platform APIs. |
| Local-first and sync | Passed | User video library (`video-library-store.ts`) syncs with `/api/shadowing/my-videos` and handles offline fallback gracefully. |
| Recoverable data | Passed | Transcript and translation caches in PostgreSQL preserve video IDs and segment alignment cleanly. |
| Parity evidence | Passed | Verified tab/route cleanup for speaking audio/mic/timers, Supadata caching, 2/day quota banner, and handwriting recognition. |
| Server-enforced boundaries | Passed | Gemini, Whisper, and Supadata API keys remain server-only; 2/day shadowing quota and Pro CV gating are enforced on the server. |

## Project Structure

### Documentation (this feature)

- [Feature Specification](spec.md)
- [Task Breakdown](tasks.md)

### Source Code (repository root)

- `mobile/app/practice/speaking/index.tsx`, `room.tsx`: Interview scenario picker and live conversational room with audio/mic/timer cleanup.
- `mobile/src/features/interview/`: `InterviewScene3D.tsx`, `use-japanese-mic.ts`, `interview-sfx.ts`, `scenario-props-data.ts`, `ScenarioPropModal.tsx`.
- `mobile/app/practice/listening/index.tsx`: Shadowing practice hub and quota banner UI.
- `mobile/src/features/shadowing/`: `ShadowingPlayer.tsx`, `ShadowingPlayer.web.tsx`, `ShadowingToolbar.tsx`, `CurrentSentenceView.tsx`, `TranscriptListView.tsx`, `VideoCatalogView.tsx`, `WordDetailModal.tsx`, `shadowing-api.ts`, `video-library-store.ts`.
- `mobile/app/practice/writing/index.tsx` and `mobile/src/features/handwriting/`: `HandwritingModal.tsx`, `HandwritingModal.web.tsx`.
- `backend/src/routes/interview.routes.ts`, `tts.routes.ts`, `shadowing.routes.ts`, `transcript.routes.ts`, `kanji.routes.ts`, `ai-study.routes.ts`: HTTP boundaries.
- `backend/src/services/interview.service.ts`, `whisper.service.ts`, `tts.service.ts`, `gemini-client.ts`, `transcript.service.ts`, `shadowing.service.ts`, `kanji-recognizer.service.ts`, `kanji.service.ts`: Core AI, transcript, and recognition services.
