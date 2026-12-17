# Custom Kanji Recognition Model Directory

Backend hỗ trợ 2 runtime cho model **EfficientNet-B3 (JLPT N5–N3 · 620 Kanji)**:

1. **ONNX Runtime (`onnxruntime-node`, ưu tiên mặc định — chạy mượt trên Render Free 512 MB RAM & không cần PyTorch):**
   - Tệp nhãn đi kèm trong repo: `backend/models/kanji/kanji_labels.json`
   - Tệp model ONNX (local hoặc tự tải về lúc khởi động): `backend/models/kanji/kanji_b3_fp32.onnx` (~44.4 MB)
   - Sinh từ checkpoint `.pt`:
     ```bash
     python backend/scripts/export_kanji_onnx.py
     ```
   - **Triển khai Production (Render Free + Vercel):**
     1. Upload `kanji_b3_fp32.onnx` lên **GitHub Releases** của repo (hoặc host tải file trực tiếp).
     2. Trên Render Dashboard → Environment Variables, thêm:
        ```env
        KANJI_ONNX_MODEL_URL=https://github.com/<owner>/<repo>/releases/download/<tag>/kanji_b3_fp32.onnx
        ```
     Backend sẽ tự tải và cache tệp `.onnx` ở lần khởi động/suy luận đầu tiên.

2. **PyTorch Python Worker (fallback local nếu có GPU CUDA):**
   - Đường dẫn mặc định: `backend/models/kanji/efficientnet_b3_kanji_n4_n5.pt`
   - Hoặc cấu hình `KANJI_CNN_MODEL_PATH` trong `backend/.env`.

> Lưu ý: Các tệp trọng số `.pt` / `.pth` / `.onnx` được liệt kê trong `.gitignore` để không làm phình Git. Khi thiếu cả ONNX lẫn `.pt`, hệ thống tự động fallback sang nhận diện nét vẽ offline.
