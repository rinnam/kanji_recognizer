# Minh chứng Thiết kế UML & Giao diện Sản phẩm (CS2028 Evidence)

Thư mục này lưu trữ trực tiếp trên kho Git các minh chứng thiết kế hệ thống và kiểm thử giao diện (UAT) cho học phần **CS2028 — AI Product Development: End to End**:

| Thư mục | Số lượng | Nội dung |
|---|---:|---|
| [`plantuml/`](./plantuml/) | **46 tệp `.puml`** | Mã nguồn PlantUML của toàn bộ sơ đồ kiến trúc, Use Case, Activity, Sequence và Class Diagram. |
| [`uml/`](./uml/) | **46 ảnh `.png`** | Bản xuất hình ảnh chất lượng cao của 46 sơ đồ UML. |
| [`screens/`](./screens/) | **30 ảnh `.png`** | Ảnh chụp màn hình thực tế toàn bộ phân hệ hoạt động của Kanji Nest / KanjiSmart (Auth, Learning Hub, Flashcard SM-2, Quiz, Dictionary, Lessons, YouTube Shadowing, AI Speaking 3D, Reading/Writing AI, Kanji Handwriting, Games, Billing SePay VietQR, Admin Portal). |

## Các sơ đồ kiến trúc & luồng nghiệp vụ tiêu biểu

| Sơ đồ | Ảnh PNG | Nguồn PlantUML |
|---|---|---|
| Kiến trúc đa nền tảng Expo Universal | [`c1_01_expo_crossplatform.png`](./uml/c1_01_expo_crossplatform.png) | [`c1_01_expo_crossplatform.puml`](./plantuml/c1_01_expo_crossplatform.puml) |
| Kiến trúc Local-First & Đồng bộ hai chiều LWW | [`c1_02_local_first_sync.png`](./uml/c1_02_local_first_sync.png) | [`c1_02_local_first_sync.puml`](./plantuml/c1_02_local_first_sync.puml) |
| Chu trình thuật toán Anki SM-2 | [`c1_03_srs_sm2_cycle.png`](./uml/c1_03_srs_sm2_cycle.png) | [`c1_03_srs_sm2_cycle.puml`](./plantuml/c1_03_srs_sm2_cycle.puml) |
| Pipeline AI Speaking 3D (Gemini + Whisper + TTS) | [`c1_04_ai_3d_pipeline.png`](./uml/c1_04_ai_3d_pipeline.png) | [`c1_04_ai_3d_pipeline.puml`](./plantuml/c1_04_ai_3d_pipeline.puml) |
| Kiến trúc Layered Backend | [`c1_05_backend_layered.png`](./uml/c1_05_backend_layered.png) | [`c1_05_backend_layered.puml`](./plantuml/c1_05_backend_layered.puml) |
| Use Case tổng quát hệ thống | [`c2_uc01_tong_quat.png`](./uml/c2_uc01_tong_quat.png) | [`c2_uc01_tong_quat.puml`](./plantuml/c2_uc01_tong_quat.puml) |
| Sequence Đồng bộ hai chiều LWW + Tombstone | [`c2_seq02_sync_lww.png`](./uml/c2_seq02_sync_lww.png) | [`c2_seq02_sync_lww.puml`](./plantuml/c2_seq02_sync_lww.puml) |
| Sequence YouTube Shadowing (Supadata + Neon Cache) | [`c2_seq03_shadowing_supadata.png`](./uml/c2_seq03_shadowing_supadata.png) | [`c2_seq03_shadowing_supadata.puml`](./plantuml/c2_seq03_shadowing_supadata.puml) |
| Sequence AI Job Interview 3D | [`c2_seq04_ai_job_interview.png`](./uml/c2_seq04_ai_job_interview.png) | [`c2_seq04_ai_job_interview.puml`](./plantuml/c2_seq04_ai_job_interview.puml) |
| Sequence Multiplayer WebSocket Game | [`c2_seq05_game_websocket.png`](./uml/c2_seq05_game_websocket.png) | [`c2_seq05_game_websocket.puml`](./plantuml/c2_seq05_game_websocket.puml) |
| Sequence Thanh toán SePay VietQR Idempotent | [`c2_seq06_sepay_vietqr.png`](./uml/c2_seq06_sepay_vietqr.png) | [`c2_seq06_sepay_vietqr.puml`](./plantuml/c2_seq06_sepay_vietqr.puml) |
| Class Diagram (Learning Core & Billing/AI/Admin) | [`c2_cls01_learning_core.png`](./uml/c2_cls01_learning_core.png) · [`c2_cls02_billing_ai_admin.png`](./uml/c2_cls02_billing_ai_admin.png) | [`c2_cls01_learning_core.puml`](./plantuml/c2_cls01_learning_core.puml) · [`c2_cls02_billing_ai_admin.puml`](./plantuml/c2_cls02_billing_ai_admin.puml) |

## Các ảnh chụp màn hình sản phẩm tiêu biểu (`screens/`)

- **Xác thực & Trang chủ:** [`00_login.png`](./screens/00_login.png) · [`01_app.png`](./screens/01_app.png) · [`11_profile.png`](./screens/11_profile.png)
- **Từ điển, Bài học & Kanji viết tay:** [`09_lookup.png`](./screens/09_lookup.png) · [`19_lookup_result.png`](./screens/19_lookup_result.png) · [`24_dictionary_kanji_detail.png`](./screens/24_dictionary_kanji_detail.png) · [`22_handwriting_canvas.png`](./screens/22_handwriting_canvas.png) · [`10_lessons.png`](./screens/10_lessons.png) · [`20_lesson_detail.png`](./screens/20_lesson_detail.png)
- **Flashcard SM-2, Quiz & Ngữ pháp:** [`02_flashcard_quiz.png`](./screens/02_flashcard_quiz.png) · [`13_flashcard_front.png`](./screens/13_flashcard_front.png) · [`14_flashcard_back.png`](./screens/14_flashcard_back.png) · [`15_flashcard_quiz_mode.png`](./screens/15_flashcard_quiz_mode.png) · [`07_grammar.png`](./screens/07_grammar.png) · [`17_grammar_practice.png`](./screens/17_grammar_practice.png)
- **AI Speaking 3D, Shadowing & AI Đọc/Viết:** [`04_speaking.png`](./screens/04_speaking.png) · [`23_speaking_3d_room.png`](./screens/23_speaking_3d_room.png) · [`03_listening.png`](./screens/03_listening.png) · [`16_listening_player.png`](./screens/16_listening_player.png) · [`05_reading.png`](./screens/05_reading.png) · [`06_writing.png`](./screens/06_writing.png)
- **Games, Thanh toán & Admin Portal:** [`08_games.png`](./screens/08_games.png) · [`18_game_inside.png`](./screens/18_game_inside.png) · [`12_billing.png`](./screens/12_billing.png) · [`21_billing_shop.png`](./screens/21_billing_shop.png) · [`25_admin_overview.png`](./screens/25_admin_overview.png) · [`26_admin_users.png`](./screens/26_admin_users.png) · [`27_admin_flashcards.png`](./screens/27_admin_flashcards.png) · [`28_admin_shadowing.png`](./screens/28_admin_shadowing.png) · [`29_admin_grammar.png`](./screens/29_admin_grammar.png)
