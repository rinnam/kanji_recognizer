---
name: ui-design
description: >-
  Thiết kế và review giao diện đa nền tảng cho Kanji Nest / KanjiSmart (Expo ~58
  + React Native 0.88 + React 19.3 + TypeScript 6.0.3 trong mobile/, dùng chung
  Web, Android và iOS). Dùng skill này khi tạo hoặc sửa màn hình/component
  (AppShell, Flashcard SM-2, Quiz, Dictionary, Shadowing YouTube, AI Speaking 3D,
  Kanji Handwriting, Games, Billing, Admin Portal), khi tách Thin Platform
  Adapters (*.web.tsx vs native), hoặc khi review UI. Áp dụng tinh thần
  codebase-design (module sâu, file nhỏ, seam sạch, No AI Slop) và bắt buộc kiểm
  checklist 4 trạng thái (loading/empty/error/success), Yoga native layout,
  accessibility và responsive (mobile → desktop). Từ khóa kích hoạt - Expo,
  React Native, React, component, màn hình, AppShell, trạng thái rỗng, lỗi,
  loading, a11y, accessibility, responsive, Matcha-Torii, flashcard, quiz,
  shadowing, AI-slop.
license: UNLICENSED
compatibility: Kanji Nest / KanjiSmart universal client (Expo ~58, React Native 0.88, React 19.3.0, TypeScript 6.0.3 — Web, Android, iOS).
metadata:
  project: kanji-nest
  layer: mobile-universal
allowed-tools: Read Grep Glob Edit
---

# UI Design Skill — Kanji Nest / KanjiSmart (Expo Universal Cross-Platform)

Hướng dẫn thiết kế/review UI nhất quán cho ứng dụng hợp nhất trong `mobile/` (Web, Android, iOS). Chi tiết kiến trúc: `docs/architecture/cross-platform.md`, `docs/adr/0006-expo-universal-workspace.md`, `specs/002-learning-hub-core-study/ui-design-system.md`.

## Khi nào dùng

- Tạo/sửa màn hình trong `mobile/app/` hoặc module tính năng trong `mobile/src/features/`.
- Tách Thin Platform Adapter (`.web.tsx` vs native cho audio, mic, canvas, drag-drop, haptics).
- Review PR UI, kiểm tra responsive Web/Mobile và loại bỏ "AI-slop".

## Nguyên tắc codebase-design (áp cho Expo Universal)

- **Module gọn, chống God File:** Giữ màn hình/component tập trung (< 400 dòng mục tiêu); tách logic/API sang `mobile/src/features/<domain>/*` và sub-components riêng thay vì dồn hàng nghìn dòng vào một file route `mobile/app/*.tsx`.
- **Thin Platform Adapters (Constitution Principle II):** Không viết trùng logic nghiệp vụ (SM-2, chấm quiz, sync, quota) giữa Web và Native; chỉ tách lớp adapter thiết bị (`*.web.tsx` / `*.ts`).
- **Tái sử dụng design tokens & icons:** Dùng màu, spacing, bán kính từ `mobile/src/theme/nihongo-theme.ts` (bảng màu Matcha–Torii) và biểu tượng SVG sắc nét từ `mobile/src/components/AppIcons.tsx` — **tránh lạm dụng emoji thô**.
- **No AI Slop:** Không lộ công thức nội bộ/dev leaks lên giao diện, không lặp chữ rườm rà, ưu tiên progressive disclosure.

## Quy trình từng bước

1. **Xác định vị trí đặt code:**
   - Route/màn hình mỏng: `mobile/app/` (Expo Router).
   - Khung vỏ & component dùng chung: `mobile/src/components/` (`AppShell`, `DesktopSidebar`, `FloatingBottomDock`, `AdminShell`, `AdminPagination`, `AppIcons`).
   - Logic & UI theo miền nghiệp vụ: `mobile/src/features/<domain>/`.
   - Hợp đồng & thuật toán dùng chung: `packages/contracts/` và `packages/core/`.
2. **Thiết kế đủ 4 trạng thái UI** trước khi hoàn thiện happy path.
3. **Kiểm tra an toàn Yoga Native & 60fps:** Tránh mẫu CSS Web `flexWrap: 'wrap'` kết hợp `flex: 1` dễ gây đè layout trên Expo Go/Android; hoạt ảnh liên tục dùng `Animated.timing` với `useNativeDriver: true`.
4. **Dọn tài nguyên media khi rời màn hình:** Mọi màn có TTS/audio/mic/timer bắt buộc teardown trên `blur`, đổi route và `unmount`.
5. **Tự kiểm checklist** và chạy `npm run typecheck --prefix mobile` (0 lỗi) trước khi kết thúc.

## Checklist trạng thái UI (bắt buộc)

- [ ] **Loading:** Có skeleton/spinner; giữ kích thước ổn định tránh nhảy layout (CLS).
- [ ] **Empty:** Thông điệp rõ + CTA hành động kế tiếp (vd "Thêm từ đầu tiên", "Tạo bộ thẻ").
- [ ] **Error:** Thông báo thân thiện bằng tiếng Việt + nút thử lại; xử lý rõ mã 401/403 (quota)/offline.
- [ ] **Success:** Phản hồi tức thì (local-first / optimistic), gửi kèm `Authorization: Bearer` cho mọi API cần đăng nhập.

## Checklist Accessibility & Đa nền tảng

- [ ] Hỗ trợ bàn phím trên Web (`Space`/`Enter`/`Tab`/`←`/`→` không xung đột ô nhập) và vùng chạm ≥ 44px trên Mobile.
- [ ] `accessibilityLabel` / `accessibilityRole` cho nút chỉ có icon; tương phản màu dễ đọc.
- [ ] Responsive mượt từ điện thoại (`360px` — `FloatingBottomDock`) tới desktop (`1280px+` — `DesktopSidebar`).
- [ ] Không tự bật âm thanh TTS ngoài ý muốn khi bấm đáp án; dừng âm thanh/mic khi đổi tab.

## Edge cases cần kiểm tra

- Mất mạng giữa chừng (offline): dữ liệu lưu cục bộ an toàn, `offline-sync.ts` tự xả hàng đợi khi online lại.
- Tài khoản Free chạm hạn mức (2 link shadowing tùy chỉnh/ngày, giới hạn AI Speaking/Reading/Writing): hiển thị quota banner rõ ràng, không trừ lượt nếu AI lỗi.
- Danh sách dài ở Admin Portal: dùng `AdminPagination` thay vì render toàn bộ.
- Màn hình nhỏ trên Android/iOS (SafeArea + bàn phím `softwareKeyboardLayoutMode: "resize"`).

> Nếu phần hướng dẫn vượt quá ~500 dòng, tách chi tiết sang `references/*.md` (progressive disclosure).
