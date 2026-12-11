# NHẬT KÝ PHỐI HỢP NHÓM & PHÂN BỔ ĐÓNG GÓP (TEAM CONTRIBUTION LOG)

> **Học phần:** CS2028 — AI Product Development: End to End (Chuyên đề 4)  
> **Dự án:** Kanji Nest / KanjiSmart (`kanji_recognizer` — `https://github.com/rinnam/kanji_recognizer`)  
> **Phiên bản thống kê:** Commit `f6b1e27` trên nhánh `main` (232 commits · 10 Pull Requests)  
> **Mục tiêu Rubric:** Minh chứng trực tiếp cho tiêu chí **Teamwork & Individual Responsibility (CLO4 — 35%)**.

---

## 1. Thông tin thành viên & Phân vai trách nhiệm

| Thành viên | MSSV / Lớp | Tài khoản Git | Vai trò chính trong dự án |
|---|---|---|---|
| **Võ Gia Lượng** | `23IT153` · `23JIT` | `VoGiaLuong` | Kiến trúc hệ thống, Context/Spec Engineering, Lõi Backend (SM-2, Sync, Games WS, AI Suite, 3D Speaking, Admin CMS, Membership/KS Economy), Unit Testing & QA tổng thể |
| **Huỳnh Kim Nam** | `23IT172` · `23JIT` | `Rin` (`rinnam`) | Chủ kho lưu trữ & Quản trị phát hành (PR #1–#10, Render/Vercel/Neon/EAS APK), Google OAuth (Web/Android), SePay VietQR Webhook, YouTube Shadowing + Supadata/Neon Cache + Quota 2/ngày, Kanji Handwriting UI, Offline Auto-Sync, Grammar Study & Admin Pagination |

---

## 2. Thống kê định lượng từ lịch sử Git (`main` @ `f6b1e27`)

| Thành viên | Số commits (`main`) | Tỷ lệ commits | Dòng thêm (`+`) | Dòng xóa (`-`) | Số PR quản trị / gộp | Phong cách commit |
|---|---:|---:|---:|---:|---:|---|
| **Võ Gia Lượng** | 200 | 86.2% | +132.989 | -28.032 | Phát triển & fix liên tục theo từng lát cắt | **Atomic commits** (chia nhỏ từng bug/tính năng/doc để AI dễ bám ngữ cảnh) |
| **Huỳnh Kim Nam** | 32 | 13.8% | +23.711 | -25.783 | Quản trị repo & gộp **PR #1–#10** | **Batched feature commits** (gom nhiều màn hình/tích hợp trên nhánh `move-fe-app` rồi tạo PR gộp) |
| **Tổng cộng** | **232** | **100%** | **+156.700** | **-53.815** | **10 Pull Requests** | Kết hợp branch feature + PR review trước khi đưa lên `main` |

> **Giải thích khách quan về độ lệch số lượng commit (86.2% vs 13.8% trên nhánh code `f6b1e27`):**  
> Nếu chỉ nhìn số lần commit thô sẽ chưa phản ánh đủ bức tranh phối hợp vì hai thành viên có phong cách commit khác nhau:
> - Võ Gia Lượng dùng phương pháp **small atomic commits** theo quy trình checkpoint sau mỗi phiên AI và gánh phần lớn khối lượng mã nguồn lõi.
> - Huỳnh Kim Nam phát triển tập trung theo từng cụm tính năng lớn trên nhánh `move-fe-app` rồi gộp qua Pull Request (ví dụ riêng **PR #9 `a03afb7`** và **PR #10 `6b26305`** ngày `2026-12-11` đã đóng góp `+5.626 / -979` dòng trên **53 file**; lưu ý trong `-25.783` dòng xóa của Nam có `-23.273` dòng đến từ commit chuyển cấu trúc `50b47bf: move fe to app`). Về giá trị chức năng, Nam trực tiếp làm chủ các tích hợp production sống còn như Google OAuth, SePay VietQR, Supadata + Neon DB cache, Offline Auto-Sync, Grammar Study, AdminPagination và hạ tầng Render/Vercel/EAS APK.
> - Tuy nhiên, nhóm **thẳng thắn nhìn nhận độ chênh lệch thực tế để rút kinh nghiệm**: (1) tính thuần theo **khối lượng dòng code thêm mới**, tỷ lệ nghiêng khoảng **~78%–80% (Lượng) vs ~20%–22% (Nam)**; (2) một số commit giai đoạn deploy gấp của Nam có message còn sơ sài (`fixx`, `deloy set`, `fix many things`) và cần tách commit nhỏ rõ nghĩa hơn theo chuẩn Conventional Commits ở các dự án sau.

---

## 3. Phân công chi tiết theo Module & Bằng chứng Commit

### 3.1. Các hạng mục chủ lực của Võ Gia Lượng (`VoGiaLuong`)
1. **Context Engineering & Spec-Driven Governance:** Thiết lập `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `PROGRESS.md`, `.agents/skills/` (`ui-design`, `backend-design`, `speckit-*`), 6 ADR (`docs/adr/0001`–`0006`), `constitution.md` v2.1.0, `MASTER_PLAN.md`, bộ `specs/001`–`005`, `README.md` (`6859819`, `551bec1`, `c095949`, `6f2b09a`).
2. **Backend Core, SM-2 SRS, Sync & Unit Tests:** Kiến trúc Fastify + Kysely + PostgreSQL, thuật toán SM-2 thuần, đồng bộ hai chiều LWW + Tombstone, Quiz grader + FK pre-check, 8 bộ unit test (`53/53 PASS`).
3. **AI Suite & 3D AI Speaking Interview:** Tích hợp Gemini JSON waterfall, Local Faster-Whisper STT + disambiguation 3 lớp (`1d55520`, `b6e8ff9`), phòng phỏng vấn & roleplay 3D (`InterviewScene3D.tsx`, `223e59d`, `21c8273`), sửa lỗi metagaming/timeskip/thought-token (`2591d56`, `3cb5c8c`, `eb253cf`), teardown âm thanh/mic (`171d238`), AI Reading/Writing/Flashcard Extractor (`8df3ecd`, `0a827d1`).
4. **Multiplayer Games & Gamification:** KotobaWeb WebSocket rooms, Shiba Boss Raid, Kaiten Sushi 60fps native driver (`956856c`, `5ecd575`, `09f3cda`, `0d5c81b`), hệ thống Xu KS, 4 lớp Anti-AFK (`d998120`, `d6a3cb3`).
5. **Admin Portal & QA Polish:** Cổng quản trị tách biệt `/admin/login`, RBAC, Audit Log, CRUD Lessons/Grammar/Shadowing/Subscriptions (`b6ad18f`, `8f78f1b`, `56c890d`, `0d3195b`), dọn AI-slop (`5e44a04`, `3ea41f6`), fix lỗi Yoga native (`913daf5`) & cô lập dữ liệu per-user (`f898268`, `bd61d55`).

### 3.2. Các hạng mục chủ lực của Huỳnh Kim Nam (`Rin`)
1. **Hợp nhất Client Expo & Hạ tầng Triển khai Production (DevOps):** Di chuyển kiến trúc FE sang universal app `mobile/` (`50b47bf`), thiết lập cấu hình **Render** (`render.yaml`, `6f369e0`, `d8c2c9a`), **Vercel** (`mobile/vercel.json`), **Neon PostgreSQL** (`neon.ts`), **Expo EAS Build APK** (`mobile/eas.json`, `f06c1a3`), bộ nhận diện ứng dụng (`icon.png`, `adaptive-icon.png`, `splash.png`, `favicon.png`) và vận hành gộp **PR #1–#10**.
2. **Xác thực Google OAuth & Thanh toán SePay VietQR:** Triển khai đăng nhập Google cho cả Web redirect lẫn Android deep link intent filter (`f909cfa`, `6a8767f`, `a03afb7`); tích hợp webhook thanh toán tự động **SePay VietQR** và luồng thanh toán bank-only checkout (`f909cfa`, `6a8767f`).
3. **YouTube Shadowing, Supadata API, Neon Cache & Quota 2/ngày:** Xây dựng tính năng Shadowing YouTube & viết tay Kanji ban đầu (`0b33a68`), thiết kế lại giao diện Shadowing cho mobile & desktop (`c867f0b`), tích hợp **Supadata Transcript API** + fallback + **cache transcript & bản dịch trên Neon PostgreSQL** (`424e1c8`), áp hạn mức **2 link tùy chỉnh/ngày cho gói Free** kèm quota banner (`f941c0c`).
4. **Offline Auto-Sync, Học Ngữ pháp & Trải nghiệm Sản phẩm (PR #9–#10):** Xây dựng cơ chế phát hiện mạng & tự động xả hàng đợi offline (`mobile/src/utils/network-status.ts`, `mobile/src/features/sync/offline-sync.ts` — `6b26305`), màn hình học ngữ pháp chuyên sâu (`mobile/app/practice/grammar/study.tsx` — 1.897 dòng), component phân trang dùng chung cho 5 tab Admin (`AdminPagination.tsx` — `a03afb7`), tối ưu Flashcard lobby/study UI, lưu từ vựng vào nhiều thư mục cùng lúc từ tra từ (`5a3a607`, `a03afb7`).

---

## 4. Quy trình phối hợp & Đồng bộ liên phiên

- **Quy trình nhánh Git:** Tách nhánh theo tính năng (`develop`, `feature/mobile-workspace`, `feat/interview-3d-and-kotoba-game`, `chore/adopt-spec-kit`, `move-fe-app`) và tích hợp về `main` qua Pull Request (`PR #1`–`#10`).
- **Tài liệu chuyển giao giữa hai thành viên & các phiên AI:** Duy trì `docs/setup-guide-for-teammate.md` (hướng dẫn dựng môi trường DB/API), `PROGRESS.md` (bàn giao trạng thái sau từng phiên), `AGENTS.md` (quy chuẩn chung) để cả hai thành viên dù dùng công cụ AI khác nhau vẫn giữ chung quy ước.
- **Tách bạch minh bạch 2 góc nhìn đóng góp để hội đồng đánh giá khách quan:**
  - **Theo khối lượng mã nguồn thuần (Git LOC code):** Võ Gia Lượng **~78%** · Huỳnh Kim Nam **~22%** *(tính theo dòng code chức năng, đã trừ tác động xóa file khi di chuyển `50b47bf`)*.
  - **Theo trách nhiệm tổng thể dự án (Code + Quản trị repo/PR #1–#10 + DevOps Render/Vercel/Neon/EAS APK + Tích hợp OAuth/SePay/Supadata + Kiểm thử thực địa + Báo cáo & Demo):**
    - **Võ Gia Lượng (23IT153):** **~65%** *(Chủ trì kiến trúc, lõi backend/AI/games/admin, Spec Kit & tài liệu CS2028)*
    - **Huỳnh Kim Nam (23IT172):** **~35%** *(Chủ trì quản trị repo/PR, DevOps Render/Vercel/Neon/EAS APK, Google OAuth, SePay VietQR, Shadowing Supadata/Cache/Quota, Offline Sync, Grammar Study & Kiểm thử thực địa)*
  *(Cả hai thành viên cùng chịu trách nhiệm 100% trước hội đồng cho toàn bộ sản phẩm và chia đều 50/50 phần thuyết trình + live demo trên các phân hệ mình trực tiếp phụ trách.)*
