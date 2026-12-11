# NHẬT KÝ SỬ DỤNG AI, CONTEXT ENGINEERING & PROMPT ITERATION LOG

> **Học phần:** CS2028 — AI Product Development: End to End (Chuyên đề 4)  
> **Dự án:** Kanji Nest / KanjiSmart (`kanji_recognizer`)  
> **Nhóm thực hiện:** Võ Gia Lượng (23IT153) · Huỳnh Kim Nam (23IT172) — Lớp 23JIT, VKU  
> **Phiên bản đối chiếu mã nguồn:** Commit `f6b1e27` (nhánh `main`, tổng 232 commits, PR #1–#10)  
> **Mục tiêu Rubric:** Cung cấp bằng chứng trực tiếp, có thể kiểm chứng qua Git history và mã nguồn cho **CLO2 (30%)** và **CLO3 (35%)**.

---

## 1. Chiến lược lựa chọn & phân vai công cụ AI theo từng pha SDLC (Chương 1–9)

Thay vì dùng AI theo kiểu hỏi-đáp rời rạc (ad-hoc prompting), nhóm xây dựng quy trình **AI-Assisted Software Engineering** gắn chặt với từng pha của vòng đời phát triển phần mềm (SDLC), đồng thời tách bạch ranh giới giữa **AI dùng để phát triển sản phẩm (Development-time AI)** và **AI chạy trong sản phẩm (Runtime AI)**.

### 1.1. Ma trận công cụ AI trong quy trình phát triển (Development-time AI)

| Pha SDLC (Đề cương CS2028) | Công cụ AI & Quy trình áp dụng | Artifact đầu ra trong repo | Cơ chế kiểm chứng của nhóm |
|---|---|---|---|
| **Ch. 2 — Context & Prompt Engineering** | Multi-agent context files + Custom Skills + Spec Kit | `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `PROGRESS.md`, `.specify/memory/constitution.md`, 11 skills trong `.agents/skills/` | Tự kiểm `SKILL.md` theo chuẩn `agentskills.io` (ghi nhận tại `docs/context/decisions-log.md` §3). |
| **Ch. 3 — Requirement Analysis & PRD** | AI đóng vai Solutions Architect / BA phân rã User Stories, Acceptance Criteria & Edge Cases | `docs/prd.md`, `docs/roadmap.md`, `MASTER_PLAN.md`, `specs/001`–`005` (`spec.md`, `checklists/requirements.md`) | Rà soát theo checklist nghiệp vụ, đối chiếu trực tiếp với ứng dụng tham khảo (`docs/reference/kotobase-feature-audit.md`, `nihongo-app-audit.md`). |
| **Ch. 4 — Product Design & UI/UX** | AI hỗ trợ thiết kế hệ thống token, responsive layout & review loại bỏ "AI-slop" | `specs/002-learning-hub-core-study/ui-design-system.md`, `mobile/src/theme/nihongo-theme.ts`, **30 ảnh chụp thực tế** tại [`docs/cs2028/evidence/screens/`](./evidence/screens/) | Kiểm tra thực tế 4 trạng thái UI (loading/empty/error/success), sửa lỗi tràn layout native Yoga (`913daf5`), dọn AI-slop (`5e44a04`, `3ea41f6`). |
| **Ch. 5 — Software Design & Architecture** | AI đề xuất kiến trúc FSD/Layered, ADR, lược đồ DB & sinh sơ đồ PlantUML | 6 ADR (`docs/adr/0001`–`0006`), `docs/database/schema.sql`, `docs/architecture/*.md`, **46 sơ đồ** trong [`docs/cs2028/evidence/plantuml/`](./evidence/plantuml/) và [`uml/`](./evidence/uml/) | Kiểm chạy `schema.sql` 2 lần liên tiếp (idempotent) trên PostgreSQL 18.4; khóa phiên bản phụ thuộc (ADR 0002). |
| **Ch. 6 — AI Coding & Pair Programming** | AI coding agents (Claude / Codex / Antigravity / Kilo) triển khai theo từng lát cắt nhỏ, có checkpoint bàn giao | **245 file TS/TSX** được theo dõi trên Git (`77.193` dòng: `backend/`, `mobile/`, `packages/`) | `tsc --noEmit` cả BE & Mobile sau từng bước; kiểm tra trực tiếp trên trình duyệt web, Expo Go và bản build APK; tự động hóa qua `.github/workflows/ci.yml`. |
| **Ch. 7 — Code Refactoring & Review** | Dùng AI phát hiện trùng lặp, dev leaks, copy rườm rà và tối ưu hiệu năng 60fps | Commits `3ea41f6`, `5e44a04`, `e476e8f`, `5ecd575`, `c867f0b` | So sánh hiệu năng thực tế (chuyển băng chuyền Sushi sang `Animated.timing` native driver `5ecd575`), đánh giá nợ kỹ thuật trung thực. |
| **Ch. 8 — Software Testing** | AI hỗ trợ viết deterministic unit tests & guard tests (SM-2, LWW sync, quiz grader, Kuromoji, Kanji stroke, TTS, validators, Auth crypto/JWT, Gemini thought-token/cooldown mock, Interview rubrics, DB safety guard) | `backend/tests/` (**12 files, 70 tests, 831 dòng**) | Chạy thực trên clone sạch không cần `.env`: `npm test` → **70/70 PASS** & `npm run test:guard` → **4/4 PASS**, tự động hóa trong `.github/workflows/ci.yml`. |
| **Ch. 9 — Technical Documentation** | AI tổng hợp README, hướng dẫn setup cho teammate, ADR & hồ sơ học phần CS2028 | `README.md`, `docs/setup-guide-for-teammate.md`, `docs/cs2028/*` | Rà soát chéo mọi lệnh chạy & đường dẫn file với thực tế repo (`f6b1e27`). |

### 1.2. Các thành phần AI chạy trong sản phẩm (Runtime AI)

| Tính năng AI trong sản phẩm | Model / Engine | File triển khai | Kỹ thuật Prompt & Reliability áp dụng |
|---|---|---|---|
| **AI Speaking Interview & Roleplay 3D** | Google Gemini Flash (model waterfall) + Local Faster-Whisper STT + TTS | `backend/src/services/interview.service.ts`, `gemini-client.ts`, `whisper.service.ts`, `tts.service.ts` | Roleplay persona locking, chống metagaming, chống timeskip, 5 khung rubric (`PREP`/`STAR`/`HORENSO`/`SERVICE`/`MEDICAL`), STT homophone disambiguation, JSON strict output. |
| **AI Reading từ từ vựng SRS** | Google Gemini JSON API | `backend/src/services/ai-study.service.ts` | Ràng buộc nhúng 100% tập từ vựng đến hạn (giữ nguyên Kanji), độ dài 180–260 ký tự, 3 câu trắc nghiệm JLPT + tự cập nhật lịch SM-2 sau khi hoàn thành. |
| **AI Writing Grader & Flashcard Extractor / Mnemonic** | Google Gemini JSON API | `backend/src/services/ai-study.service.ts` | Rubric chấm bài viết có cấu trúc, trích xuất bộ thẻ học từ văn bản/ảnh, bảo vệ quota server-side. |
| **Phân tách hình thái tiếng Nhật** | Kuromoji (deterministic NLP) | `backend/src/services/tokenizer.service.ts` | Không dùng LLM cho tác vụ tách từ/furigana để đảm bảo tốc độ, tất định và chi phí 0đ. |
| **Nhận diện chữ viết tay Kanji** | KanjiCanvas Stroke Engine | `backend/src/services/kanji-recognizer.service.ts` | Chuẩn hóa tọa độ nét vẽ `number[][][]`, kiểm chứng bằng unit test chữ `木` (`kanji-recognizer.service.test.ts`). |

---

## 2. Kiến trúc Context Engineering & Multi-Agent Handoff (Chương 2.4)

Điểm khác biệt quan trọng của dự án so với "vibecoding tự phát" là nhóm thiết kế một **hệ thống ngữ cảnh phân tầng (Layered Context Architecture)** nhằm giải quyết bài toán giới hạn Context Window (Chương 1.5) và mất ngữ cảnh khi chuyển đổi công cụ AI hoặc thành viên:

1. **Tầng 1 — Entrypoint & Bất biến hệ thống ([`AGENTS.md`](../../AGENTS.md), [`CLAUDE.md`](../../CLAUDE.md)):** Mọi AI agent bắt buộc đọc trước khi thao tác; khóa tech stack (Node 24.14.1, TypeScript 6.0.3 — ADR 0002), quy tắc bảo mật repo public, 12 quy tắc Clean Code và nguyên tắc giữ nguyên schema `LocalFolder` / `LocalVocabulary`.
2. **Tầng 2 — Ngôn ngữ chung & Hiến pháp ([`CONTEXT.md`](../../CONTEXT.md), [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md)):** Ngăn AI tự bịa thuật ngữ hoặc phá vỡ biên hệ thống (6 Nguyên tắc Hiến pháp từ *One Shared Interface*, *Thin Platform Adapters*, *Local-First & LWW* đến *Security, Quotas & Server-Enforced Boundaries*).
3. **Tầng 3 — Kỹ năng chuyên biệt theo miền (`.agents/skills/`):**
   - [`ui-design/SKILL.md`](../../.agents/skills/ui-design/SKILL.md): quy chuẩn Expo Universal (`mobile/`), checklist bắt buộc 4 trạng thái UI (loading/empty/error/success), an toàn Yoga native/60fps, No AI Slop, Accessibility & responsive.
   - [`backend-design/SKILL.md`](../../.agents/skills/backend-design/SKILL.md): quy trình 7 bước tạo endpoint, quy tắc transaction đa bảng, idempotency và sync versioning.
   - Bộ 9 skills `speckit-*` (`constitution`, `specify`, `clarify`, `plan`, `tasks`, `checklist`, `analyze`, `implement`, `converge`).
4. **Tầng 4 — Sổ bàn giao liên phiên ([`PROGRESS.md`](../../PROGRESS.md) & [`docs/context/decisions-log.md`](../context/decisions-log.md)):** Sau mỗi mục hoàn thành, ghi rõ file tạo/sửa, kết quả chạy lệnh kiểm chứng thực tế (`typecheck`, `test`, `build`) và việc còn treo để phiên AI kế tiếp nối mạch không bị ảo giác.

> **Ghi nhận minh bạch về giới hạn quy trình (Lesson Learned):** Ở giai đoạn tăng tốc nước rút cuối tháng 11/2026 (mở rộng nhanh từ MVP sang hệ sinh thái 5 phân hệ), một số tính năng mới được xây dựng nhanh trước rồi mới viết ngược Spec Kit (`6859819: reverse-engineered feature specs`) và chưa tách đủ lớp `controller`/`repository`. Nhóm ghi nhận thẳng thắn bài học này trong mục Phản biện kỹ thuật để hoàn thiện kỷ luật Spec-first ở các vòng tiếp theo.

---

## 3. 10 Case Study thực tế về Prompt Iteration & Phát hiện lỗi AI (CLO2 + CLO3)

Toàn bộ 10 tình huống dưới đây đều được trích xuất từ **lịch sử commit thực tế** và **mã nguồn hiện hành** của dự án, minh họa đầy đủ chu trình: **Prompt/Thiết kế v1 → Phát hiện lỗi/ảo giác của AI → Phản biện & Tinh chỉnh v2 → Kiểm chứng trước khi tích hợp**.

---

### Case 1 — Lỗi Gemini `thought` token làm vỡ chuỗi JSON (LLM Reliability)
- **Commit minh chứng:** `eb253cf` (*fix(speaking-3d): resolve live QA 3D framing/Kanban occlusion, door clipping, Gemini thought-token JSON truncation & Roleplay UX*)
- **File liên quan:** [`backend/src/services/gemini-client.ts`](../../backend/src/services/gemini-client.ts)
- **Bối cảnh & Thiết kế v1:** Ban đầu `callGeminiJson` chỉ nối toàn bộ `candidates[0].content.parts[].text` rồi gọi `JSON.parse()`, tin rằng đặt `responseMimeType: 'application/json'` là đủ.
- **Lỗi AI phát hiện khi test thực tế:** Các model dòng reasoning/flash đời mới trả về kèm các part có cờ `thought: true` (chuỗi suy luận nội bộ) trước câu trả lời JSON, khiến `rawText` chứa văn bản lẫn JSON hoặc chạm `maxOutputTokens` gây cắt cụt JSON → lỗi parse liên tục trong phòng phỏng vấn 3D.
- **Phản biện & Tinh chỉnh v2:**
  1. Lọc tường minh `allParts.filter((p) => !p.thought && typeof p.text === 'string')` trước khi ghép text.
  2. Bổ sung bước làm sạch markdown fence (```` ```json ````) và trích xuất từ dấu `{` đầu đến `}` cuối.
  3. Thiết kế cơ chế **Model Waterfall + Cooldown Map** (`GEMINI_MODEL_CHAIN`: `gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`), tự động cooldown 30 phút khi gặp HTTP `429` và 2 phút khi gặp `503`/timeout, kèm tùy chọn `options.models` mới nhất từ PR #9 (`a03afb7`).
- **Kết quả:** Tỷ lệ lỗi JSON parse trong luồng AI Speaking & AI Study giảm triệt để; hệ thống tự vượt lỗi rate-limit mà không gián đoạn người học.

---

### Case 2 — Lỗi NPC "đọc suy nghĩ" (Metagaming) và tự chấm nhầm vai trong AI Roleplay
- **Commit minh chứng:** `2591d56` (*fix(roleplay): prevent NPC mind-reading of unspoken context and lock evaluation to learner role*)
- **File liên quan:** [`backend/src/services/interview.service.ts`](../../backend/src/services/interview.service.ts#L521-L553)
- **Prompt v1 (thiếu ranh giới thông tin):** Đưa trực tiếp ghi chú bối cảnh của người học (ví dụ: *"khách dị ứng hải sản"*) vào prompt hệ thống mà không tách biệt quyền biết thông tin giữa NPC và người học.
- **Lỗi AI phát hiện khi đóng vai thực tế:**
  1. Dù khách hàng **chưa hề nói** mình dị ứng hải sản, NPC nhân viên nhà hàng vẫn tự nói *"先ほど海鮮が苦手と伺いましたが..."* (ảo giác ngữ cảnh / metagaming).
  2. Ở phần `betterJapanese` và `feedbackVi`, AI thỉnh thoảng tự viết lại và tự khen... chính câu thoại của NPC thay vì chấm câu của người học!
- **Tinh chỉnh Prompt v2 (Prompt Engineering kỹ thuật cao):**
  - Đổi tiêu đề khối dữ liệu thành *"Ghi chú bối cảnh / mục tiêu riêng của NGƯỜI HỌC (CHỈ để hiểu chủ đề chung — nhân vật AI KHÔNG ĐỌC ĐƯỢC SUY NGHĨ của người học)"*.
  - Bổ sung khối **`QUY TẮC BẮT BUỘC (KHÔNG ĐỌC SUY NGHĨ / NO METAGAMING)`** kèm **Negative Few-Shot Example** cấm rõ câu nói vi phạm.
  - Khóa cứng vai trò bằng 2 biến `aiRoleLabel` vs `learnerRoleLabel` và nhấn mạnh lặp lại ở từng tiêu chí chấm điểm (`CHO CHÍNH CÂU VỪA NÓI CỦA ${learnerRoleLabel} — tuyệt đối KHÔNG viết lời thoại của ${aiRoleLabel}`).
- **Kết quả:** NPC phản hồi tự nhiên theo đúng thông tin đã xuất hiện trong hội thoại; khung chấm điểm 100% tập trung vào câu nói của người học.

---

### Case 3 — Lỗi nhân viên nhà hàng tự "tua thời gian" & bỏ qua logic thực tế (Roleplay Hallucination)
- **Commit minh chứng:** `3cb5c8c` (*fix(roleplay): prevent waiter self-timeskip dialogue, enforce food allergy logic & natural meal transition*), `21c8273` (*add dynamic advanceStage branching*)
- **File liên quan:** [`backend/src/services/interview.service.ts`](../../backend/src/services/interview.service.ts#L450-L481)
- **Lỗi AI v1:** Khi khách vừa gọi món xong (bước 3), AI tự sinh 1 câu gộp 2 cảnh *"少々お待ちください……お待たせいたしました！お会計は…"* (tự phục vụ rồi tự tính tiền luôn trong một lượt), hoặc nhận những yêu cầu vô lý vật lý như *"cá hồi bỏ hải sản"*; ngoài ra nếu người học hỏi thêm câu phụ (*"Quán có món gì ngon?"*) mà hệ thống cứ tự tăng stage cứng sẽ bị nhảy cóc hội thoại.
- **Tinh chỉnh Prompt v2:**
  - Viết hướng dẫn chi tiết cho từng cặp `(scenarioId, stage)` kèm thực đơn giá cố định (`鮭定食 ¥1,100`, `カツ丼 ¥980`, ...) để bước 4 tính hóa đơn (`outcomeCard`) khớp tuyệt đối với món khách gọi.
  - Cấm tường minh self-timeskip và yêu cầu giữ logic nguyên liệu thực tế.
  - Thiết kế biến điều khiển **`advanceStage: boolean`** do LLM quyết định dựa trên tiêu chí hoàn thành hành động chính của từng bước, cho phép rẽ nhánh hội thoại tự nhiên (hỏi gợi ý, gọi thêm tráng miệng) trước khi chuyển giai đoạn.
- **Kết quả:** Luồng roleplay 4 bước (Nhà hàng, Phòng khám, Họp Horenso) mạch lạc, hóa đơn/đơn thuốc/biên bản cuối buổi phản ánh đúng dữ liệu phiên nói.

---

### Case 4 — Lỗi Whisper STT nhận nhầm chữ Kanji đồng âm tiếng Nhật
- **Commit minh chứng:** `1d55520` (*fix(stt): add 3-layer Japanese homophone disambiguation*), `b6e8ff9` (*fix PyAV 19 crash in local faster-whisper*)
- **File liên quan:** [`backend/src/services/interview.service.ts`](../../backend/src/services/interview.service.ts#L547), [`backend/src/services/whisper.service.ts`](../../backend/src/services/whisper.service.ts)
- **Lỗi AI/STT phát hiện:** Khi người học nói tiếng Nhật qua micro, Faster-Whisper thường chép sai các cặp Kanji đồng âm (ví dụ nói *"sake teishoku"* = `鮭定食` [cơm cá hồi] nhưng STT chép thành `酒定食` [cơm rượu]; `症状` → `賞状`; `故障` → `交渉`; `お箸` → `お橋`), dẫn đến LLM hiểu sai và trừ điểm oan ngữ pháp/nội dung của người học.
- **Giải pháp tinh chỉnh 3 lớp:**
  1. **Lớp 1 (STT Hinting):** Bổ sung hotwords ngữ cảnh cho Whisper worker.
  2. **Lớp 2 (Safe Post-fix):** Chuẩn hóa an toàn các lỗi nhận diện phổ biến sau bước phiên âm.
  3. **Lớp 3 (Prompt-level Disambiguation):** Thêm Quy tắc số `0` vào prompt chấm điểm: yêu cầu LLM nhận biết lỗi đồng âm của máy STT, hiểu đúng ngữ nghĩa theo bối cảnh, **không trừ điểm oan** và ghi lại câu đã sửa đúng Kanji vào trường `candidateTranscript`.
- **Kết quả:** Điểm chấm nói công bằng hơn rõ rệt khi người dùng nói thật bằng micro.

---

### Case 5 — Phát hiện và thanh lọc "AI-Slop" trong giao diện & văn bản UI (Chương 4.4 & 7.3)
- **Commits minh chứng:** `5e44a04` (*style(mobile): apply No AI Slop polish, SVG icons & progressive disclosure across app*), `3ea41f6` (*refactor(mobile,backend): remove AI-slop formulas, dev leaks, and redundant UI copy*)
- **Lỗi AI phát hiện khi Review UI:** Khi dùng AI sinh giao diện nhanh cho nhiều màn hình, sản phẩm mắc các dấu hiệu "AI-slop" điển hình:
  - Lạm dụng emoji thô làm icon thay vì SVG sắc nét;
  - Nhồi quá nhiều thẻ thống kê, phụ đề dài dòng lặp ý, công thức tính điểm nội bộ bị lộ lên giao diện người dùng (dev leaks);
  - Nhiều màn hình thiếu phân cấp thị giác (progressive disclosure).
- **Hành động kiểm chứng & sửa chữa:** Thiết lập vòng AI Design Review riêng (2 commit chuyên biệt), thay toàn bộ icon bằng bộ SVG nhất quán (`mobile/src/components/AppIcons.tsx`), rút gọn văn bản chỉ giữ thông tin hành động, loại bỏ toàn bộ dev leaks và đồng bộ bảng màu Matcha-Torii (`15124cc`).

---

### Case 6 — Sửa lỗi tài chính/quota trừ trước khi AI chạy xong & mất kết quả khi F5
- **Commit minh chứng:** `3924330` (*fix(ai-quota,shadowing): charge quota only after AI completion, persist & recover jobs on F5/tab switch, improve shadowing connection resilience*)
- **Lỗi thiết kế v1 do AI sinh:** Phiên bản đầu trừ quota AI ngay đầu request trước khi gọi Gemini. Khi Gemini bị timeout/429 hoặc người dùng lỡ bấm F5/chuyển tab lúc AI đang sinh bài đọc/chấm viết, người dùng **vừa mất lượt miễn phí vừa không nhận được kết quả**.
- **Giải pháp cải tiến:**
  - Chỉ trừ quota **sau khi AI trả kết quả hợp lệ**;
  - Lưu trạng thái job vào bảng `user_ai_jobs` để khi reload trang (F5) hoặc quay lại tab, client tự khôi phục đúng kết quả đang chờ/vừa hoàn tất.

---

### Case 7 — Rò rỉ tài nguyên âm thanh / micro / timer khi rời phòng AI Speaking
- **Commit minh chứng:** `171d238` (*fix(speaking): stop AI TTS audio, mic, and pending timers on tab or route switch*), `0d5c81b` (*remove auto TTS playback on clicking answer in Shiba Boss Raid*)
- **Lỗi phát hiện khi kiểm thử chéo tab:** Khi người học chuyển tab hoặc rời `/practice/speaking/room` lúc AI đang phát âm TTS hoặc micro đang mở, giọng nói AI vẫn phát tiếp chạy ngầm và timer không bị hủy; tương tự ở game Shiba Boss Raid, bấm đáp án vô tình kích hoạt auto-TTS gây loạn âm thanh.
- **Giải pháp cải tiến:** Ràng buộc cơ chế teardown tường minh trên `blur`, đổi route và `unmount` (dừng TTS audio, giải phóng mic stream, clear toàn bộ pending timers) — trở thành tiêu chí đo lường bắt buộc `SC-001` trong `specs/004`.

---

### Case 8 — Lỗi Backend map sai FK Violation (400 vs 500) được phát hiện & viết unit test chặn tái diễn
- **Tài liệu & Test minh chứng:** [`PROGRESS.md`](../../PROGRESS.md#L63-L75), [`backend/tests/unit/quiz.service.test.ts`](../../backend/tests/unit/quiz.service.test.ts), [`backend/tests/unit/errors.test.ts`](../../backend/tests/unit/errors.test.ts)
- **Lỗi AI sinh ở v1:** Endpoint `POST /api/quiz/sessions` chèn thẳng `attempts[].vocabularyId` vào DB; khi client gửi ID chưa đồng bộ hoặc đã xóa mềm, PostgreSQL ném lỗi khóa ngoại (`23503`) và error handler trả nhầm **HTTP 500 Internal Server Error** thay vì **HTTP 400 Bad Request**.
- **Phản biện & Sửa đúng Layered Architecture:**
  1. Thêm `selectExistingIds` ở `vocabulary.repo.ts` để pre-check các từ đang sống thuộc đúng `owner_id`.
  2. Tách hàm thuần `missingVocabularyIds` trong `quiz.service.ts` + safety-net `isPgForeignKeyViolation` (`23503`) trong `errors.ts` → trả **400** kèm danh sách ID thiếu.
  3. Viết unit test tất định phủ cả hai nhánh và xác nhận qua E2E gọi trực tiếp API (`PROGRESS.md` §Mục 6).

---

### Case 9 — Sửa lỗi Layout Native Yoga & Tối ưu 60fps trên thiết bị di động thật
- **Commits minh chứng:** `913daf5` (*fix native Yoga flexWrap+flex:1 overlaps and restore Profile scroll on Expo Go*), `5ecd575` (*move sushi conveyor belt to native-driver Animated.timing and eliminate per-frame re-renders*), `09f3cda` (*optimize games for 60fps native driver*)
- **Lỗi AI sinh từ tư duy Web CSS:** AI viết code React Native theo thói quen CSS Web (`flexWrap: 'wrap'` kết hợp `flex: 1`) khiến giao diện bị đè lên nhau trên Expo Go native; đồng thời game băng chuyền Sushi dùng `setInterval` cập nhật React state từng khung hình gây giật lag.
- **Cải tiến kỹ thuật:** Sửa layout chuẩn Yoga engine cho native, chuyển toàn bộ chuyển động băng chuyền sang `Animated.timing` với `useNativeDriver: true` để loại bỏ per-frame React re-renders.

---

### Case 10 — Củng cố Local-First Offline Auto-Sync & Trải nghiệm đa nền tảng thực tế (PR #9–#10)
- **Commits minh chứng:** `a03afb7` (PR #9), `6b26305` (PR #10 — mới nhất `2026-12-11`)
- **File liên quan:** [`mobile/src/features/sync/offline-sync.ts`](../../mobile/src/features/sync/offline-sync.ts), [`mobile/src/utils/network-status.ts`](../../mobile/src/utils/network-status.ts), [`mobile/src/features/admin/AdminPagination.tsx`](../../mobile/src/features/admin/AdminPagination.tsx), [`mobile/app/practice/grammar/study.tsx`](../../mobile/app/practice/grammar/study.tsx)
- **Vấn đề phát hiện khi test di động & tài khoản thực:** Khi người học mất mạng giữa chừng, các thay đổi thư viện từ vựng, heartbeat thời gian học và tiến độ ngữ pháp chưa tự động đồng bộ lại một cách thống nhất khi có mạng trở lại; các bảng quản trị Admin tải danh sách dài chưa phân trang gọn; Google OAuth Android cần intent filter chuẩn và app cần icon/splash screen hoàn chỉnh.
- **Giải pháp tinh chỉnh:** Bổ sung `network-status.ts` + `offline-sync.ts` (chống trùng bằng `inflightFlush`, tự động flush đồng thời `flushPendingLibrary`, `flushPendingStudyHeartbeats`, `flushPendingGrammarProgress` ngay khi online lại), bổ sung component `AdminPagination.tsx` dùng chung cho 5 tab quản trị, nâng cấp màn học ngữ pháp `grammar/study.tsx`, và hoàn thiện Google OAuth Android deep link + splash/adaptive icon (`mobile/app.json`, `mobile/eas.json`).

---

## 4. Mẫu Prompt chuẩn hóa được nhóm rút ra (Prompt Patterns — Chương 2.3 & 2.7)

Qua quá trình phát triển 232 commits, nhóm đúc kết 4 mẫu prompt cốt lõi giúp giảm rõ rệt lỗi sinh mã từ LLM:

1. **Context-Anchored Prompting (Neo ngữ cảnh trước khi yêu cầu):** Luôn yêu cầu agent đọc `AGENTS.md` → `CONTEXT.md` → `SKILL.md` liên quan và nêu rõ ràng buộc bất biến (không đổi tên trường `LocalFolder`/`LocalVocabulary`, giữ TypeScript 6.0.3, không hardcode secret).
2. **Contract-First & Schema-Driven Output:** Luôn cung cấp JSON schema hoặc Zod schema đầu ra cụ thể (cả khi viết code API lẫn khi viết prompt gọi Gemini) kèm quy tắc fallback khi trường bị thiếu.
3. **Negative Constraints + Boundary Locking (Ràng buộc phủ định):** Đặc biệt hiệu quả cho AI Roleplay và AI Review — chỉ rõ những hành vi **tuyệt đối cấm** (không đọc suy nghĩ, không tự tua thời gian, không dùng emoji thô, không lộ công thức nội bộ, không import chéo feature).
4. **Verify-Then-Checkpoint Loop:** Sau mỗi đơn vị công việc nhỏ, bắt buộc chạy kiểm chứng tự động (`typecheck`, `test`) và cập nhật trạng thái vào `PROGRESS.md` trước khi chuyển sang nhiệm vụ tiếp theo.
