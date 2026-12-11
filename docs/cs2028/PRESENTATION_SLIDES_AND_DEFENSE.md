# ĐỀ CƯƠNG SLIDE THUYẾT TRÌNH, KỊCH BẢN DEMO & NGÂN HÀNG CÂU HỎI PHẢN BIỆN (CS2028)

> **Học phần:** CS2028 — AI Product Development: End to End (Chuyên đề 4)  
> **Giảng viên phụ trách:** ThS. Lê Thành Công — Khoa Khoa học Máy tính, VKU  
> **Nhóm trình bày:** Võ Gia Lượng (23IT153) · Huỳnh Kim Nam (23IT172) — Lớp 23JIT  
> **Bản slide trình chiếu tương tác:** Mở trực tiếp [`docs/cs2028/slides.html`](./slides.html) trên trình duyệt (dùng phím `←` / `→` để chuyển slide, `Ctrl+P` để xuất PDF chuẩn 16:9).

---

## 1. Cấu trúc 16 Slide & Phân công trình bày (Thời lượng chuẩn: 10–12 phút + 5 phút Demo)

| Slide | Tiêu đề | Người trình bày | Trọng tâm CLO | Thời lượng |
|---:|---|---|---|---:|
| **01** | Trang bìa — Kanji Nest / KanjiSmart (CS2028) | Võ Gia Lượng | CLO4 | 0:30 |
| **02** | Bài toán thực tế & Định vị sản phẩm (AI-Assisted + AI-Powered) | Võ Gia Lượng | CLO1, CLO3 | 0:45 |
| **03** | Quy trình End-to-End Vibecoding / Spec-Driven SDLC (Ch. 1–9) | Võ Gia Lượng | CLO2 | 0:50 |
| **04** | Kiến trúc hệ thống & Công nghệ đa nền tảng (Expo + Fastify + Neon) | Huỳnh Kim Nam | CLO3 | 0:50 |
| **05** | Context Engineering 4 tầng (`AGENTS.md`, Constitution, 11 Skills, `PROGRESS.md`) | Võ Gia Lượng | CLO2 | 0:50 |
| **06** | Prompt Engineering thực chiến trong lõi AI Speaking & AI Study | Võ Gia Lượng | CLO2, CLO3 | 1:00 |
| **07** | Kiến trúc Local-First, Two-Way Sync (LWW + Tombstone) & Offline Auto-Sync | Huỳnh Kim Nam | CLO3 | 0:50 |
| **08** | Pipeline YouTube Shadowing (Supadata + Neon Cache + Quota 2/ngày) & Kanji Handwriting | Huỳnh Kim Nam | CLO3, CLO4 | 0:50 |
| **09** | Minh chứng Phát hiện & Sửa lỗi AI (Case Study: Thought-token, Metagaming, Whisper, AI-Slop) | Võ Gia Lượng | CLO2, CLO3 | 1:00 |
| **10** | Tích hợp thực chiến: Google OAuth, SePay VietQR Idempotent & Admin CMS | Huỳnh Kim Nam | CLO4 | 0:45 |
| **11** | Kiểm thử, Kiểm chứng thực chạy (`f6b1e27`) & Ma trận Test Cases | Võ Gia Lượng | CLO3 | 0:45 |
| **12** | Responsible AI, Bảo mật & Tự phản biện Nợ kỹ thuật (Risk Register) | Võ Gia Lượng | CLO1, CLO3 | 0:55 |
| **13** | Triển khai thực tế (Vercel + Render + Neon + Android EAS APK) | Huỳnh Kim Nam | CLO4 | 0:40 |
| **14** | Kế hoạch Live Demo End-to-End (5 phút trực tiếp) | Cả hai (luân phiên) | CLO4 | 5:00 |
| **15** | Phân công nhóm, Quy trình Git PR #1–#10 & Bài học kinh nghiệm | Huỳnh Kim Nam | CLO4 | 0:45 |
| **16** | Tổng kết, Lộ trình phát triển & Q&A | Võ Gia Lượng | CLO4 | 0:30 |

---

## 2. Kịch bản Live Demo 5 phút (Chia đôi rõ ràng giữa 2 thành viên)

> **Chuẩn bị trước giờ chiếu:** Mở sẵn 2 tab (1 tab Web App đã đăng nhập tài khoản học viên, 1 tab Admin Portal `/admin`), bật sẵn điện thoại chạy bản APK hoặc mở DevTools chế độ Mobile + Offline toggle, và chuẩn bị 1 link YouTube tiếng Nhật ngắn để test Shadowing.

1. **[0:00 – 1:15 · Huỳnh Kim Nam] Đăng nhập, Học tập cốt lõi & Local-First Offline Auto-Sync:**
   - Trình diễn đăng nhập Google OAuth & Home Dashboard (Shiba mascot, heatmap 52 tuần, Daily Challenge).
   - Tra từ vựng bằng Kuromoji + vẽ tay chữ Kanji `木` trên `HandwritingModal` → lưu vào nhiều thư mục cùng lúc.
   - Bật chế độ **Offline** trong DevTools → ôn Flashcard SM-2 (`Again/Hard/Good/Easy`) → bật lại **Online** cho thấy `offline-sync.ts` tự đồng bộ an toàn về Neon DB.
2. **[1:15 – 2:30 · Huỳnh Kim Nam] YouTube Shadowing (Supadata + Cache + Quota) & SePay VietQR:**
   - Mở `/practice/listening`, phát video có sẵn và dán 1 link YouTube mới → cho thấy transcript & bản dịch tiếng Việt tự động, chạm từ bất kỳ mở `WordDetailModal`, chỉ rõ **quota banner 2 link/ngày** cho gói Free.
   - Mở nhanh luồng nâng cấp gói `/billing` hiển thị mã VietQR SePay + sang `/admin` cho thấy `AdminPagination` và bảng quản lý đơn hàng/nội dung.
3. **[2:30 – 4:15 · Võ Gia Lượng] AI Speaking 3D Roleplay & AI Reading/Writing:**
   - Vào `/practice/speaking/room` (kịch bản Nhà hàng hoặc Phỏng vấn IT 3D): tương tác 1 lượt nói/gõ tiếng Nhật → cho hội đồng thấy phản hồi tiếng Nhật + bản dịch + **chấm điểm 5 tiêu chí + khung rubric (`PREP`/`SERVICE`) + phát hiện filler**.
   - Nhấn chuyển tab ngay khi AI đang nói TTS → chứng minh cơ chế **teardown 100%** (tắt ngay âm thanh & micro).
   - Mở nhanh `/practice/reading` cho thấy AI sinh bài đọc JLPT lồng đúng từ vựng SRS đến hạn.
4. **[4:15 – 5:00 · Võ Gia Lượng] Gamification & Kiểm chứng kỹ thuật tại terminal:**
   - Mở nhanh phòng chơi KotobaWeb Multiplayer hoặc Sushi Match 60fps.
   - Chạy trực tiếp 1 lệnh trên terminal `npm test --prefix backend` cho hội đồng thấy **53/53 unit test PASS trong ~1 giây** (SM-2, LWW Sync, Kuromoji, Kanji Stroke, Quiz Grader).

---

## 3. Ngân hàng 12 Câu hỏi Phản biện Hội đồng hay hỏi & Phương án Trả lời Chuẩn

### Câu 1: *Tại sao tên sản phẩm lúc là "Kanji Nest", lúc lại là "KanjiSmart", còn repo là `kanji_recognizer`?*
- **Trả lời:** `kanji_recognizer` là tên repo gốc từ giai đoạn khởi tạo. **Kanji Nest** là tên định danh kỹ thuật trong tài liệu thiết kế/Spec Kit (`AGENTS.md`, `constitution.md`), còn khi đóng gói phát hành bản di động (`com.kanjismart.app`) và xây dựng thương hiệu người dùng nhóm chọn tên **KanjiSmart**. Cả hai là cùng một nền tảng thống nhất và nhóm đã ghi chú nhất quán trong `AGENTS.md` và báo cáo.

### Câu 2: *Sản phẩm này có dùng chung với Đồ án Chuyên ngành 2 không? Điểm khác biệt cốt lõi cho môn Chuyên đề 4 (CS2028) là gì?*
- **Trả lời (Minh bạch tuyệt đối):** Nhóm trình bày rõ trong Chương 1 Báo cáo: sản phẩm kế thừa ý tưởng nền tảng học tiếng Nhật đa nền tảng của nhóm, **nhưng trọng tâm nghiên cứu và đóng góp trong môn CS2028 là quy trình phát triển sản phẩm End-to-End bằng AI (AI-Assisted SDLC)** — từ Context Engineering (`AGENTS.md`, Constitution, 11 custom Skills), Prompt Engineering đa tầng cho các tính năng AI (Gemini 3D Speaking, AI Reading/Writing, STT Homophone Disambiguation), đến cơ chế kiểm chứng, bắt lỗi AI (thought-token, metagaming, AI-slop) và đánh giá Responsible AI / Technical Debt theo đúng 9 chương của môn học.

### Câu 3: *Nhóm có dùng AI để viết hết code không? Làm sao chứng minh nhóm hiểu và kiểm soát code thay vì "copy-paste mù quáng"?*
- **Trả lời:** Dẫn chứng trực tiếp 3 nhóm bằng chứng trong `AI_USAGE_AND_PROMPT_LOG.md`:
  1. **Kiểm soát kiến trúc bằng Context Engineering** (khóa TS 6.0.3 — ADR 0002, khóa thuật toán SM-2 & LWW tách hoàn toàn khỏi LLM).
  2. **10 case bắt lỗi AI có commit hash cụ thể:** tự phát hiện Gemini `thought` token làm vỡ JSON (`eb253cf`), NPC tự đọc suy nghĩ (`2591d56`), AI-slop UI (`3ea41f6`, `5e44a04`), lỗi Yoga native (`913daf5`), lỗi trừ quota trước khi AI xong (`3924330`), lỗi FK trả 500 thay vì 400 (`BE-1`).
  3. **Tự kiểm toán nợ kỹ thuật trung thực** trong `VERIFICATION_SECURITY_AND_RESPONSIBLE_AI.md` (chỉ đích danh `JWT_SECRET` fallback, Layered drift 6/18 routes & 12/26 services, God Files).

### Câu 4: *Làm sao nhóm giảm thiểu ảo giác (Hallucination) của LLM trong sản phẩm?*
- **Trả lời:** Áp dụng chiến lược **Hybrid Deterministic + Guardrailed AI**:
  - Các tác vụ cần chính xác 100% (SM-2, LWW Sync, Kuromoji Furigana, chấm điểm Quiz, tính Quota/Thanh toán) **không dùng LLM**.
  - Các tác vụ dùng Gemini đều ép `responseMimeType: 'application/json'`, lọc `thought` parts, sanitize giá trị trả về (`clampScore`, fallback mặc định), đặt luật `NO METAGAMING` + thực đơn giá cố định để AI không tự bịa số liệu, và chạy waterfall cooldown khi model gặp 429/503.

### Câu 5: *Tại sao lịch sử Git cho thấy Võ Gia Lượng có 200 commits còn Huỳnh Kim Nam có 32 commits? Có mất cân bằng làm việc nhóm không?*
- **Trả lời (Huỳnh Kim Nam chủ động trả lời trước, kèm số liệu rõ ràng):** Do khác biệt thói quen commit: Lượng commit rất nhỏ theo từng task (atomic commits), còn Nam làm trọn cụm trên nhánh `move-fe-app` rồi gộp qua Pull Request (PR #1–#10). Riêng 2 PR cuối (`a03afb7`, `6b26305`) Nam đóng góp +5.626 dòng trên 53 file; tính tổng Nam có gần 50.000 dòng thay đổi và làm chủ toàn bộ **DevOps/Deploy (Render, Vercel, Neon, EAS APK)**, **Google OAuth**, **SePay VietQR**, **YouTube Shadowing + Supadata + Neon Cache + Quota 2/ngày**, **Offline Auto-Sync** và **Grammar Study**. Nhóm cũng thẳng thắn rút kinh nghiệm cần chia commit nhỏ đều hơn và viết commit message chuẩn mực hơn ở các dự án tới.

### Câu 6: *Tại sao trong `backend/src/` có nhiều service dùng thẳng `pool.query` thay vì đi qua `repositories/` như `AGENTS.md` quy định?*
- **Trả lời:** Đây là điểm nợ kỹ thuật (Architecture Drift — `RISK-03`) mà nhóm đã tự phát hiện và ghi thẳng vào Risk Register. Ở giai đoạn MVP (`folders`, `vocabularies`, `flashcards`, `quizzes`, `sync`), nhóm tuân thủ chặt 4 tầng với Kysely `repositories/`. Khi mở rộng nhanh sang Admin CMS, Membership, Shadowing, Grammar, nhóm viết nhanh bằng `pool.query` để kịp kiểm thử tính năng. Hướng khắc phục đã lên lộ trình rõ: tách dần Kysely repository + controller mỏng cho 6 nhóm còn lại và xóa dead route `kanji.routes.ts`.

### Câu 7: *Hội đồng thấy `auth.service.ts` có chuỗi fallback `JWT_SECRET` mặc định — rủi ro gì và xử lý thế nào?*
- **Trả lời:** Nhóm đã chủ động đưa đây vào **RISK-01 (Mức P0)** trong báo cáo bảo mật: nếu triển khai production mà quên cấu hình biến môi trường `JWT_SECRET` trên Render, kẻ tấn công đọc repo public có thể tự ký JWT hợp lệ. Cách xử lý rất gọn ở bản vá ngay sau bảo vệ: khai báo `JWT_SECRET` bắt buộc (≥32 ký tự khi `NODE_ENV=production`) trong Zod `env.ts`, bỏ chuỗi fallback ở production và khai báo `JWT_SECRET` (`sync: false`) trong `render.yaml`.

### Câu 8: *Tại sao số lượng automated test mới có 53 unit test backend mà chưa có integration test và mobile test?*
- **Trả lời:** Nhóm ưu tiên viết unit test tất định cho **lõi nghiệp vụ rủi ro cao nhất và dễ sai ngầm nhất** (22 test SM-2, 8 test Quiz & FK safety, 5 test LWW/Tombstone Sync, 7 test TTS, 3 test Kuromoji, 3 test Kanji Stroke, 3 test DB error codes, 2 test validators — tất cả 53/53 PASS). Nhóm đã lập kế hoạch mở rộng (`RISK-02`) ưu tiên viết tiếp test cho `auth.service`, SePay webhook idempotency, quota enforcement và khôi phục `database-safety.test.ts` để script `test:guard` chạy xanh trở lại.

### Câu 9: *Cơ chế đồng bộ hai chiều Local-First (LWW + Tombstone) xử lý xung đột và chống hồi sinh dữ liệu đã xóa như thế nào?*
- **Trả lời:** Mỗi bảng đồng bộ (`folders`, `vocabularies`) đều có `updated_at` và `deleted_at`. Khi người dùng xóa một từ trên thiết bị A, client không xóa cứng mà gắn `deleted_at = now` và tăng `updated_at`. Khi đồng bộ, server áp dụng **Last-Write-Wins** (`updated_at` mới hơn thắng). Nếu thiết bị B đang offline lâu ngày đẩy lên bản cũ có `updated_at` nhỏ hơn và `deleted_at = null`, server bỏ qua (`skipped = 1`) nên bản ghi đã xóa không bao giờ bị hồi sinh (đã kiểm chứng bằng `sync.service.test.ts` và API E2E).

### Câu 10: *Tại sao chọn `Supadata + Neon DB cache + quota 2 link/ngày` cho YouTube Shadowing?*
- **Trả lời:** Trích xuất phụ đề YouTube trực tiếp từ server cloud thường bị YouTube chặn IP. Supadata API giúp trích xuất ổn định kèm fallback; lưu cache cả transcript lẫn bản dịch tiếng Việt vào Neon PostgreSQL giúp người dùng mở lại hoặc nhiều học viên cùng học 1 video không tốn thêm lượt gọi API; và quota `2 link tùy chỉnh/ngày` cho gói Free được ép trên server bảo vệ chi phí vận hành thực tế.

### Câu 11: *Tại sao một số file UI như `flashcard-quiz.tsx` dài hơn 3.000 dòng? Ảnh hưởng gì khi làm việc với AI?*
- **Trả lời:** Đó là hậu quả thực tế của việc tăng tốc vibecoding bổ sung liên tiếp nhiều chế độ học mà chưa dừng lại tách module (`RISK-05`). File quá lớn làm phình **Context Window** khi nhờ AI sửa, tăng chi phí token và dễ sinh lỗi ngoài ý muốn (regression). Bài học quan trọng nhất nhóm rút ra cho môn CS2028 là **phải đặt ngưỡng kích thước file (~300–400 dòng) ngay trong quy tắc `AGENTS.md`** và thực hiện refactor định kỳ theo từng sprint.

### Câu 12: *Tại sao chọn Local Faster-Whisper kết hợp Gemini thay vì gửi thẳng mọi thứ lên cloud LLM?*
- **Trả lời:** Kết hợp Local Faster-Whisper cho STT giúp giảm độ trễ, tiết kiệm chi phí token audio và tăng quyền riêng tư giọng nói người dùng; sau đó kết hợp thêm tầng sửa lỗi Kanji đồng âm 3 lớp (`1d55520`) rồi mới đưa vào Gemini chấm điểm theo rubric giúp vừa tối ưu chi phí vừa nâng độ chính xác chấm phát âm/giao tiếp tiếng Nhật.
