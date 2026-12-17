import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
from PIL import Image, ImageDraw, ImageFont
import torch
import torch.nn as nn
import torchvision.models as models
import torchvision.transforms as transforms

sys.stdout.reconfigure(encoding="utf-8")

TEST_KANJI = ["日", "本", "漢", "字", "学", "校", "花", "電"]


def find_japanese_font() -> str:
    candidates = [
        r"C:\Windows\Fonts\UDDigiKyokashoN-R.ttc",
        r"C:\Windows\Fonts\meiryo.ttc",
        r"C:\Windows\Fonts\YuGothR.ttc",
        r"C:\Windows\Fonts\msmincho.ttc",
    ]
    for c in candidates:
        if Path(c).exists():
            return c
    raise FileNotFoundError("Không tìm thấy font tiếng Nhật trên Windows để kiểm thử ONNX.")


def render_kanji_tensor(ch: str, font_path: str, transform: transforms.Compose) -> torch.Tensor:
    size = 128
    img = Image.new("L", (size, size), color=0)
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(font_path, 96)
    bbox = draw.textbbox((0, 0), ch, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = (size - tw) // 2 - bbox[0]
    y = (size - th) // 2 - bbox[1]
    draw.text((x, y), ch, fill=255, font=font)

    arr = np.array(img)
    coords = cv2.findNonZero(arr)
    if coords is not None:
        bx, by, bw, bh = cv2.boundingRect(coords)
        cropped = arr[by : by + bh, bx : bx + bw]
        max_dim = max(bw, bh)
        pad = max(8, int(round(max_dim * 0.15)))
        side = max_dim + pad * 2
        sq = np.zeros((side, side), dtype=np.uint8)
        sq[(side - bh) // 2 : (side - bh) // 2 + bh, (side - bw) // 2 : (side - bw) // 2 + bw] = cropped
        sq = cv2.resize(sq, (64, 64), interpolation=cv2.INTER_AREA)
    else:
        sq = cv2.resize(arr, (64, 64), interpolation=cv2.INTER_AREA)

    rgb = Image.fromarray(cv2.cvtColor(sq, cv2.COLOR_GRAY2RGB))
    return transform(rgb)


def main() -> None:
    backend_root = Path(__file__).resolve().parent.parent
    models_dir = backend_root / "models" / "kanji"
    pt_path = models_dir / "efficientnet_b3_kanji_n4_n5.pt"
    labels_path = models_dir / "kanji_labels.json"
    fp32_path = models_dir / "kanji_b3_fp32.onnx"
    int8_path = models_dir / "kanji_b3_int8.onnx"

    if not pt_path.exists():
        raise FileNotFoundError(f"Không tìm thấy checkpoint PyTorch: {pt_path}")

    print(f"Loading PyTorch checkpoint: {pt_path}")
    ckpt = torch.load(str(pt_path), map_location="cpu", weights_only=False)
    num_classes = int(ckpt["num_classes"])
    image_size = int(ckpt.get("image_size", 128))
    model_name = str(ckpt.get("model_name") or "EfficientNet-B3 (JLPT N5-N3 · 620 Kanji)")
    idx_map = {int(k): str(v) for k, v in ckpt["train_idx_to_kanji"].items()}
    labels = [idx_map[i] for i in range(num_classes)]

    with open(labels_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "modelName": model_name,
                "imageSize": image_size,
                "numClasses": num_classes,
                "labels": labels,
            },
            f,
            ensure_ascii=False,
        )
    print(f"Saved labels JSON ({labels_path.stat().st_size:,} bytes): {labels_path}")

    model = models.efficientnet_b3(weights=None)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()

    dummy = torch.randn(1, 3, image_size, image_size)
    print(f"Exporting FP32 ONNX (opset 17, image_size={image_size})...")
    torch.onnx.export(
        model,
        dummy,
        str(fp32_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
    )
    print(f"Saved FP32 ONNX ({fp32_path.stat().st_size / (1024 * 1024):.2f} MB): {fp32_path}")

    print("Quantizing dynamic INT8 ONNX...")
    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(int8_path),
        weight_type=QuantType.QUInt8,
    )
    print(f"Saved INT8 ONNX ({int8_path.stat().st_size / (1024 * 1024):.2f} MB): {int8_path}")

    transform = transforms.Compose([
        transforms.Resize((image_size, image_size)),
        transforms.Grayscale(num_output_channels=3),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    font_path = find_japanese_font()
    batch_tensor = torch.stack([render_kanji_tensor(ch, font_path, transform) for ch in TEST_KANJI])
    batch_np = batch_tensor.numpy().astype(np.float32)

    with torch.no_grad():
        t0 = time.perf_counter()
        pt_logits = model(batch_tensor).numpy()
        pt_ms = (time.perf_counter() - t0) * 1000
    pt_top1 = [labels[int(np.argmax(row))] for row in pt_logits]

    sess_fp32 = ort.InferenceSession(str(fp32_path), providers=["CPUExecutionProvider"])
    t0 = time.perf_counter()
    fp32_logits = sess_fp32.run(["logits"], {"input": batch_np})[0]
    fp32_ms = (time.perf_counter() - t0) * 1000
    fp32_top1 = [labels[int(np.argmax(row))] for row in fp32_logits]

    sess_int8 = ort.InferenceSession(str(int8_path), providers=["CPUExecutionProvider"])
    t0 = time.perf_counter()
    int8_logits = sess_int8.run(["logits"], {"input": batch_np})[0]
    int8_ms = (time.perf_counter() - t0) * 1000
    int8_top1 = [labels[int(np.argmax(row))] for row in int8_logits]

    fp32_match = sum(a == b for a, b in zip(pt_top1, fp32_top1))
    int8_match = sum(a == b for a, b in zip(pt_top1, int8_top1))
    pt_correct = sum(a == t for a, t in zip(pt_top1, TEST_KANJI))
    fp32_correct = sum(a == t for a, t in zip(fp32_top1, TEST_KANJI))
    int8_correct = sum(a == t for a, t in zip(int8_top1, TEST_KANJI))

    print("\n--- Validation Summary ---")
    print(f"Expected : {TEST_KANJI}")
    print(f"PyTorch  : {pt_top1} (acc {pt_correct}/8, {pt_ms:.1f}ms)")
    print(f"ONNX FP32: {fp32_top1} (match PT {fp32_match}/8, acc {fp32_correct}/8, {fp32_ms:.1f}ms)")
    print(f"ONNX INT8: {int8_top1} (match PT {int8_match}/8, acc {int8_correct}/8, {int8_ms:.1f}ms)")

    if int8_match >= 7:
        fp32_path.unlink(missing_ok=True)
        print(f"\nSelected INT8 ONNX: {int8_path} ({int8_path.stat().st_size / (1024 * 1024):.2f} MB)")
    else:
        int8_path.unlink(missing_ok=True)
        print(f"\nINT8 accuracy degraded ({int8_match}/8). Keeping FP32 ONNX: {fp32_path} ({fp32_path.stat().st_size / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
