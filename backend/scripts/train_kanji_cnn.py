import argparse
import json
import math
import os
import random
import time
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageDraw, ImageFont
from torch.utils.data import DataLoader, Dataset
import torchvision.models as models
import torchvision.transforms as transforms

DEFAULT_DATASET = r"D:\Ki_2_nam_3\Học Máy\KanjiML\dataset_output_N5"
TARGET_LEVELS = {"N5", "N4", "N3"}

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\UDDigiKyokashoN-R.ttc",
    r"C:\Windows\Fonts\UDDigiKyokashoN-B.ttc",
    r"C:\Windows\Fonts\meiryo.ttc",
    r"C:\Windows\Fonts\YuGothR.ttc",
    r"C:\Windows\Fonts\YuGothB.ttc",
    r"C:\Windows\Fonts\msmincho.ttc",
]


def crop_and_pad_square(gray_arr: np.ndarray, out_size: int = 64) -> Image.Image:
    """Matches kanji_cnn_worker.py bounding-box crop + 15% square padding + 64x64 resize."""
    _, binary = cv2.threshold(gray_arr, 25, 255, cv2.THRESH_BINARY)
    coords = cv2.findNonZero(binary)
    if coords is None:
        resized = cv2.resize(gray_arr, (out_size, out_size), interpolation=cv2.INTER_AREA)
        return Image.fromarray(resized)
    x, y, w, h = cv2.boundingRect(coords)
    if w <= 0 or h <= 0:
        resized = cv2.resize(gray_arr, (out_size, out_size), interpolation=cv2.INTER_AREA)
        return Image.fromarray(resized)
    cropped = gray_arr[y : y + h, x : x + w]
    max_dim = max(w, h)
    pad = max(6, int(round(max_dim * 0.15)))
    side = max_dim + pad * 2
    square = np.zeros((side, side), dtype=np.uint8)
    x_off = (side - w) // 2
    y_off = (side - h) // 2
    square[y_off : y_off + h, x_off : x_off + w] = cropped
    resized = cv2.resize(square, (out_size, out_size), interpolation=cv2.INTER_AREA)
    return Image.fromarray(resized)


def parse_ref_patterns(ref_path: Path) -> dict[str, list]:
    """Parses KanjiCanvas.refPatterns entries from mobile/public/ref-patterns.js."""
    patterns: dict[str, list] = {}
    with open(ref_path, "r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s.startswith('["'):
                continue
            if s.endswith(","):
                s = s[:-1]
            try:
                entry = json.loads(s)
            except Exception:
                continue
            if isinstance(entry, list) and len(entry) >= 3 and isinstance(entry[0], str):
                ch = entry[0]
                if ch not in patterns and isinstance(entry[2], list) and len(entry[2]) > 0:
                    patterns[ch] = entry[2]
    return patterns


def render_stroke_variation(strokes: list, rng: random.Random) -> Image.Image:
    """Renders realistic hand-drawn variation of ref-patterns strokes (white on black)."""
    all_pts = [pt for st in strokes for pt in st if len(pt) >= 2]
    if not all_pts:
        return Image.fromarray(np.zeros((64, 64), dtype=np.uint8))

    xs = [p[0] for p in all_pts]
    ys = [p[1] for p in all_pts]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    span = max(max_x - min_x, max_y - min_y, 1.0)
    cx = (min_x + max_x) / 2.0
    cy = (min_y + max_y) / 2.0

    size = 256
    target_span = size * rng.uniform(0.62, 0.78)
    scale = target_span / span
    angle = math.radians(rng.uniform(-9.0, 9.0))
    cos_a, sin_a = math.cos(angle), math.sin(angle)

    canvas = np.zeros((size, size), dtype=np.uint8)
    thickness = rng.randint(5, 16)

    for st in strokes:
        if len(st) == 0:
            continue
        sx_shift = rng.uniform(-6.0, 6.0)
        sy_shift = rng.uniform(-6.0, 6.0)
        s_scale = rng.uniform(0.94, 1.06)
        pts = []
        for p in st:
            if len(p) < 2:
                continue
            dx = (p[0] - cx) * scale * s_scale
            dy = (p[1] - cy) * scale * s_scale
            rx = dx * cos_a - dy * sin_a + size / 2.0 + sx_shift
            ry = dx * sin_a + dy * cos_a + size / 2.0 + sy_shift
            pts.append([int(round(rx)), int(round(ry))])
        if len(pts) == 1:
            cv2.circle(canvas, (pts[0][0], pts[0][1]), max(3, thickness // 2), 255, -1, lineType=cv2.LINE_AA)
        elif len(pts) > 1:
            arr = np.array(pts, dtype=np.int32).reshape((-1, 1, 2))
            cv2.polylines(canvas, [arr], False, 255, thickness=thickness, lineType=cv2.LINE_AA)

    if rng.random() < 0.45:
        canvas = cv2.GaussianBlur(canvas, (3, 3), 0)
    return crop_and_pad_square(canvas, 64)


def render_font_sample(ch: str, font: ImageFont.FreeTypeFont) -> Image.Image | None:
    try:
        img = Image.new("L", (160, 160), 0)
        draw = ImageDraw.Draw(img)
        bbox = draw.textbbox((0, 0), ch, font=font)
        w = bbox[2] - bbox[0]
        h = bbox[3] - bbox[1]
        if w <= 4 or h <= 4:
            return None
        x = (160 - w) // 2 - bbox[0]
        y = (160 - h) // 2 - bbox[1]
        draw.text((x, y), ch, fill=255, font=font)
        arr = np.array(img, dtype=np.uint8)
        return crop_and_pad_square(arr, 64)
    except Exception:
        return None


class KanjiMemoryDataset(Dataset):
    def __init__(self, samples: list[tuple[Image.Image, int]], transform: transforms.Compose):
        self.samples = samples
        self.transform = transform

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int):
        img, label = self.samples[idx]
        return self.transform(img), label


def build_datasets(
    dataset_dir: Path,
    kanji_json_path: Path,
    ref_patterns_path: Path,
    stroke_variations: int = 32,
    val_ratio: float = 0.15,
    seed: int = 42,
):
    with open(kanji_json_path, "r", encoding="utf-8") as f:
        kanji_list = json.load(f)

    ref_patterns = parse_ref_patterns(ref_patterns_path)

    kanji_to_json_id: dict[str, int] = {}
    selected_set: set[str] = set()
    for item in kanji_list:
        ch = item.get("kanji")
        jid = item.get("id")
        lvl = str(item.get("jlpt") or "").strip().upper()
        if not ch or jid is None:
            continue
        if ch not in kanji_to_json_id:
            kanji_to_json_id[str(ch)] = int(jid)
        if lvl in TARGET_LEVELS and (ch in ref_patterns or (dataset_dir / ch).is_dir()):
            selected_set.add(str(ch))

    selected_kanji = sorted(selected_set)
    if not selected_kanji:
        raise RuntimeError("No JLPT N5-N3 Kanji classes resolved.")

    loaded_fonts: list[ImageFont.FreeTypeFont] = []
    for fp in FONT_CANDIDATES:
        if os.path.exists(fp):
            try:
                loaded_fonts.append(ImageFont.truetype(fp, 112))
            except Exception:
                pass

    train_idx_to_kanji: dict[int, str] = {}
    train_idx_to_json_id: dict[int, int] = {}
    train_samples: list[tuple[Image.Image, int]] = []
    val_samples: list[tuple[Image.Image, int]] = []

    rng = random.Random(seed)
    etl_count = 0
    stroke_count = 0
    font_count = 0

    for class_idx, ch in enumerate(selected_kanji):
        train_idx_to_kanji[class_idx] = ch
        train_idx_to_json_id[class_idx] = kanji_to_json_id[ch]

        class_imgs: list[Image.Image] = []

        # 1. Real ETL9B handwriting if available
        etl_folder = dataset_dir / ch
        if etl_folder.is_dir():
            files = sorted(
                f for f in etl_folder.iterdir()
                if f.is_file() and f.suffix.lower() in {".png", ".jpg", ".jpeg", ".bmp"}
            )
            for fpath in files[:32]:
                with Image.open(fpath) as im:
                    arr = np.array(im.convert("L"), dtype=np.uint8)
                corners = [int(arr[0, 0]), int(arr[0, -1]), int(arr[-1, 0]), int(arr[-1, -1])]
                if sum(corners) / 4.0 > 127.0:
                    arr = 255 - arr
                class_imgs.append(crop_and_pad_square(arr, 64))
                etl_count += 1

        # 2. Hand-drawn stroke variations from ref-patterns.js
        if ch in ref_patterns:
            strokes = ref_patterns[ch]
            for _ in range(stroke_variations):
                class_imgs.append(render_stroke_variation(strokes, rng))
                stroke_count += 1

        # 3. Japanese textbook & print fonts
        for font in loaded_fonts:
            f_img = render_font_sample(ch, font)
            if f_img is not None:
                class_imgs.append(f_img)
                font_count += 1

        rng.shuffle(class_imgs)
        val_n = max(4, int(round(len(class_imgs) * val_ratio)))
        for img in class_imgs[:val_n]:
            val_samples.append((img, class_idx))
        for img in class_imgs[val_n:]:
            train_samples.append((img, class_idx))

    print(
        f"Sources built for {len(selected_kanji)} N5-N3 classes: etl={etl_count}, strokes={stroke_count}, fonts={font_count}",
        flush=True,
    )
    return train_samples, val_samples, train_idx_to_kanji, train_idx_to_json_id


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device) -> tuple[float, float]:
    model.eval()
    total = 0
    top1_correct = 0
    top5_correct = 0
    with torch.no_grad():
        for images, labels in loader:
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                logits = model(images)
            _, top5 = torch.topk(logits, k=min(5, logits.shape[1]), dim=1)
            total += labels.size(0)
            top1_correct += int((top5[:, 0] == labels).sum().item())
            top5_correct += int((top5 == labels.unsqueeze(1)).any(dim=1).sum().item())
    return top1_correct / max(1, total), top5_correct / max(1, total)


def main() -> None:
    backend_root = Path(__file__).resolve().parent.parent
    repo_root = backend_root.parent
    parser = argparse.ArgumentParser(description="Train EfficientNet-B3 JLPT N5-N3 Kanji recognizer")
    parser.add_argument("--dataset", default=DEFAULT_DATASET)
    parser.add_argument("--kanji-json", default=str(backend_root / "data" / "jlpt-kanji.json"))
    parser.add_argument("--ref-patterns", default=str(repo_root / "mobile" / "public" / "ref-patterns.js"))
    parser.add_argument(
        "--output",
        default=str(backend_root / "models" / "kanji" / "efficientnet_b3_kanji_n4_n5.pt"),
    )
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--image-size", type=int, default=128)
    parser.add_argument("--lr", type=float, default=1e-3)
    args = parser.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}" + (f" ({torch.cuda.get_device_name(0)})" if device.type == "cuda" else ""), flush=True)

    t0 = time.perf_counter()
    train_samples, val_samples, idx_to_kanji, idx_to_json_id = build_datasets(
        Path(args.dataset), Path(args.kanji_json), Path(args.ref_patterns)
    )
    num_classes = len(idx_to_kanji)
    print(
        f"Dataset ready: {num_classes} classes, train={len(train_samples)}, val={len(val_samples)} in {time.perf_counter() - t0:.1f}s",
        flush=True,
    )

    train_transform = transforms.Compose([
        transforms.Resize((args.image_size, args.image_size)),
        transforms.RandomAffine(degrees=6, translate=(0.06, 0.06), scale=(0.90, 1.10)),
        transforms.Grayscale(num_output_channels=3),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    val_transform = transforms.Compose([
        transforms.Resize((args.image_size, args.image_size)),
        transforms.Grayscale(num_output_channels=3),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(
        KanjiMemoryDataset(train_samples, train_transform),
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=0,
        pin_memory=(device.type == "cuda"),
    )
    val_loader = DataLoader(
        KanjiMemoryDataset(val_samples, val_transform),
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=0,
        pin_memory=(device.type == "cuda"),
    )

    model = models.efficientnet_b3(weights=models.EfficientNet_B3_Weights.DEFAULT)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
    model = model.to(device)

    criterion = nn.CrossEntropyLoss(label_smoothing=0.05)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    scaler = torch.amp.GradScaler("cuda", enabled=(device.type == "cuda"))

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    best_val_top1 = 0.0
    best_val_top5 = 0.0

    for epoch in range(1, args.epochs + 1):
        ep_start = time.perf_counter()
        model.train()
        running_loss = 0.0
        steps = 0

        for images, labels in train_loader:
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=(device.type == "cuda")):
                logits = model(images)
                loss = criterion(logits, labels)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            running_loss += float(loss.item())
            steps += 1

        scheduler.step()
        val_top1, val_top5 = evaluate(model, val_loader, device)
        avg_loss = running_loss / max(1, steps)
        elapsed = time.perf_counter() - ep_start

        marker = ""
        if val_top1 >= best_val_top1:
            best_val_top1 = val_top1
            best_val_top5 = val_top5
            torch.save(
                {
                    "model_state_dict": model.state_dict(),
                    "num_classes": num_classes,
                    "image_size": args.image_size,
                    "train_idx_to_kanji": idx_to_kanji,
                    "train_idx_to_json_id": idx_to_json_id,
                    "model_name": f"EfficientNet-B3 (JLPT N5-N3 · {num_classes} Kanji)",
                    "val_top1": round(val_top1, 4),
                    "val_top5": round(val_top5, 4),
                },
                output_path,
            )
            marker = " [SAVED BEST]"

        print(
            f"Epoch {epoch:02d}/{args.epochs:02d} | loss={avg_loss:.4f} | val_top1={val_top1*100:.2f}% | val_top5={val_top5*100:.2f}% | {elapsed:.1f}s{marker}",
            flush=True,
        )

    print(
        f"DONE! Best val_top1={best_val_top1*100:.2f}%, val_top5={best_val_top5*100:.2f}%. Saved to {output_path} ({os.path.getsize(output_path):,} bytes)",
        flush=True,
    )


if __name__ == "__main__":
    main()
