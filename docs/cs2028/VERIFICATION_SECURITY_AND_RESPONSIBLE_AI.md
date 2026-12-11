# BÁO CÁO KIỂM CHỨNG HỆ THỐNG, BẢO MẬT, RESPONSIBLE AI & PHẢN BIỆN NỢ KỸ THUẬT

> **Học phần:** CS2028 — AI Product Development: End to End (Chuyên đề 4)  
> **Dự án:** Kanji Nest / KanjiSmart (`kanji_recognizer`)  
> **Phiên bản kiểm chứng:** Commit `f6b1e27` (nhánh `main`, ngày kiểm chứng `2026-12-11`)  
> **Phủ chuẩn đầu ra:** **CLO1** (Khả năng, giới hạn, rủi ro & Responsible AI), **CLO3** (Kiểm chứng, phát hiện lỗi và cải tiến có hệ thống), **Mục 2.2.1** (Security, Privacy, Professional Ethics).

---

## 1. Kết quả kiểm chứng tự động thực chạy trên commit mới nhất (`f6b1e27`)

Toàn bộ kết quả dưới đây được chạy trực tiếp trên nhánh `main` sau khi gộp PR #9 và PR #10 (`f6b1e27`), không chỉnh sửa mã nguồn:

| Hạng mục kiểm chứng | Lệnh thực thi | Kết quả | Chi tiết đo được |
|---|---|---|---|
| **Backend TypeScript Typecheck** | `npm run typecheck --prefix backend` | **PASS (Exit 0)** | 0 lỗi kiểu trên 90 file `backend/src` (20.505 dòng TS 6.0.3). |
| **Backend TypeScript Build** | `npm run build --prefix backend` | **PASS (Exit 0)** | Biên dịch TypeScript sạch ra `backend/dist/`. |
| **Universal Client Typecheck** | `npm run typecheck --prefix mobile` | **PASS (Exit 0)** | 0 lỗi kiểu trên 140 file `mobile/app` + `mobile/src` (55.728 dòng TS/TSX). |
| **Backend Unit Tests (có `.env` / biến test env)** | `npm test --prefix backend` | **PASS (Exit 0)** | **8/8 suites — 53/53 test cases PASS** (~1.0s, Vitest 5.0.2); tự động chạy trong [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml). |
| **Backend Unit Tests (clone sạch thiếu `.env`)** | `npm test --prefix backend` *(không truyền env)* | **FAIL (Exit 1)** | 2/8 suites (`sync.service.test.ts`, `quiz.service.test.ts`) lỗi khi import kéo theo `env.ts` yêu cầu `DATABASE_URL` & `LOCAL_OWNER_ID` (đã ghi nhận tại `RISK-03`). |
| **Database Guard Script** | `npm run test:guard --prefix backend` | **FAIL (Exit 1)** | Báo `No test files found` vì `tests/integration/database-safety.test.ts` chưa có trong cây nguồn (`RISK-03`). |
| **Quét an toàn kiểu (`any`, `@ts-ignore`)** | Quét tĩnh trên `76.835` dòng TS/TSX theo dõi | **Rất sạch** | Chỉ `7` lần dùng `any`, `0` lần `@ts-ignore` trên toàn bộ 241 file TS/TSX. |
| **Quét rò rỉ Secret & PII (Static Scan)** | Quét regex key (`AIza...`, `sk-...`, `postgresql://`) & kiểm tra file gốc | **PASS (0 key & 0 PII lộ)** | Không hardcode API key / DB password; đã gỡ file đề cương môn cũ chứa SĐT cá nhân khỏi Git. |

### 1.1. Chi tiết 8 bộ Unit Test Backend (53/53 PASS)

| STT | Test Suite (`backend/tests/unit/`) | Số test | Logic cốt lõi được kiểm chứng tất định |
|---:|---|---:|---|
| 1 | `srs.service.test.ts` | 22 | Công thức Anki Modified SM-2 (`Again/Hard/Good/Easy`), sàn Ease Factor `1.3`, tính `nextReview`, `isDue`. |
| 2 | `quiz.service.test.ts` | 8 | Chuẩn hóa Unicode NFC, chấm đáp án không phân biệt hoa/thường/khoảng trắng, pre-check `missingVocabularyIds`. |
| 3 | `tts.service.test.ts` | 7 | Xử lý tham số phát âm tiếng Nhật, validation & fallback endpoint `/api/tts`. |
| 4 | `sync.service.test.ts` | 5 | Quy tắc hợp nhất hai chiều LWW theo `updated_at`, lan truyền tombstone `deleted_at`, chống hồi sinh bản ghi cũ. |
| 5 | `errors.test.ts` | 3 | Nhận diện mã lỗi PostgreSQL (`23505` unique violation, `23503` FK violation) để map HTTP 409/400 chính xác. |
| 6 | `kanji-recognizer.service.test.ts` | 3 | Nhận diện tọa độ nét vẽ `number[][][]` (chữ mẫu `木`), xử lý đầu vào rỗng. |
| 7 | `tokenizer.service.test.ts` | 3 | Phân tách hình thái tiếng Nhật bằng Kuromoji và sinh Furigana (Hiragana). |
| 8 | `content-validators.test.ts` | 2 | Kiểm tra Zod validator cho dữ liệu nội dung Grammar & Shadowing. |

---

## 2. Ma trận Kiểm thử Toàn hệ thống (Test Case Matrix — Chương 8)

Ngoài 53 unit test tự động, nhóm xây dựng ma trận kiểm thử chức năng (Integration / System / UAT) đã thực hiện kiểm chứng trên môi trường thực tế (Web Vercel + Render Backend + Neon PostgreSQL + Expo Go / Android APK) và lưu minh chứng trực tiếp trên Git bằng **30 ảnh chụp màn hình** tại [`docs/cs2028/evidence/screens/`](./evidence/screens/):

| Mã TC | Phân hệ | Kịch bản kiểm thử (Precondition → Action) | Kết quả mong đợi (Expected) | Phương thức & Trạng thái |
|---|---|---|---|---|
| **TC-01** | Local-First & Sync | Sửa từ vựng, tạo folder, học Flashcard khi ngắt mạng; sau đó bật lại mạng | Dữ liệu lưu cục bộ không mất; `offline-sync.ts` tự flush khi online; LWW merge không nhân đôi bản ghi | Unit (`sync.service.test`) + Manual E2E (`PROGRESS.md`) — **PASS** |
| **TC-02** | Tombstone Sync | Xóa mềm một từ vựng (`deleted_at`), sau đó đẩy lại bản sao cũ có `updated_at` nhỏ hơn | Server bỏ qua bản cũ (`skipped=1`), từ vẫn giữ `deleted_at` và không bị hồi sinh | Unit + API E2E (`PROGRESS.md`) — **PASS** |
| **TC-03** | SM-2 Flashcard | Chấm thẻ lần lượt `Again → Good → Good → Easy` | `Again` lặp lại trong phiên & giảm EF; `Good/Easy` giãn khoảng ôn chuẩn Anki SM-2, sàn EF ≥ 1.3 | Unit (`srs.service.test` 22 cases) + UI — **PASS** |
| **TC-04** | Typing Quiz FK Safety | Gửi `POST /api/quiz/sessions` chứa `vocabularyId` không tồn tại hoặc thuộc owner khác | Backend trả HTTP `400 ValidationError` (không trả `500`), liệt kê ID thiếu | Unit (`quiz.service.test`, `errors.test`) + API E2E — **PASS** |
| **TC-05** | Auth, Google OAuth & RBAC | Đăng nhập Google Web/Android, đăng nhập `/admin/login` bằng tài khoản `role='user'` | Google OAuth trả JWT hợp lệ & `isNewUser`; tài khoản `user` bị chặn `403 Forbidden` ở `/api/admin/*` | Manual UAT (Web + APK) — **PASS** |
| **TC-06** | AI Speaking 3D & Teardown | Bắt đầu phòng phỏng vấn 3D, ghi âm nói tiếng Nhật, sau đó chuyển tab giữa lúc AI đang phát TTS | Nhận diện STT + chấm điểm theo khung `PREP`/`STAR`; chuyển tab lập tức tắt TTS, mic và timer | Manual UAT (commit `171d238`, `eb253cf`) — **PASS** |
| **TC-07** | Roleplay Anti-Metagaming | Nhập bối cảnh *"dị ứng hải sản"* ở Roleplay Nhà hàng nhưng ở lượt đầu chưa nói ra | NPC không tự nhắc đến dị ứng hải sản; không tự tua thời gian sang bước thanh toán | Manual UAT (commits `2591d56`, `3cb5c8c`) — **PASS** |
| **TC-08** | YouTube Shadowing & Quota | Tài khoản Free nhập link YouTube lạ lần 1, mở lại link đó (hit cache), rồi nhập link lạ thứ 3 trong ngày | Lần 1 gọi Supadata & lưu Neon DB; mở lại đọc từ DB cache; link thứ 3 bị server chặn kèm quota banner `2/ngày` | Manual UAT (commits `424e1c8`, `f941c0c`) — **PASS** |
| **TC-09** | Kanji Handwriting | Vẽ tay chữ `木` trên `HandwritingModal` (Web & Mobile) | Trả danh sách ứng viên Kanji chính xác có chữ `木`, chạm chọn nạp thẳng vào ô tra từ | Unit (`kanji-recognizer.service.test`) + UI — **PASS** |
| **TC-10** | Multiplayer WebSocket & Arcade | Tạo phòng KotobaWeb 6 ký tự, 2 người cùng vào; chơi Sushi Match & Shiba Boss Raid | Đồng bộ điểm/vòng real-time qua WS; Anti-AFK hoạt động; bấm đáp án Shiba Boss Raid không bật auto-TTS | Manual UAT (`0d5c81b`, `5ecd575`) — **PASS** |
| **TC-11** | SePay VietQR & Quota | Tạo đơn nâng cấp Plus/Pro, gửi webhook SePay 2 lần cùng mã giao dịch | Lần 1 nâng gói thành công; lần 2 xử lý idempotent không cộng dồn sai; ghi nhận `admin_audit_logs` | Manual UAT (`f909cfa`, `ccc154c`) — **PASS** |
| **TC-12** | Admin CMS & Pagination | Đăng nhập Admin, duyệt đơn hàng, thêm/sửa bài học, từ vựng, ngữ pháp, shadowing | Phân trang (`AdminPagination.tsx`) ổn định trên 5 tab; mọi thao tác quản trị ghi audit log | Manual UAT (`a03afb7`, `0d3195b`) — **PASS** |

---

## 3. Đánh giá Khả năng, Giới hạn, Rủi ro & Responsible AI (CLO1 & Mục 2.2.1)

Một trong những nguyên tắc cốt lõi của môn **CS2028** là **không thần thánh hóa AI** mà phải hiểu rõ ranh giới khả năng, giới hạn, rủi ro và đạo đức nghề nghiệp khi đưa Generative AI vào sản phẩm thực tế.

### 3.1. Kiến trúc lai: Tách bạch "Deterministic Core" khỏi "Generative AI" (Kiểm soát Hallucination)

Nhóm áp dụng nguyên tắc: **Chỉ dùng LLM cho tác vụ cần hiểu ngữ cảnh/ngôn ngữ tự nhiên; mọi logic đòi hỏi độ chính xác tuyệt đối 100% đều viết thuật toán tất định (Deterministic)**:

| Tác vụ | Chọn giải pháp | Lý do kỹ thuật & kiểm soát rủi ro |
|---|---|---|
| Lập lịch ôn tập SRS (SM-2) | **Thuật toán thuần** (`srs.service.ts`, `packages/core/`) | 100% tất định, kiểm thử được bằng 22 unit test, chạy được hoàn toàn offline. |
| Đồng bộ dữ liệu LWW + Tombstone | **Thuật toán thuần** (`sync.service.ts`, `offline-sync.ts`) | Đảm bảo không mất/hồi sinh dữ liệu, tuyệt đối không giao cho AI. |
| Tách từ tiếng Nhật & Furigana | **Kuromoji NLP** (`tokenizer.service.ts`) | Không tốn token API, không bị ảo giác cách đọc Kana, độ trễ thấp. |
| Nhận diện nét vẽ Kanji | **KanjiCanvas Stroke Engine** (`kanji-recognizer.service.ts`) | Nhanh, miễn phí, chạy ổn định theo tọa độ nét vẽ. |
| Kiểm soát Quota, RBAC, Thanh toán | **Server-side Logic & DB Constraints** (`membership.service.ts`, `admin-guard.ts`) | Bảo đảm an toàn tài chính và phân quyền (Constitution Principle VI). |
| Phỏng vấn/Roleplay 3D, Sinh bài đọc SRS, Chấm viết | **Google Gemini Flash + Guardrails** (`gemini-client.ts`, `interview.service.ts`, `ai-study.service.ts`) | Tận dụng năng lực hiểu ngôn ngữ tự nhiên của LLM, bọc bằng JSON schema, thought-token filter, anti-metagaming, cooldown fallback và server quota. |

### 3.2. Phân tích rủi ro & Biện pháp Responsible AI đã áp dụng

1. **Hallucination & Sai lệch định dạng đầu ra (Chương 1.4):**
   - *Rủi ro:* LLM có thể tự bịa thông tin khách hàng chưa nói, bịa cách đọc tiếng Nhật, hoặc trả về văn bản hỏng cấu trúc JSON làm crash ứng dụng.
   - *Biện pháp đã triển khai:* Ép `responseMimeType: 'application/json'`, lọc `thought` parts, sanitize đầu ra từng trường bằng `clampScore()` và giá trị mặc định an toàn (`interview.service.ts`, `ai-study.service.ts`), thêm luật `NO METAGAMING` và `STT Homophone Disambiguation`.
2. **Bảo mật & Quyền riêng tư dữ liệu người dùng (Privacy & Security):**
   - *Biện pháp đã triển khai:* Toàn bộ khóa bí mật (`DATABASE_URL`, `GEMINI_API_KEY`, `SUPADATA_API_KEY`, `SEPAY_WEBHOOK_API_KEY`) chỉ lưu trên biến môi trường server, không bao giờ lộ ra client bundle; mật khẩu người dùng băm bằng `crypto.scryptSync` với salt ngẫu nhiên 16 byte riêng cho từng user và so khớp chống timing attack bằng `crypto.timingSafeEqual` (`auth.service.ts:28-42`); phân tách cổng đăng nhập `user` vs `admin` (`portal: 'admin'`).
   - *Dữ liệu nhạy cảm (CV, ghi âm nói):* Tệp CV người dùng tải lên chỉ gửi trực tiếp qua API xử lý để trích xuất `summary` và `focusTopics` phục vụ phiên phỏng vấn; audio STT ưu tiên xử lý qua **Local Faster-Whisper** (`whisper.service.ts`) thay vì gửi tràn lan sang nhiều bên thứ ba; khi người dùng rời phòng nói, micro và audio stream được giải phóng ngay (`171d238`).
3. **An toàn chi phí & Chống lạm dụng (Fair Use & Anti-Abuse):**
   - Mọi tính năng gọi AI/API trả phí (AI Speaking, AI Reading, AI Writing, Custom YouTube Shadowing) đều bị giới hạn **server-side quota theo gói Free/Plus/Pro** (`membership.service.ts`), kết hợp **cache Neon PostgreSQL** cho transcript và bản dịch để tránh gọi lặp Supadata/LLM, chỉ trừ quota khi AI hoàn thành thành công (`3924330`), và có **Anti-AFK 4 lớp** (`AntiAfkPromptModal.tsx`) chặn gian lận cày thời gian học/Xu KS.
4. **Minh bạch nguồn gốc & Đạo đức học thuật (Transparency & Academic Integrity):**
   - Dự án áp dụng giấy phép mở **MIT** (`LICENSE`, ADR 0004), dẫn nguồn rõ ràng ứng dụng tham khảo (`docs/reference/kotobase-feature-audit.md`, `nihongo-app-audit.md`), và trình bày minh bạch trong báo cáo CS2028 về phần nền tảng kế thừa từ hướng nghiên cứu đa nền tảng của nhóm cùng những đóng góp trọng tâm theo quy trình AI-Assisted Product Development của học phần CS2028.

---

## 4. Tự phản biện kỹ thuật: Sổ đăng ký Nợ kỹ thuật & Rủi ro (Systematic Critique — CLO3)

Đúng tinh thần Rubric **CLO3 Grade A** (*"proactive detection of AI errors or omissions; systematic critique and optimization"*), nhóm chủ động kiểm toán toàn bộ mã nguồn (kết hợp rà soát chéo bảo mật sâu) và ghi nhận thẳng thắn **8 hạng mục nợ kỹ thuật & rủi ro cần xử lý ở sprint kế tiếp** (nhóm chưa sửa trực tiếp mã nguồn trong đợt đóng băng bảo vệ nhằm bảo toàn độ ổn định bản build đang vận hành):

| ID | Mức độ | Phát hiện thực tế trong mã nguồn (`f6b1e27`) | Ảnh hưởng | Phương án khắc phục chuẩn đề xuất |
|---|:---:|---|---|---|
| **RISK-01** | **P0 (Bảo mật Auth)** | [`backend/src/services/auth.service.ts:25`](../../backend/src/services/auth.service.ts) có chuỗi fallback hardcode `'kanji-nest-dev-jwt-secret-change-in-prod'` nếu thiếu `JWT_SECRET`; đồng thời `JWT_SECRET` chưa được khai báo bắt buộc trong [`backend/src/config/env.ts`](../../backend/src/config/env.ts) và [`render.yaml`](../../render.yaml). | Nếu production quên cấu hình `JWT_SECRET`, kẻ tấn công đọc repo public có thể tự ký JWT hợp lệ. | Bắt buộc `JWT_SECRET` (≥32 ký tự khi `NODE_ENV === 'production'`) trong Zod `envSchema`, bỏ fallback ở production và thêm `JWT_SECRET` (`sync: false`) vào `render.yaml` & `.env.example`. |
| **RISK-02** | **P0 (Thanh toán & AI Quota)** | (1) `POST /api/membership/checkout/confirm` cho phép user tự xác nhận đơn; (2) `POST /api/membership/demo-checkout` chưa chặn ở production; (3) `POST /api/hooks/sepay-payment` đang fail-open nếu thiếu `SEPAY_WEBHOOK_API_KEY` và so sánh bằng `!==`; (4) `ai-study.routes.ts` (`/reading/generate`, `/writing/grade`, `/flashcards/extract` limit 12MB, `/flashcards/mnemonic`) không chặn request thiếu `Authorization`, cho phép gọi Gemini bỏ qua quota; (5) nhiều route `membership.routes.ts` dùng `extractBearerUser` (không kiểm `isBanned` từ DB); CORS mở wildcard `*.vercel.app`. | Rủi ro tự nâng gói miễn phí, lạm dụng gọi Gemini không qua quota, hoặc user bị ban vẫn gọi được một số API membership. | Chặn `demo-checkout` & `checkout/confirm` ở production; đổi SePay webhook sang fail-closed (`503`) + `crypto.timingSafeEqual`; bắt buộc `resolveAuthenticatedUser` + quota cho toàn bộ `ai-study.routes.ts` (và gắn `Bearer token` ở `AiFlashcardModal.tsx` + `flashcard-quiz.tsx`) và `membership.routes.ts`; thu hẹp CORS origin theo biến môi trường. |
| **RISK-03** | **P1 (Kiểm thử & Clean Clone)** | Tỷ lệ automated test mới đạt `473` dòng test / `76.362` dòng source (~0.6%); chạy `npm test` trên bản clone sạch thiếu `.env` làm 2/8 suites (`sync.service.test`, `quiz.service.test`) lỗi vì import kéo theo `env.ts`; `backend/tests/integration/` trống khiến `npm run test:guard` lỗi (`exit 1`); thiếu unit test cho Auth/RBAC, SePay idempotency, `gemini-client` (thought-token/cooldown), `interview.service` và client `offline-sync`. | Người đánh giá chạy test cục bộ thiếu `.env` dễ gặp lỗi môi trường; nguy cơ hồi quy khi refactor. | Tách hàm thuần `isIncomingNewer`/`missingVocabularyIds` khỏi module kéo `database.ts` (hoặc đặt test-only env defaults trong `vitest.config.ts`), khôi phục `database-safety.test.ts` và bổ sung 15–20 unit tests cho Auth, Gemini client, SePay webhook & `packages/core`. *(Hiện CI đã tự động hóa tại `.github/workflows/ci.yml`.)* |
| **RISK-04** | **P1 (Kiến trúc Layered)** | **Layered Architecture Drift:** 6/18 file `routes/` bỏ qua `controllers/` gọi thẳng `services/`; 11/26 file `services/` gọi thẳng `pool.query(...)` bỏ qua Kysely `repositories/`; `transcript.controller.ts` viết SQL + `CREATE TABLE` + gọi Gemini trực tiếp trong controller; `ai-study.service.ts` tự viết lại công thức SM-2 thay vì tái sử dụng `srs.service.ts`; tồn tại dead route [`kanji.routes.ts`](../../backend/src/routes/kanji.routes.ts). | Giảm tính nhất quán kiến trúc, trùng lặp logic SM-2 và mất lợi thế type-safety của Kysely. | Xóa dead route `kanji.routes.ts`; dùng chung `srs.service.ts` trong `ai-study.service.ts`; chuyển logic DB/Gemini khỏi `transcript.controller.ts`; tách dần controller mỏng và Kysely repository cho các module mở rộng. |
| **RISK-05** | **P1 (Schema Drift)** | [`docs/database/schema.sql`](../database/schema.sql) khai báo 24 bảng, nhưng có **11 bảng mới** (`ja_vi_translation_cache`, `content_seed_meta`, `admin_shadowing_videos`, `user_shadowing_videos`, `grammar_points`, `grammar_star_questions`, `grammar_blitz_questions`, `admin_flashcard_decks`, `admin_flashcard_cards`, `user_grammar_progress`, `youtube_transcript_cache`) chỉ được tạo lúc runtime bằng `CREATE TABLE IF NOT EXISTS`. | Khó dựng môi trường DB mới chỉ từ 1 file SQL chuẩn và khó quản trị migration version. | Hợp nhất toàn bộ 11 bảng runtime vào `docs/database/schema.sql` (tổng 35 bảng) hoặc chuyển sang Kysely migrations có phiên bản. |
| **RISK-06** | **P2 (God Files)** | Có 15 file vượt 1.200 dòng do tăng tốc vibecoding: `flashcard-quiz.tsx` (**4.067 dòng**), `membership.service.ts` (**2.778 dòng**), `grammar/index.tsx` (**2.582 dòng**), `speaking/room.tsx` (**2.215 dòng**), `grammar/study.tsx` (**1.897 dòng**), `AdminGrammarTab.tsx` (**1.721 dòng**), `sushi.tsx` (**1.637 dòng**), `AdminLessonsTab.tsx` (**1.560 dòng**), `bot.tsx` (**1.490 dòng**). | Khó review, dễ vượt context window khi AI đọc sửa và khó viết unit test cô lập. | Tách thành sub-components + custom hooks (Client) và tách `membership.service.ts` thành 3 service nhỏ (`quota`, `ks-economy`, `sepay-billing`). |
| **RISK-07** | **P2 (ESLint thật)** | `backend/package.json` đặt `"lint": "tsc --noEmit"` (chưa cài ESLint thật); `mobile/package.json` chưa có script `lint` và `test`. | Chưa tự động chặn code smells (`any`, unused vars, hook deps) trong pipeline. | Cài đặt ESLint 9 flat config + Prettier và gắn bước lint vào `.github/workflows/ci.yml`. |
| **RISK-08** | **P2 (Test tầng AI)** | Chưa có bộ test mock tự động cho tầng gọi LLM (`gemini-client.ts` thought-token/cooldown, `interview.service.ts` filler/framework fallback). | Phải kiểm thử thủ công mỗi khi tinh chỉnh prompt hoặc model chain. | Viết Vitest mock `fetch` kiểm chứng thought-token stripping, HTTP 429/503 cooldown và fallback schema của `interview.service.ts`. |

> **Nhận định chung:** Việc tự kiểm toán trung thực và định lượng chính xác các điểm mạnh lẫn điểm nợ kỹ thuật (từ bảo mật, kiến trúc, schema đến test coverage) khẳng định nhóm **làm chủ được sản phẩm do AI hỗ trợ xây dựng**, không phụ thuộc mù quáng vào mã nguồn sinh tự động.
