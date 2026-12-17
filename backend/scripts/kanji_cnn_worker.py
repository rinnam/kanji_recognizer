import base64
import json
import os
import sys
import time
import traceback
from io import BytesIO
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.stdin.reconfigure(encoding="utf-8")


def emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def main() -> None:
    backend_root = Path(__file__).resolve().parent.parent
    model_path_env = (os.environ.get("KANJI_CNN_MODEL_PATH") or "").strip()
    model_path = Path(model_path_env) if model_path_env else (
        backend_root / "models" / "kanji" / "efficientnet_b3_kanji_n4_n5.pt"
    )
    data_json_env = (os.environ.get("KANJI_DATA_JSON_PATH") or "").strip()
    data_json_path = Path(data_json_env) if data_json_env else (
        backend_root / "data" / "jlpt-kanji.json"
    )

    if not model_path.exists():
        emit({
            "ready": False,
            "reason": f"Chưa tìm thấy tệp trọng số model: {model_path}",
        })
        return

    try:
        import cv2
        import numpy as np
        import torch
        import torch.nn as nn
        import torchvision.models as models
        import torchvision.transforms as transforms
        from PIL import Image
    except Exception as exc:
        emit({
            "ready": False,
            "reason": f"Thiếu thư viện Python AI ({exc.__class__.__name__}: {exc})",
        })
        return

    try:
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        checkpoint = torch.load(str(model_path), map_location=device, weights_only=False)

        num_classes = int(checkpoint["num_classes"])
        image_size = int(checkpoint.get("image_size", 300))

        if "train_idx_to_kanji" not in checkpoint:
            emit({
                "ready": False,
                "reason": "Checkpoint thiếu mapping train_idx_to_kanji",
            })
            return

        train_idx_to_kanji = {
            int(k): str(v) for k, v in checkpoint["train_idx_to_kanji"].items()
        }

        model = models.efficientnet_b3(weights=None)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
        model.load_state_dict(checkpoint["model_state_dict"])
        model = model.to(device)
        model.eval()

        kanji_dict: dict[str, dict] = {}
        if data_json_path.exists():
            with open(data_json_path, "r", encoding="utf-8") as f:
                for item in json.load(f):
                    ch = item.get("kanji")
                    if ch:
                        kanji_dict[str(ch)] = item

        predict_transform = transforms.Compose([
            transforms.Resize((image_size, image_size)),
            transforms.Grayscale(num_output_channels=3),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],
                std=[0.229, 0.224, 0.225],
            ),
        ])
    except Exception as exc:
        emit({
            "ready": False,
            "reason": f"Không thể nạp model EfficientNet-B3 ({exc.__class__.__name__}: {exc})",
        })
        return

    emit({
        "ready": True,
        "device": str(device),
        "numClasses": num_classes,
        "imageSize": image_size,
        "modelName": str(checkpoint.get("model_name") or "EfficientNet-B3 (N4-N5)"),
    })

    def crop_and_pad_square(thresh: "np.ndarray") -> "np.ndarray":
        coords = cv2.findNonZero(thresh)
        if coords is None:
            return thresh
        x, y, w, h = cv2.boundingRect(coords)
        if w <= 0 or h <= 0:
            return thresh
        cropped = thresh[y : y + h, x : x + w]
        max_dim = max(w, h)
        pad = max(8, int(round(max_dim * 0.15)))
        side = max_dim + pad * 2
        square = np.zeros((side, side), dtype=np.uint8)
        x_off = (side - w) // 2
        y_off = (side - h) // 2
        square[y_off : y_off + h, x_off : x_off + w] = cropped
        return square

    def pad_crop_square(cropped: "np.ndarray") -> "np.ndarray":
        ch, cw = cropped.shape[:2]
        if cw <= 0 or ch <= 0:
            return cropped
        max_dim = max(cw, ch)
        pad = max(8, int(round(max_dim * 0.15)))
        side = max_dim + pad * 2
        square = np.zeros((side, side), dtype=np.uint8)
        x_off = (side - cw) // 2
        y_off = (side - ch) // 2
        square[y_off : y_off + ch, x_off : x_off + cw] = cropped
        return square

    def normalize_box(
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        ref_w: float,
        ref_h: float,
        min_pad: float = 4.0,
    ) -> dict:
        rw = max(1.0, float(ref_w))
        rh = max(1.0, float(ref_h))
        bx0 = max(0.0, x0 - min_pad)
        by0 = max(0.0, y0 - min_pad)
        bx1 = min(rw, x1 + min_pad)
        by1 = min(rh, y1 + min_pad)
        return {
            "x": round(bx0 / rw, 4),
            "y": round(by0 / rh, 4),
            "width": round(max(0.01, (bx1 - bx0) / rw), 4),
            "height": round(max(0.01, (by1 - by0) / rh), 4),
        }

    def merge_x_groups_square_aware(groups: list, char_size: float) -> list:
        if len(groups) <= 1:
            return groups
        groups = sorted(groups, key=lambda g: (g["x0"], g["x1"]))
        overlap_tol = 0.04 * char_size
        merged = [
            {
                "x0": g["x0"],
                "y0": g["y0"],
                "x1": g["x1"],
                "y1": g["y1"],
                "items": list(g["items"]),
            }
            for g in groups[:1]
        ]
        for g in groups[1:]:
            prev = merged[-1]
            if g["x0"] <= prev["x1"] + overlap_tol:
                prev["x0"] = min(prev["x0"], g["x0"])
                prev["y0"] = min(prev["y0"], g["y0"])
                prev["x1"] = max(prev["x1"], g["x1"])
                prev["y1"] = max(prev["y1"], g["y1"])
                prev["items"].extend(g["items"])
            else:
                merged.append({
                    "x0": g["x0"],
                    "y0": g["y0"],
                    "x1": g["x1"],
                    "y1": g["y1"],
                    "items": list(g["items"]),
                })

        while len(merged) > 1:
            best_idx = -1
            best_gap = float("inf")
            for i in range(len(merged) - 1):
                a = merged[i]
                b = merged[i + 1]
                gap = b["x0"] - a["x1"]
                combined_w = max(a["x1"], b["x1"]) - min(a["x0"], b["x0"])
                w_a = a["x1"] - a["x0"]
                w_b = b["x1"] - b["x0"]
                min_w = min(w_a, w_b)
                can_merge = combined_w <= 1.22 * char_size and (
                    gap <= 0.25 * char_size
                    or (min_w < 0.42 * char_size and gap <= 0.34 * char_size)
                )
                if can_merge and gap < best_gap:
                    best_gap = gap
                    best_idx = i
            if best_idx < 0:
                break
            a = merged[best_idx]
            b = merged[best_idx + 1]
            merged[best_idx] = {
                "x0": min(a["x0"], b["x0"]),
                "y0": min(a["y0"], b["y0"]),
                "x1": max(a["x1"], b["x1"]),
                "y1": max(a["y1"], b["y1"]),
                "items": a["items"] + b["items"],
            }
            del merged[best_idx + 1]

        return merged

    def segment_strokes(strokes: list, auto_segment: bool) -> list:
        stroke_groups = []
        ax0, ay0, ax1, ay1 = float("inf"), float("inf"), float("-inf"), float("-inf")
        for stroke in strokes:
            if not isinstance(stroke, list) or len(stroke) == 0:
                continue
            pts = []
            sx0, sy0, sx1, sy1 = float("inf"), float("inf"), float("-inf"), float("-inf")
            for pt in stroke:
                if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                    px = float(pt[0])
                    py = float(pt[1])
                    pts.append([px, py])
                    sx0 = min(sx0, px)
                    sy0 = min(sy0, py)
                    sx1 = max(sx1, px)
                    sy1 = max(sy1, py)
            if not pts:
                continue
            ax0 = min(ax0, sx0)
            ay0 = min(ay0, sy0)
            ax1 = max(ax1, sx1)
            ay1 = max(ay1, sy1)
            stroke_groups.append({
                "x0": sx0,
                "y0": sy0,
                "x1": sx1,
                "y1": sy1,
                "items": [pts],
            })

        if not stroke_groups:
            return []

        if len(stroke_groups) == 1 or not auto_segment:
            return [{
                "x0": ax0,
                "y0": ay0,
                "x1": ax1,
                "y1": ay1,
                "strokes": [item for g in stroke_groups for item in g["items"]],
            }]

        total_w = ax1 - ax0
        total_h = ay1 - ay0
        if total_h <= 0 or (total_w / max(total_h, 1.0)) < 1.32:
            return [{
                "x0": ax0,
                "y0": ay0,
                "x1": ax1,
                "y1": ay1,
                "strokes": [item for g in stroke_groups for item in g["items"]],
            }]

        char_size = max(total_h, 48.0)
        merged = merge_x_groups_square_aware(stroke_groups, char_size)
        if len(merged) > 8:
            merged = merged[:8]

        return [
            {
                "x0": g["x0"],
                "y0": g["y0"],
                "x1": g["x1"],
                "y1": g["y1"],
                "strokes": g["items"],
            }
            for g in merged
        ]

    def render_stroke_segment_to_thresh(seg_strokes: list) -> "np.ndarray":
        xs = []
        ys = []
        clean_strokes = []
        for stroke in seg_strokes:
            if not isinstance(stroke, list) or len(stroke) == 0:
                continue
            pts = []
            for pt in stroke:
                if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                    px = float(pt[0])
                    py = float(pt[1])
                    pts.append([px, py])
                    xs.append(px)
                    ys.append(py)
            if pts:
                clean_strokes.append(pts)

        if not xs or not ys:
            return np.zeros((64, 64), dtype=np.uint8)

        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        seg_w = max(1.0, max_x - min_x)
        seg_h = max(1.0, max_y - min_y)
        max_dim = max(seg_w, seg_h, 16.0)
        pad = max(8, int(round(max_dim * 0.15)))
        side = int(round(max_dim)) + pad * 2
        x_off = (side - seg_w) / 2.0 - min_x
        y_off = (side - seg_h) / 2.0 - min_y

        canvas = np.full((side, side), 255, dtype=np.uint8)
        thickness = max(4, int(round(max_dim * 0.05)))
        for pts in clean_strokes:
            shifted = [[int(round(px + x_off)), int(round(py + y_off))] for px, py in pts]
            if len(shifted) == 1:
                cx, cy = shifted[0]
                cv2.circle(canvas, (cx, cy), max(3, thickness // 2), 0, -1, lineType=cv2.LINE_AA)
            else:
                arr = np.array(shifted, dtype=np.int32).reshape((-1, 1, 2))
                cv2.polylines(
                    canvas,
                    [arr],
                    isClosed=False,
                    color=0,
                    thickness=thickness,
                    lineType=cv2.LINE_AA,
                )
        thresh = 255 - canvas
        return cv2.resize(thresh, (64, 64), interpolation=cv2.INTER_AREA)

    def image_base64_to_raw_thresh(b64: str, is_upload: bool) -> "np.ndarray":
        raw_b64 = b64.split(",", 1)[1] if "," in b64 else b64
        img_bytes = base64.b64decode(raw_b64)
        pil_img = Image.open(BytesIO(img_bytes))
        if pil_img.mode in ("RGBA", "LA") or (
            pil_img.mode == "P" and "transparency" in pil_img.info
        ):
            rgba = pil_img.convert("RGBA")
            white_bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            white_bg.paste(rgba, mask=rgba.split()[3])
            rgb_img = white_bg.convert("RGB")
        else:
            rgb_img = pil_img.convert("RGB")

        img_np = np.array(rgb_img)
        gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
        if is_upload:
            _, thresh = cv2.threshold(
                gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
            )
            return thresh
        _, thresh = cv2.threshold(gray, 150, 255, cv2.THRESH_BINARY_INV)
        kernel = np.ones((5, 5), np.uint8)
        return cv2.dilate(thresh, kernel, iterations=1)

    def image_base64_to_thresh(b64: str, is_upload: bool) -> "np.ndarray":
        thresh = image_base64_to_raw_thresh(b64, is_upload)
        if is_upload:
            return crop_and_pad_square(thresh)
        sq = crop_and_pad_square(thresh)
        return cv2.resize(sq, (64, 64), interpolation=cv2.INTER_AREA)

    def segment_image_thresh(raw_thresh: "np.ndarray", is_upload: bool, auto_segment: bool) -> list:
        ih, iw = raw_thresh.shape[:2]
        coords = cv2.findNonZero(raw_thresh)
        if coords is None:
            sq = raw_thresh if is_upload else cv2.resize(raw_thresh, (64, 64), interpolation=cv2.INTER_AREA)
            return [{"thresh": sq, "box": {"x": 0.0, "y": 0.0, "width": 1.0, "height": 1.0}}]

        ax, ay, aw, ah = cv2.boundingRect(coords)
        if not auto_segment or ah <= 0 or (aw / max(float(ah), 1.0)) < 1.32:
            sq = crop_and_pad_square(raw_thresh)
            if not is_upload:
                sq = cv2.resize(sq, (64, 64), interpolation=cv2.INTER_AREA)
            return [{
                "thresh": sq,
                "box": normalize_box(float(ax), float(ay), float(ax + aw), float(ay + ah), iw, ih),
            }]

        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(raw_thresh, connectivity=8)
        groups = []
        for lbl in range(1, num_labels):
            area = int(stats[lbl, cv2.CC_STAT_AREA])
            if area < 12:
                continue
            cx = float(stats[lbl, cv2.CC_STAT_LEFT])
            cy = float(stats[lbl, cv2.CC_STAT_TOP])
            cw = float(stats[lbl, cv2.CC_STAT_WIDTH])
            ch = float(stats[lbl, cv2.CC_STAT_HEIGHT])
            groups.append({
                "x0": cx,
                "y0": cy,
                "x1": cx + cw,
                "y1": cy + ch,
                "items": [lbl],
            })

        if len(groups) <= 1:
            sq = crop_and_pad_square(raw_thresh)
            if not is_upload:
                sq = cv2.resize(sq, (64, 64), interpolation=cv2.INTER_AREA)
            return [{
                "thresh": sq,
                "box": normalize_box(float(ax), float(ay), float(ax + aw), float(ay + ah), iw, ih),
            }]

        merged = merge_x_groups_square_aware(groups, max(float(ah), 48.0))
        if len(merged) > 8:
            merged = merged[:8]

        segments_out = []
        for g in merged:
            x0 = max(0, int(g["x0"]))
            y0 = max(0, int(g["y0"]))
            x1 = min(iw, int(round(g["x1"])))
            y1 = min(ih, int(round(g["y1"])))
            sub_labels = labels[y0:y1, x0:x1]
            sub_thresh = raw_thresh[y0:y1, x0:x1]
            mask = np.isin(sub_labels, g["items"])
            isolated = np.where(mask, sub_thresh, 0).astype(np.uint8)
            sq = pad_crop_square(isolated)
            if not is_upload:
                sq = cv2.resize(sq, (64, 64), interpolation=cv2.INTER_AREA)
            segments_out.append({
                "thresh": sq,
                "box": normalize_box(g["x0"], g["y0"], g["x1"], g["y1"], iw, ih),
            })
        return segments_out

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = ""
        try:
            t0 = time.perf_counter()
            payload = json.loads(line)
            req_id = str(payload.get("id", ""))
            image_b64 = payload.get("imageBase64")
            strokes = payload.get("strokes")
            canvas_size = int(payload.get("canvasSize") or 280)
            canvas_width = int(payload.get("canvasWidth") or canvas_size)
            canvas_height = int(payload.get("canvasHeight") or canvas_size)
            is_upload = bool(payload.get("isUpload", False))
            auto_segment = bool(payload.get("autoSegment", True))

            has_image = isinstance(image_b64, str) and len(image_b64.strip()) > 0
            has_strokes = isinstance(strokes, list) and len(strokes) > 0

            if not has_image and not has_strokes:
                emit({"id": req_id, "error": "Thiếu imageBase64 hoặc strokes"})
                continue

            prepared_segments = []
            if has_strokes:
                stroke_segs = segment_strokes(strokes, auto_segment)
                if len(stroke_segs) > 1:
                    for seg in stroke_segs:
                        seg_thresh = render_stroke_segment_to_thresh(seg["strokes"])
                        prepared_segments.append({
                            "thresh": seg_thresh,
                            "box": normalize_box(
                                seg["x0"],
                                seg["y0"],
                                seg["x1"],
                                seg["y1"],
                                canvas_width,
                                canvas_height,
                            ),
                        })
                elif len(stroke_segs) == 1:
                    seg = stroke_segs[0]
                    seg_thresh = (
                        image_base64_to_thresh(image_b64.strip(), is_upload)
                        if has_image
                        else render_stroke_segment_to_thresh(seg["strokes"])
                    )
                    prepared_segments.append({
                        "thresh": seg_thresh,
                        "box": normalize_box(
                            seg["x0"],
                            seg["y0"],
                            seg["x1"],
                            seg["y1"],
                            canvas_width,
                            canvas_height,
                        ),
                    })

            if not prepared_segments and has_image:
                raw_thresh = image_base64_to_raw_thresh(image_b64.strip(), is_upload)
                prepared_segments = segment_image_thresh(raw_thresh, is_upload, auto_segment)

            if not prepared_segments:
                emit({"id": req_id, "error": "Không có nét vẽ hợp lệ để nhận diện"})
                continue

            tensors = []
            for seg in prepared_segments:
                image_rgb = cv2.cvtColor(seg["thresh"], cv2.COLOR_GRAY2RGB)
                pil_image = Image.fromarray(image_rgb)
                tensors.append(predict_transform(pil_image))

            batch_tensor = torch.stack(tensors).to(device)
            top_count = min(10, num_classes)

            with torch.no_grad():
                outputs = model(batch_tensor)
                probs = torch.nn.functional.softmax(outputs, dim=1)
                top_k = torch.topk(probs, top_count, dim=1)

            segments_out = []
            for seg_idx, seg in enumerate(prepared_segments):
                seg_preds = []
                for i in range(top_count):
                    class_index = int(top_k.indices[seg_idx][i])
                    kanji_char = train_idx_to_kanji.get(class_index)
                    if not kanji_char:
                        continue
                    conf = float(top_k.values[seg_idx][i])
                    meta = kanji_dict.get(kanji_char, {})
                    seg_preds.append({
                        "kanji": kanji_char,
                        "confidence": round(conf, 4),
                        "source": "efficientnet-b3",
                        "jlpt": str(meta.get("jlpt") or ""),
                        "meaningHv": str(meta.get("meaning_hv") or ""),
                        "meaningVi": str(meta.get("meaning_vi") or meta.get("meaning_hv") or ""),
                        "readingOn": str(meta.get("reading_on") or ""),
                        "readingKun": str(meta.get("reading_kun") or ""),
                        "strokes": int(meta.get("strokes") or 0),
                    })
                segments_out.append({
                    "index": seg_idx,
                    "box": seg["box"],
                    "predictions": seg_preds,
                })

            is_compound = len(segments_out) > 1
            compound_text = "".join(
                seg["predictions"][0]["kanji"]
                for seg in segments_out
                if seg["predictions"]
            )
            first_predictions = segments_out[0]["predictions"] if segments_out else []

            latency_ms = int(round((time.perf_counter() - t0) * 1000))
            emit({
                "id": req_id,
                "predictions": first_predictions,
                "segments": segments_out,
                "isCompound": is_compound,
                "compoundText": compound_text,
                "latencyMs": latency_ms,
            })
        except Exception as exc:
            emit({
                "id": req_id,
                "error": f"{exc.__class__.__name__}: {exc}",
                "trace": traceback.format_exc(limit=2),
            })


if __name__ == "__main__":
    main()
