# CLAUDE.md

> Một số agent chỉ đọc file này. Toàn bộ hướng dẫn thật nằm ở **[`AGENTS.md`](./AGENTS.md)** — hãy đọc file đó trước tiên.

**Tóm tắt nhanh — Kanji Nest / KanjiSmart** (repo: `kanji_recognizer`): nền tảng học tiếng Nhật đa nền tảng **Web / Android / iOS** (`mobile/` Expo + `backend/` Fastify + `packages/`), **local-first + đồng bộ PostgreSQL**, tích hợp SM-2 SRS, Quiz, Kuromoji, Shadowing YouTube, AI Speaking 3D (Gemini + Whisper + TTS), nhận diện viết tay Kanji, Multiplayer WebSocket Games, SePay VietQR & Admin Portal.

**Trước khi code, đọc theo thứ tự:**
1. [`AGENTS.md`](./AGENTS.md) — tech stack đã chốt, lệnh chạy, quy ước, bảo mật.
2. [`MASTER_PLAN.md`](./MASTER_PLAN.md) + [`.specify/memory/constitution.md`](./.specify/memory/constitution.md) — kiến trúc tổng thể & 6 nguyên tắc Hiến pháp.
3. [`CONTEXT.md`](./CONTEXT.md) — ngôn ngữ chung (dùng đúng thuật ngữ).
4. [`docs/prd.md`](./docs/prd.md) + `specs/001`–`005` — phạm vi lịch sử MVP & đặc tả chi tiết hiện hành.
5. Kiến trúc & Dữ liệu: [`docs/architecture/backend.md`](./docs/architecture/backend.md), [`docs/architecture/cross-platform.md`](./docs/architecture/cross-platform.md), [`docs/database/schema.md`](./docs/database/schema.md).
6. Skills: `.agents/skills/ui-design/`, `.agents/skills/backend-design/`, `.agents/skills/speckit-*/`.
7. Hồ sơ môn CS2028 (Chuyên đề 4): [`docs/cs2028/FINAL_REPORT_CS2028.md`](./docs/cs2028/FINAL_REPORT_CS2028.md).

**3 điều không được quên:**
- TypeScript **giữ 6.0.3** (chưa lên 7.x) — xem `docs/adr/0002-version-lock.md`.
- Mọi bảng đồng bộ có `updated_at` + `deleted_at` (tombstone) — xem `docs/adr/0001-two-way-smart-merge.md`.
- KHÔNG hardcode secret; dùng `DATABASE_URL` từ `.env`. Tài liệu tiếng Việt, UTF-8.
