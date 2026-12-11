# BÁO CÁO ĐỒ ÁN CUỐI KỲ HỌC PHẦN CS2028
# AI PRODUCT DEVELOPMENT: END TO END (CHUYÊN ĐỀ 4)

**TRƯỜNG ĐẠI HỌC CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG VIỆT – HÀN (VKU)**  
**ĐẠI HỌC ĐÀ NẴNG — KHOA KHOA HỌC MÁY TÍNH**  
Ngành: Công nghệ thông tin (Mã ngành: 7480201) · Chuyên ngành: Công nghệ phần mềm

---

## THÔNG TIN ĐỒ ÁN

| Hạng mục | Nội dung |
|---|---|
| **Tên học phần** | AI Product Development: End to End — Chuyên đề 4 (`CS2028`) |
| **Giảng viên phụ trách** | ThS. Lê Thành Công |
| **Tên đề tài** | **Phát triển End-to-End Nền tảng Học tiếng Nhật Đa nền tảng tích hợp AI — Kanji Nest / KanjiSmart** |
| **Kho mã nguồn** | `kanji_recognizer` (`https://github.com/rinnam/kanji_recognizer`) — Commit đối chiếu: `f6b1e27` (`main`, 232 commits, PR #1–#10) |
| **Sinh viên thực hiện** | 1. **Võ Gia Lượng** — MSSV: `23IT153` — Lớp: `23JIT`<br>2. **Huỳnh Kim Nam** — MSSV: `23IT172` — Lớp: `23JIT` |
| **Thời gian hoàn thành** | Đà Nẵng, tháng 12 năm 2026 |

---

## LỜI MỞ ĐẦU & CAM KẾT MINH BẠCH HỌC THUẬT

Sự phát triển mạnh mẽ của các mô hình ngôn ngữ lớn (Large Language Models — LLM) đang chuyển dịch sâu sắc cách kỹ sư phần mềm xây dựng sản phẩm: từ lập trình thủ công hoàn toàn sang quy trình **AI-Assisted Software Engineering (Vibecoding có kỷ luật)** — nơi AI tham gia xuyên suốt từ phân tích yêu cầu, thiết kế hệ thống, sinh mã, tái cấu trúc, kiểm thử đến tài liệu hóa, còn con người giữ vai trò kiến trúc sư, kiểm chứng chất lượng và chịu trách nhiệm cuối cùng.

Trong khuôn khổ học phần **CS2028 — AI Product Development: End to End (Chuyên đề 4)**, nhóm phát triển nền tảng học tiếng Nhật đa nền tảng **Kanji Nest / KanjiSmart** (chạy đồng nhất trên Web, Android, iOS) kết hợp cả hai chiều: **(1) Quy trình phát triển End-to-End có AI hỗ trợ** (áp dụng Context Engineering, Spec-Driven Development, Custom Skills và vòng lặp kiểm chứng liên tục) và **(2) Các tính năng AI chạy trực tiếp trong sản phẩm** (AI Speaking Interview & Roleplay 3D với Gemini + Whisper + TTS, AI Reading từ từ vựng SRS, AI Writing Grader, AI Flashcard Extractor, YouTube Shadowing + Kuromoji NLP, Nhận diện viết tay Kanji).

> **Cam kết minh bạch phạm vi kế thừa:** Nền tảng Kanji Nest / KanjiSmart kế thừa lõi sản phẩm đa nền tảng mà hai thành viên cùng xây dựng trong quá trình học tập tại VKU (`kanji_recognizer`). Riêng trong học phần **CS2028**, báo cáo này được biên soạn **độc lập, bám sát hoàn toàn 9 chương và 4 chuẩn đầu ra (CLO1–CLO4)** của đề cương CS2028, tập trung chứng minh năng lực **Prompt & Context Engineering, AI-Assisted SDLC, kiểm chứng và chủ động phát hiện/sửa lỗi đầu ra AI, đánh giá rủi ro/Responsible AI, tự phản biện nợ kỹ thuật và phối hợp nhóm thực tế**.

---

## MỤC LỤC

- **CHƯƠNG 1.** Tổng quan đề tài, AI trong vòng đời phát triển phần mềm (SDLC) & Định vị sản phẩm *(Ch. 1 · CLO1)*
- **CHƯƠNG 2.** Prompt Engineering, Context Engineering & Quy trình Spec-Driven Development *(Ch. 2 · CLO2)*
- **CHƯƠNG 3.** Phân tích yêu cầu, Thiết kế sản phẩm & Kiến trúc hệ thống *(Ch. 3, 4, 5 · CLO2, CLO3)*
- **CHƯƠNG 4.** Triển khai sản phẩm với AI Coding, Tích hợp AI Runtime & Refactoring *(Ch. 6, 7 · CLO2, CLO3, CLO4)*
- **CHƯƠNG 5.** Kiểm thử, Kiểm chứng kết quả AI, Bảo mật, Responsible AI & Tự phản biện kỹ thuật *(Ch. 1.4, 8 · CLO1, CLO3)*
- **CHƯƠNG 6.** Triển khai thực tế, Kết quả đạt được, Phân công nhóm & Hướng phát triển *(Ch. 9, 10 · CLO4)*
- **PHỤ LỤC.** Hệ thống hồ sơ minh chứng kèm theo trong kho mã nguồn (`docs/cs2028/`)

---

## CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI & VAI TRÒ CỦA AI TRONG SDLC

### 1.1. Bối cảnh & Bài toán thực tế
Người Việt học tiếng Nhật (từ JLPT N5 đến N1, du học, ứng tuyển kỹ sư IT tại Nhật) thường gặp 4 rào cản lớn khi sử dụng các công cụ hiện có:
1. **Phân mảnh công cụ:** Phải chuyển qua lại giữa Anki (flashcard), Mazii/Jisho (tra từ), YouTube (luyện nghe shadowing), ChatGPT (luyện nói/viết) và các game học từ rời rạc — dữ liệu học tập không liên thông.
2. **Phụ thuộc mạng Internet:** Nhiều ứng dụng web không hoạt động ổn định khi mất mạng, hoặc mất dữ liệu/xung đột khi học trên cả máy tính và điện thoại.
3. **Thiếu môi trường luyện nói & phản xạ chuẩn Nhật:** Người học ít có cơ hội luyện phỏng vấn xin việc (自己紹介, 自己PR, câu hỏi đào sâu CV) hay tình huống công sở/đời sống (Horenso, Nhà hàng, Phòng khám) kèm chấm điểm kính ngữ (Keigo) và cấu trúc câu.
4. **Chi phí và độ tin cậy của tính năng AI:** Gọi trực tiếp LLM cho mọi thao tác dễ phát sinh ảo giác (hallucination), sai định dạng JSON và tốn chi phí API nếu thiếu cơ chế cache và quota.

### 1.2. Mục tiêu & Định vị sản phẩm: Kết hợp AI-Assisted Development và AI-Powered Product
Đối chiếu khái niệm **AI-Assisted vs AI-Native** (Chương 1.2), Kanji Nest / KanjiSmart được định vị theo **mô hình lai có kiểm soát**:
- **Ở góc độ quy trình xây dựng (AI-Assisted SDLC):** Dùng hệ sinh thái Generative AI coding agents theo kiến trúc ngữ cảnh chặt chẽ (`AGENTS.md`, Constitution v2.1.0, 11 custom Skills, Spec Kit) để tăng tốc toàn bộ chu trình từ PRD → Thiết kế UML/DB → Lập trình đa nền tảng → Review/Refactor → Unit Test → Tài liệu hóa.
- **Ở góc độ kiến trúc sản phẩm (Hybrid Deterministic + AI-Powered):**
  - **Lõi tất định (Deterministic Core):** Lưu trữ Local-first, đồng bộ hai chiều Last-Write-Wins + Tombstone, thuật toán lặp lại ngắt quãng **Anki Modified SM-2**, chấm điểm Typing Quiz, tách từ tiếng Nhật bằng **Kuromoji**, nhận diện nét vẽ **KanjiCanvas**, phân quyền RBAC và xử lý webhook thanh toán **SePay VietQR** — đảm bảo chính xác 100%, tốc độ tức thì và chi phí 0đ.
  - **Tầng AI Thông minh (Generative AI Layer):** Phỏng vấn & Roleplay 3D (Google Gemini Flash + Local Faster-Whisper STT + TTS), Sinh bài đọc hiểu từ chính các từ vựng SRS đến hạn, Chấm bài viết theo rubric Sensei, Trích xuất Flashcard tự động & gợi ý Mnemonic.

### 1.3. Quy mô sản phẩm hoàn thiện (tại nhánh `main`, mốc code `f6b1e27`)
- **Mã nguồn theo dõi trên Git:** **245 tệp TypeScript/TSX** với **77.193 dòng mã** (`backend/src`: 20.505 dòng; `backend/tests`: **12 files / 831 dòng**; `mobile/app`: 27.652 dòng; `mobile/src`: 28.076 dòng; `packages/`: 3 file / 129 dòng), chỉ 7 lần dùng `any` và 0 `@ts-ignore`.
- **Lịch sử & Tài liệu hóa:** 236+ commits trên nhánh `main`, **10 Pull Requests** (`PR #1`–`#10`), 6 bản ghi Quyết định Kiến trúc (ADR 0001–0006), 5 bộ đặc tả Spec Kit (`specs/001`–`005`), **46 sơ đồ PlantUML/PNG** và **30 ảnh chụp màn hình** lưu trực tiếp tại [`docs/cs2028/evidence/`](./evidence/README.md), kèm pipeline CI tại [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).

---

## CHƯƠNG 2. PROMPT ENGINEERING, CONTEXT ENGINEERING & SPEC-DRIVEN DEVELOPMENT

### 2.1. Giải quyết giới hạn Context Window bằng Kiến trúc Ngữ cảnh 4 tầng (Chương 1.5 & 2.4)
Với dự án gần 80.000 dòng code trải dài trên Backend, Mobile/Web và Shared Packages, việc "dán toàn bộ dự án vào prompt" vượt xa Context Window hiệu dụng và làm tăng mạnh tỷ lệ ảo giác. Nhóm thiết kế **4 tầng Context Engineering** lưu trực tiếp trong repo:

1. **Tầng Entrypoint & Bất biến (`AGENTS.md`, `CLAUDE.md`):** Quy định lệnh build/test, khóa phiên bản TypeScript 6.0.3 (ADR 0002), 12 quy tắc Clean Code, nguyên tắc bảo mật repo public và bất biến tên trường `LocalFolder` / `LocalVocabulary`.
2. **Tầng Hiến pháp & Ngôn ngữ chung (`.specify/memory/constitution.md` v2.1.0, `CONTEXT.md`):** Khóa 6 nguyên tắc kiến trúc (One Shared Interface, Thin Platform Adapters, Local-First & LWW Sync, Recoverable Data, Evidence of Parity, Security/Quotas/Server-Enforced Boundaries) và từ điển miền thống nhất (Ubiquitous Language) giúp AI không đặt tên lệch giữa các phiên.
3. **Tầng Kỹ năng chuyên biệt (`.agents/skills/` — 11 skills):**
   - `ui-design/SKILL.md`: Quy chuẩn FSD, checklist bắt buộc 4 trạng thái UI (loading/empty/error/success), Accessibility & responsive.
   - `backend-design/SKILL.md`: Quy chuẩn 7 bước xây dựng API Fastify + Zod + Kysely + Transaction + Idempotency.
   - 9 skills Spec Kit (`speckit-constitution`, `speckit-specify`, `speckit-clarify`, `speckit-plan`, `speckit-tasks`, `speckit-checklist`, `speckit-analyze`, `speckit-implement`, `speckit-converge`).
   - Cả 2 skill lõi `ui-design` và `backend-design` đều được tự kiểm đạt chuẩn `agentskills.io` (`docs/context/decisions-log.md` §3).
4. **Tầng Bàn giao liên phiên (`PROGRESS.md`, `docs/context/decisions-log.md`):** Lưu vết từng bước hoàn thành, file đã chạm, kết quả chạy lệnh thực tế và danh sách TBD để đổi agent/thành viên giữa chừng không đứt ngữ cảnh.

### 2.2. Kỹ thuật Prompt Engineering & Structured Outputs trong lõi sản phẩm (Chương 2.2–2.6)
Trong phân hệ AI Speaking & Roleplay 3D (`backend/src/services/interview.service.ts`) và AI Study (`ai-study.service.ts`), nhóm áp dụng đồng bộ 5 kỹ thuật Prompt Engineering nâng cao:
- **Role & Boundary Locking:** Tách rõ vai diễn `aiRoleLabel` (Nhà tuyển dụng / Nhân viên nhà hàng / Bác sĩ / PM) và `learnerRoleLabel` (Ứng viên / Khách hàng / Bệnh nhân / Nhân viên), tránh việc AI tự chấm câu nói của chính mình.
- **Negative Constraints & Few-Shot Anti-Metagaming:** Bổ sung quy tắc cấm tuyệt đối NPC tự nhắc đến dị ứng/triệu chứng nằm trong ghi chú bối cảnh nếu người học chưa hề nói ra trong `history` (commit `2591d56`), và cấm nhân viên tự tua thời gian 2 cảnh trong 1 lượt (commit `3cb5c8c`).
- **Context-Aware STT Homophone Disambiguation:** Hướng dẫn LLM tự suy luận sửa lỗi Kanji đồng âm do Faster-Whisper gây ra (ví dụ `酒定食` → `鮭定食`, `賞状` → `症状`) và không trừ điểm oan ngữ pháp người học (commit `1d55520`).
- **Multi-Rubric Dynamic Evaluation:** Tự động chọn đúng 1 trong 5 bộ tiêu chí chấm điểm (`PREP`, `STAR`, `HORENSO`, `SERVICE`, `MEDICAL`) phù hợp tình huống và giai đoạn hội thoại, kết hợp cờ điều khiển luồng `advanceStage: boolean`.
- **Structured JSON Outputs & Model Waterfall:** Cấu hình `responseMimeType: 'application/json'`, lọc bỏ các khối `thought: true` khỏi phản hồi Gemini (commit `eb253cf`), và định tuyến qua chuỗi 4 model (`GEMINI_MODEL_CHAIN`) có cơ chế cooldown tự động khi gặp HTTP `429` hoặc `503`.

### 2.3. Tổng hợp bằng chứng tinh chỉnh Prompt & Bắt lỗi AI
Nhóm ghi chép chi tiết **10 Case Study thực tế** kèm mã commit Git tại phụ lục [`docs/cs2028/AI_USAGE_AND_PROMPT_LOG.md`](./AI_USAGE_AND_PROMPT_LOG.md). Dưới đây là tóm tắt các trường hợp tiêu biểu nhất:

| Case | Commit | Lỗi AI / Thiết kế v1 phát hiện | Giải pháp tinh chỉnh v2 |
|---|---|---|---|
| **Gemini Thought-Token** | `eb253cf` | Model trả phần `thought: true` làm cắt cụt/hỏng JSON parse | Lọc `!p.thought`, trích khối `{...}`, thêm model waterfall + cooldown |
| **NPC Metagaming** | `2591d56` | NPC tự nói thông tin bối cảnh chưa được nói; tự chấm câu của NPC | Thêm luật `NO METAGAMING`, negative example, khóa `learnerRoleLabel` |
| **Waiter Self-Timeskip** | `3cb5c8c` | NPC gộp cảnh nhận đơn + bưng đồ + tính tiền trong 1 lượt | Tách chỉ dẫn từng stage, thực đơn cố định, thêm `advanceStage` |
| **Whisper Homophones** | `1d55520` | STT nhầm Kanji đồng âm khiến AI chấm sai oan người học | Xây cơ chế disambiguation 3 lớp (hotwords + post-fix + prompt rule 0) |
| **AI-Slop UI & Copy** | `5e44a04`, `3ea41f6` | UI lạm dụng emoji, lộ công thức nội bộ, văn bản thừa | AI Design Review, chuyển sang SVG chuẩn, progressive disclosure |
| **Quota & Job Recovery** | `3924330` | Trừ quota trước khi AI xong; bấm F5 mất kết quả đang sinh | Trừ quota sau khi hoàn tất; lưu trạng thái `user_ai_jobs` để recover |
| **TTS/Mic Resource Leak** | `171d238` | Chuyển tab khi đang nói khiến TTS/mic tiếp tục chạy ngầm | Teardown cứng audio, mic stream và timers trên blur/route/unmount |
| **FK Violation 500→400** | `PROGRESS.md` (BE-1) | Gửi `vocabularyId` lạ trong quiz trả nhầm HTTP 500 | Pre-check `selectExistingIds` + bắt mã PG `23503` → trả 400 + unit test |

---

## CHƯƠNG 3. PHÂN TÍCH YÊU CẦU, THIẾT KẾ SẢN PHẨM & KIẾN TRÚC HỆ THỐNG

### 3.1. Phân tích yêu cầu & Cấu trúc 5 Phân hệ chức năng (Chương 3)
Từ bước Product Discovery ban đầu (`docs/prd.md`, `docs/reference/kotobase-feature-audit.md`, `nihongo-app-audit.md`), hệ thống được chuẩn hóa thành 5 phân hệ khép kín trong `MASTER_PLAN.md` và `specs/001`–`005`:
1. **Phân hệ 1 (`001`) — Local-First Workspace & Two-Way Smart Sync:** Cây thư mục lồng nhau, CRUD từ vựng chống trùng (`word + reading`), đồng bộ hai chiều `POST /api/sync/push` + `GET /api/sync/pull` theo nguyên tắc LWW (`updated_at`) và Tombstone (`deleted_at`), cùng cơ chế `offline-sync.ts` tự xả hàng đợi khi có mạng trở lại (`6b26305`).
2. **Phân hệ 2 (`002`) — Learning Hub & Core Study:** Onboarding 3 bước, Home Dashboard với Shiba mascot, bộ đếm thời gian học (heartbeat có chống AFK), heatmap 52 tuần, Daily Challenge 5 câu, Từ điển tích hợp Kuromoji, Bài học JLPT N5–N1 kèm tài liệu PDF, Flashcard 3 chế độ (Normal / Progress / Anki SM-2), Typing Quiz, Ngữ pháp JLPT (`grammar/study.tsx`) và AI Reading.
3. **Phân hệ 3 (`003`) — Auth, RBAC & Multiplayer Games:** Đăng ký/đăng nhập `scrypt` salted hash, Google OAuth (Web + Android), JWT phân tách cổng `user`/`admin`, Đấu trường Multiplayer WebSocket kiểu KotobaWeb (`/api/games/ws/:roomCode`) và 2 arcade đơn (Shiba Boss Raid, Kaiten Sushi 60fps).
4. **Phân hệ 4 (`004`) — AI Speaking 3D, YouTube Shadowing & Kanji Handwriting:** Phòng phỏng vấn & roleplay 3D (Three.js + Gemini + Faster-Whisper + TTS), YouTube Shadowing qua **Supadata API + Neon DB cache + hạn mức 2 link tùy chỉnh/ngày**, vẽ tay nhận diện Kanji (`HandwritingModal`) và AI Writing Grader.
5. **Phân hệ 5 (`005`) — Membership, Xu KS, SePay VietQR & Admin Portal:** Gói `Free / Plus / Pro`, thưởng Xu KS & đổi vật phẩm, thanh toán chuyển khoản VietQR tự động xác nhận idempotent qua webhook SePay, Cổng Quản trị (`/admin`) quản lý người dùng, đơn hàng, gói cước, bài học, từ vựng, ngữ pháp, shadowing kèm `AdminPagination` và `admin_audit_logs`.

### 3.2. Thiết kế Trải nghiệm & Giao diện (Chương 4)
- **Hệ thống thiết kế thống nhất:** Sử dụng bảng màu **Matcha–Torii** (`mobile/src/theme/nihongo-theme.ts`), hỗ trợ responsive xuyên suốt từ màn hình điện thoại (Floating Bottom Dock) tới màn hình desktop (Desktop Sidebar trong `AppShell.tsx`), kèm hệ thống biểu tượng SVG tùy biến (`AppIcons.tsx`) và bộ tài nguyên nhận diện hoàn chỉnh (`icon.png`, `adaptive-icon.png`, `splash.png`).
- **Trải qua vòng AI Design Review:** Loại bỏ các lỗi UI phổ biến do AI sinh (AI-slop, lỗi đè khung trên Yoga engine native, tự động phát TTS ngoài ý muốn khi bấm đáp án).

### 3.3. Kiến trúc hệ thống, Mô hình hóa UML & Cơ sở dữ liệu (Chương 5)
Hệ thống áp dụng kiến trúc **Universal Monorepo** với 3 khối rõ ràng:
- **Client đa nền tảng (`mobile/`):** Expo ~58 + React Native 0.88 + React 19.3 + Expo Router (xuất Web tĩnh cho Vercel và build APK/iOS qua EAS Build), tách Thin Platform Adapters (`.web.tsx` vs native cho audio, mic, handwriting, drag-drop, network status).
- **Shared Core (`packages/contracts/`, `packages/core/`):** Dùng chung DTO hợp đồng (`study.ts`) và hàm lọc/chấm thuần (`filter-vocabulary.ts`, `grade.ts` — 129 dòng), kết hợp lõi SM-2 và LWW sync tại `backend/src/services/` & `mobile/src/`.
- **API & Real-Time Server (`backend/`):** Node.js 24.14.1 LTS + TypeScript 6.0.3 + Fastify 5.12.5 + `@fastify/websocket` + Zod 4.6.5 + Kysely 0.29.6 + PostgreSQL 18.4 (Neon Serverless). Toàn bộ 18 nhóm route HTTP/WS được gắn dưới `/api/*` kèm `/health`.
- **Mô hình hóa UML & CSDL:** Hoàn thiện bộ **46 sơ đồ PlantUML** (Use Case tổng quát & chi tiết, Activity, Sequence cho Google OAuth / LWW Sync / Shadowing Supadata / AI Interview / WebSocket Game / SePay VietQR, Class Diagram) lưu trực tiếp trên Git tại [`docs/cs2028/evidence/plantuml/`](./evidence/plantuml/) và xuất PNG tại [`docs/cs2028/evidence/uml/`](./evidence/uml/); thiết kế cơ sở dữ liệu quan hệ PostgreSQL gồm **24 bảng lõi** trong `docs/database/schema.sql` cùng **11 bảng nội dung/cache mở rộng** (đã rà soát schema drift tại Chương 5).

---

## CHƯƠNG 4. TRIỂN KHAI SẢN PHẨM VỚI AI CODING & REFACTORING

### 4.1. Quy trình AI Pair Programming & Kiểm soát chất lượng mã nguồn (Chương 6)
Thay vì để AI sinh hàng loạt file không kiểm soát, nhóm áp dụng vòng lặp **Spec/Context → Implement slice → Static Typecheck (`tsc --noEmit`) → Unit Test / Live QA → Checkpoint (`PROGRESS.md`) → Commit/PR**.
- Nhờ khóa TypeScript 6.0.3 ở cả 3 gói (`backend/`, `mobile/`, `packages/`), toàn bộ lỗi lệch hợp đồng API hoặc kiểu dữ liệu được phát hiện ngay tại bước compile mà không lọt lên production.
- Quá trình tích hợp các dịch vụ ngoài (Gemini, Whisper, Supadata, Google OAuth Web/Android, SePay VietQR) được tách gọn theo dịch vụ độc lập kèm cơ chế fallback an toàn khi thiếu khóa cấu hình (như chế độ mẫu khi chưa cấu hình `GEMINI_API_KEY`).

### 4.2. Hoạt động Refactoring & Tối ưu hiệu năng với AI (Chương 7)
Các đợt tái cấu trúc tiêu biểu được ghi nhận rõ trong Git history:
- **Tối ưu hiệu năng đồ họa 60fps (`5ecd575`, `09f3cda`):** Di chuyển hoạt ảnh băng chuyền Kaiten Sushi từ `setInterval` cập nhật state React sang `Animated.timing` chạy trên native driver, loại bỏ hiện tượng drop frame trên điện thoại tầm trung.
- **Chuẩn hóa UI Admin & loại bỏ trùng lặp (`e476e8f`, `a03afb7`):** Đồng nhất giao diện phẳng cho Admin Portal và tách component phân trang dùng chung `AdminPagination.tsx` áp dụng đồng loạt cho 5 tab quản trị (`Overview`, `Users`, `Lessons`, `Shadowing`, `Grammar`, `Subscriptions`).
- **Cô lập dữ liệu đa người dùng (`f898268`, `bd61d55`):** Rà soát và sửa lỗi rò rỉ cache cục bộ khi đổi tài khoản bằng cách gắn phạm vi theo `userId` (JWT) cho bộ đếm thời gian học, streak, profile, thư mục và từ vựng.
- **Xây dựng lớp Offline Auto-Sync tập trung (`6b26305`):** Tập trung hóa 3 luồng đồng bộ rời rạc (thư viện từ vựng, heartbeat học tập, tiến độ ngữ pháp) vào `offline-sync.ts` có khóa `inflightFlush` chống chạy song song trùng lặp.

---

## CHƯƠNG 5. KIỂM THỬ, BẢO MẬT, RESPONSIBLE AI & TỰ PHẢN BIỆN KỸ THUẬT

*(Chi tiết đầy đủ bảng test cases, lệnh chạy và phân tích rủi ro nằm tại [`docs/cs2028/VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md`](./VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md).)*

### 5.1. Kết quả Kiểm chứng thực chạy & CI Tự động (Chương 8)
- `npm run typecheck --prefix backend` & `npm run build --prefix backend`: **PASS (Exit 0 — 0 lỗi kiểu)** trên 90 file backend.
- `npm run typecheck --prefix mobile`: **PASS (Exit 0 — 0 lỗi kiểu)** trên 140 file Expo client.
- `npm test --prefix backend` *(chạy trực tiếp trên bản clone sạch không cần `.env`)*: **PASS (Exit 0 — 12/12 suites, 70/70 tests PASS trong ~1.7s)** phủ các thuật toán cốt lõi lẫn tầng bảo mật & AI: `srs.service` (22), `quiz.service` (8), `tts.service` (7), `sync.service` (5), `auth.service` (5 — scrypt + JWT + portal), `gemini-client` (4 — thought-token + cooldown mock), `interview.service` (4 — filler + 5 rubrics), `database-safety.test.ts` (4 — `test:guard` PASS), `errors` (3), `kanji-recognizer` (3), `tokenizer` (3), `content-validators` (2). Toàn bộ chạy tự động trên GitHub Actions ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)).
- **Kiểm thử hệ thống & chấp nhận (System / UAT):** Xác nhận 12 kịch bản luồng chính (TC-01 → TC-12) trên Web & Mobile, minh chứng trực tiếp trên Git bằng **30 ảnh chụp màn hình thực tế** tại [`docs/cs2028/evidence/screens/`](./evidence/screens/).

### 5.2. Đánh giá Bảo mật, Quyền riêng tư & Responsible AI (CLO1 & Mục 2.2.1)
1. **Không hardcode API key / DB URL & Bảo vệ PII:** Quét tĩnh toàn bộ mã nguồn ghi nhận 0 secret rò rỉ và đã gỡ bỏ các tệp tài liệu cũ có chứa SĐT cá nhân khỏi kho công khai; mật khẩu băm `scrypt` + salt riêng từng user và so khớp `timingSafeEqual`; tách biệt cổng JWT `user` vs `admin` kèm `admin_audit_logs`.
2. **Kiểm soát Hallucination có cấu trúc:** Giữ toàn bộ logic tài chính, phân quyền, SRS, đồng bộ LWW và phân tách từ Kuromoji ở tầng tất định; bọc mọi lệnh gọi Gemini bằng JSON mode, thought-token filter, anti-metagaming và sanitize dữ liệu.
3. **Bảo vệ chi phí & Quyền riêng tư:** Ưu tiên Local Faster-Whisper cho giọng nói, hủy mic/audio ngay khi rời phòng nói, cache transcript/dịch trên Neon DB và áp quota server-side theo gói Free/Plus/Pro.

### 5.3. Tự phản biện Nợ kỹ thuật & Rủi ro còn tồn đọng (Systematic Critique — CLO3)
Nhóm chủ động kiểm toán nghiêm khắc chính mã nguồn của mình và ghi nhận **8 hạng mục cần hoàn thiện ở chu kỳ bảo trì tiếp theo** (chi tiết đầy đủ tại [`VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md`](./VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md)):
1. **RISK-01 (P0 — Bảo mật `JWT_SECRET`):** `auth.service.ts:25` có fallback dev hardcode và chưa khai báo bắt buộc `JWT_SECRET` trong `env.ts` và `render.yaml`.
2. **RISK-02 (P0 — Thanh toán, Webhook & AI Quota):** `checkout/confirm` và `demo-checkout` chưa chặn theo `NODE_ENV === 'production'`; webhook SePay đang fail-open nếu thiếu `SEPAY_WEBHOOK_API_KEY` và so sánh bằng `!==`; `ai-study.routes.ts` cho phép request không có `Authorization` bỏ qua quota; một số route `membership.routes.ts` dùng `extractBearerUser` (chưa kiểm `isBanned`); CORS mở rộng `*.vercel.app`.
3. **RISK-03 (P1 — Mở rộng Integration/Client Test):** Đã xử lý lỗi clone sạch (`vitest.config.ts`), khôi phục `test:guard` và nâng lên **70/70 tests** (gồm Auth, Gemini mock, Interview rubrics); tiếp tục mở rộng integration test với Postgres thật (SePay webhook, quota) và client test (`mobile/`, `packages/core`).
4. **RISK-04 (P1 — Layered Architecture Drift):** 6/18 route bỏ qua controller, 11/26 service dùng `pool.query`, `transcript.controller.ts` viết SQL/Gemini trực tiếp, `ai-study.service.ts` tự viết lại công thức SM-2, và còn dead route `kanji.routes.ts`.
5. **RISK-05 (P1 — Schema Drift):** **11 bảng tạo runtime** (gồm cả `ja_vi_translation_cache` và `user_grammar_progress`) chưa hợp nhất về `docs/database/schema.sql`.
6. **RISK-06 (P2 — God Files):** 15 file vượt 1.200 dòng (đứng đầu `flashcard-quiz.tsx` **4.067 dòng**, `membership.service.ts` **2.778 dòng**, `grammar/index.tsx` **2.582 dòng**, `speaking/room.tsx` **2.215 dòng**).
7. **RISK-07 & RISK-08 (P2 — ESLint thật & Prompt Eval Benchmark):** Cần cài ESLint 9 thật thay alias `tsc --noEmit` và xây dựng bộ golden dataset chạy prompt eval định kỳ cho `interview.service.ts` / `ai-study.service.ts`.

---

## CHƯƠNG 6. TRIỂN KHAI THỰC TẾ, PHÂN CÔNG NHÓM & HƯỚNG PHÁT TRIỂN

### 6.1. Hạ tầng triển khai thực tế (Deployment Topology)
Sản phẩm đã được cấu hình triển khai đầy đủ trên hạ tầng cloud hiện đại:
- **Web Frontend:** Expo Static Web Export trên **Vercel** (`mobile/vercel.json`).
- **Mobile App (Android):** Đóng gói APK qua **Expo EAS Build** (`mobile/eas.json`, `com.kanjismart.app`, đã cấu hình Google Android OAuth intent filter, icon và splash screen).
- **Backend API & WebSocket:** Triển khai trên **Render Web Service** (`render.yaml`, Node 24.14.1, Singapore region, health check `/health`).
- **Cơ sở dữ liệu:** **Neon Serverless PostgreSQL 18.4** (`neon.ts`).

### 6.2. Phân công công việc & Phối hợp nhóm (CLO4)
*(Chi tiết minh chứng từng commit xem tại [`docs/cs2028/TEAM_CONTRIBUTION_LOG.md`](./TEAM_CONTRIBUTION_LOG.md).)*

| Thành viên | MSSV | Thống kê Git (`main` @ `f6b1e27`) | Phạm vi phụ trách chính | Tỷ lệ đóng góp (Code / Tổng thể) |
|---|---|---|---|---|
| **Võ Gia Lượng** | `23IT153` | 200 atomic commits (`+132.989 / -28.032`) | Kiến trúc lõi, Context Engineering & Spec Kit, Backend Core (SM-2/Sync/Games WS/AI Suite/3D Speaking/Admin CMS), Unit Tests, QA & Tài liệu CS2028 | **~78% LOC / ~65% tổng thể** |
| **Huỳnh Kim Nam** | `23IT172` | 32 batched commits & PR #1–#10 (`+23.711 / -25.783`, gồm `-23.273` từ `50b47bf`) | Quản trị repo/PR & DevOps (Render, Vercel, Neon, EAS APK), Google OAuth (Web/Android), SePay VietQR Webhook, YouTube Shadowing + Supadata/Neon Cache + Quota 2/ngày, Kanji Handwriting, Offline Auto-Sync, Grammar Study & Admin Pagination | **~22% LOC / ~35% tổng thể** |

### 6.3. Kết luận & Hướng phát triển
Qua học phần **CS2028**, nhóm đã chứng minh được khả năng đưa một ý tưởng phức tạp từ giai đoạn phân tích bài toán đến một **sản phẩm phần mềm đa nền tảng tích hợp AI hoàn chỉnh, có thể sử dụng thực tế** thông qua quy trình AI-Assisted Engineering bài bản. Bài học lớn nhất nhóm đúc kết là: **AI chỉ phát huy sức mạnh bền vững khi đi kèm Context Engineering rõ ràng, kiểm chứng tự động chặt chẽ và tư duy phản biện kỹ thuật không khoan nhượng của kỹ sư phần mềm.**

**Hướng phát triển tiếp theo:**
1. Hoàn tất toàn bộ 6 hạng mục trong Risk Register (trước hết là khóa cứng `JWT_SECRET` P0, khôi phục `test:guard` và nâng độ phủ automated test lên >70% cho các luồng quan trọng).
2. Tách các God Files lớn và áp dụng GitHub Actions CI/CD tự động kiểm thử trước khi gộp PR.
3. Mở rộng mô hình nhận diện viết tay Kanji theo thứ tự nét (stroke-order feedback) và hỗ trợ phát hành chính thức lên Google Play / App Store.

---

## TÀI LIỆU THAM KHẢO

1. Tom Taulli (2024), *AI-Assisted Programming: Better Planning, Coding, Testing, and Deployment*, O'Reilly Media.
2. Huyen Chip (2024), *AI Engineering: Building Applications with Foundation Models*, O'Reilly Media.
3. James Phoenix & Mike Taylor (2024), *Prompt Engineering for Generative AI*, O'Reilly Media.
4. Martin Kleppmann et al. (2019), *Local-First Software: You Own Your Data, in spite of the Cloud*, ACM Onward!
5. Piotr Woźniak (1990), *SuperMemo 2 (SM-2) Algorithm*, SuperMemo World.
6. Tài liệu chính thức: Fastify 5, Kysely, Expo / React Native, Google Gemini API, Supadata API, Kuromoji, PostgreSQL 18.

---

## PHỤ LỤC HỒ SƠ MINH CHỨNG TRONG REPO (`docs/cs2028/`)

1. [`AI_USAGE_AND_PROMPT_LOG.md`](./AI_USAGE_AND_PROMPT_LOG.md) — Nhật ký sử dụng AI, Context Engineering & 10 Case Study Prompt Iteration.
2. [`VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md`](./VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md) — Kết quả kiểm chứng thực chạy, Ma trận Test Cases, Responsible AI & Risk Register.
3. [`TEAM_CONTRIBUTION_LOG.md`](./TEAM_CONTRIBUTION_LOG.md) — Nhật ký phối hợp nhóm, thống kê Git & phân bổ module chi tiết.
4. [`PRESENTATION_SLIDES_AND_DEFENSE.md`](./PRESENTATION_SLIDES_AND_DEFENSE.md) — Đề cương 16 slide, Kịch bản Live Demo 5 phút & Ngân hàng 12 câu hỏi phản biện.
5. [`slides.html`](./slides.html) — Bộ slide tương tác 16 trang trình chiếu trực tiếp (hỗ trợ xuất PDF).
6. [`evidence/README.md`](./evidence/README.md) — Kho minh chứng trực tiếp trên Git gồm **46 sơ đồ PlantUML/PNG** và **30 ảnh chụp màn hình sản phẩm**.
7. [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — Pipeline GitHub Actions CI tự động kiểm tra Backend/Mobile typecheck, build, **70 unit/guard tests** (không cần `.env`) và `test:guard`.
