import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import type {
  KanjiCnnInferInput,
  KanjiCnnInferResult,
  KanjiCnnPrediction,
  KanjiCnnSegment,
  KanjiCnnStatus,
  KanjiSegmentBox,
} from './kanji-cnn.service.js';

interface KanjiLabelsFile {
  modelName?: string;
  imageSize?: number;
  numClasses?: number;
  labels: string[];
}

interface KanjiMetaEntry {
  jlpt: string;
  meaningHv: string;
  meaningVi: string;
  readingOn: string;
  readingKun: string;
  strokes: number;
}

interface XGroup<T> {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  items: T[];
}

interface StrokeSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  strokes: number[][][];
}

interface PreparedGraySegment {
  gray: Uint8Array;
  width: number;
  height: number;
  box: KanjiSegmentBox;
}

const DEFAULT_ONNX_MODEL_NAME = 'EfficientNet-B3 (JLPT N5-N3 · 620 Kanji)';
const STARTUP_FAILURE_COOLDOWN_MS = 60_000;
const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

let session: ort.InferenceSession | null = null;
let loadedLabels: string[] = [];
let loadedImageSize = 128;
let loadedModelName = DEFAULT_ONNX_MODEL_NAME;
let loadedModelPath = '';
let kanjiMetaMap: Map<string, KanjiMetaEntry> | null = null;
let readyPromise: Promise<KanjiCnnStatus> | null = null;
let cachedStatus: KanjiCnnStatus | null = null;
let lastFailureAt = 0;
let lastFailureKey = '';
let inferQueue: Promise<void> = Promise.resolve();

function runSerializedInference<T>(fn: () => Promise<T>): Promise<T> {
  const next = inferQueue.then(fn, fn);
  inferQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function resolveBackendRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'models', 'kanji', 'kanji_labels.json'))) {
    return cwd;
  }
  const nested = path.join(cwd, 'backend');
  if (fs.existsSync(path.join(nested, 'models', 'kanji', 'kanji_labels.json'))) {
    return nested;
  }
  if (fs.existsSync(path.join(cwd, 'scripts', 'kanji_cnn_worker.py'))) {
    return cwd;
  }
  return fs.existsSync(nested) ? nested : cwd;
}

export function resolveKanjiOnnxModelPath(): string {
  const envPath = process.env.KANJI_ONNX_MODEL_PATH?.trim();
  if (envPath) return path.resolve(envPath);
  const modelsDir = path.join(resolveBackendRoot(), 'models', 'kanji');
  const fp32 = path.join(modelsDir, 'kanji_b3_fp32.onnx');
  if (fs.existsSync(fp32)) return fp32;
  const int8 = path.join(modelsDir, 'kanji_b3_int8.onnx');
  if (fs.existsSync(int8)) return int8;
  return fp32;
}

function resolveLabelsPath(): string {
  return path.join(resolveBackendRoot(), 'models', 'kanji', 'kanji_labels.json');
}

function resolveDataJsonPath(): string {
  return path.join(resolveBackendRoot(), 'data', 'jlpt-kanji.json');
}

export function hasOnnxConfigOrFile(): boolean {
  if (process.env.KANJI_ONNX_MODEL_URL?.trim()) return true;
  if (process.env.KANJI_ONNX_MODEL_PATH?.trim()) {
    return fs.existsSync(resolveKanjiOnnxModelPath());
  }
  return fs.existsSync(resolveKanjiOnnxModelPath());
}

export function resetKanjiOnnxSession(): void {
  session = null;
  readyPromise = null;
  cachedStatus = null;
  loadedModelPath = '';
}

function getKanjiMetaMap(): Map<string, KanjiMetaEntry> {
  if (kanjiMetaMap) return kanjiMetaMap;
  const map = new Map<string, KanjiMetaEntry>();
  const dataPath = resolveDataJsonPath();
  if (fs.existsSync(dataPath)) {
    try {
      const items = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as Array<{
        kanji?: string;
        jlpt?: string;
        meaning_hv?: string;
        meaning_vi?: string;
        reading_on?: string;
        reading_kun?: string;
        strokes?: number;
      }>;
      if (Array.isArray(items)) {
        for (const item of items) {
          if (!item?.kanji) continue;
          map.set(String(item.kanji), {
            jlpt: String(item.jlpt || ''),
            meaningHv: String(item.meaning_hv || ''),
            meaningVi: String(item.meaning_vi || item.meaning_hv || ''),
            readingOn: String(item.reading_on || ''),
            readingKun: String(item.reading_kun || ''),
            strokes: Number(item.strokes || 0),
          });
        }
      }
    } catch {
      // ignore invalid json
    }
  }
  kanjiMetaMap = map;
  return map;
}

async function ensureOnnxModelFile(targetPath: string, modelUrl?: string): Promise<string | null> {
  if (fs.existsSync(targetPath)) return targetPath;

  const tmpFallback = path.join(
    os.tmpdir(),
    'kanji-smart-models',
    path.basename(targetPath),
  );
  if (fs.existsSync(tmpFallback)) return tmpFallback;

  if (!modelUrl) return null;

  let destPath = targetPath;
  try {
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
  } catch {
    destPath = tmpFallback;
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
  }

  const res = await fetch(modelUrl, {
    redirect: 'follow',
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`Tải ONNX model thất bại (HTTP ${res.status})`);
  }
  const arrayBuf = await res.arrayBuffer();
  const tmpFile = `${destPath}.tmp-${Date.now()}`;
  await fsp.writeFile(tmpFile, Buffer.from(arrayBuf));
  await fsp.rename(tmpFile, destPath);
  return destPath;
}

async function ensureOnnxReady(): Promise<KanjiCnnStatus> {
  const configuredPath = resolveKanjiOnnxModelPath();
  const modelUrl = process.env.KANJI_ONNX_MODEL_URL?.trim();
  const labelsPath = resolveLabelsPath();
  const failureKey = `${configuredPath}|${modelUrl || ''}`;

  if (session && cachedStatus?.available && loadedModelPath) {
    return cachedStatus;
  }

  if (readyPromise) {
    return readyPromise;
  }

  if (
    cachedStatus &&
    !cachedStatus.available &&
    lastFailureKey === failureKey &&
    Date.now() - lastFailureAt < STARTUP_FAILURE_COOLDOWN_MS
  ) {
    return cachedStatus;
  }

  readyPromise = (async (): Promise<KanjiCnnStatus> => {
    try {
      if (!fs.existsSync(labelsPath)) {
        const fail: KanjiCnnStatus = {
          available: false,
          modelName: DEFAULT_ONNX_MODEL_NAME,
          modelPath: configuredPath,
          reason: `Thiếu tệp nhãn ONNX: ${labelsPath}`,
        };
        lastFailureAt = Date.now();
        lastFailureKey = failureKey;
        cachedStatus = fail;
        return fail;
      }

      const resolvedPath = await ensureOnnxModelFile(configuredPath, modelUrl);
      if (!resolvedPath || !fs.existsSync(resolvedPath)) {
        const fail: KanjiCnnStatus = {
          available: false,
          modelName: DEFAULT_ONNX_MODEL_NAME,
          modelPath: configuredPath,
          reason: 'Chưa có tệp ONNX và chưa cấu hình KANJI_ONNX_MODEL_URL.',
        };
        lastFailureAt = Date.now();
        lastFailureKey = failureKey;
        cachedStatus = fail;
        return fail;
      }

      const labelsData = JSON.parse(fs.readFileSync(labelsPath, 'utf-8')) as KanjiLabelsFile;
      if (!Array.isArray(labelsData.labels) || labelsData.labels.length === 0) {
        throw new Error('kanji_labels.json không chứa danh sách nhãn hợp lệ.');
      }

      loadedLabels = labelsData.labels;
      loadedImageSize = Number(labelsData.imageSize) || 128;
      loadedModelName = labelsData.modelName || DEFAULT_ONNX_MODEL_NAME;
      loadedModelPath = resolvedPath;

      session = await ort.InferenceSession.create(resolvedPath, {
        executionProviders: ['cpu'],
        graphOptimizationLevel: 'all',
      });

      const okStatus: KanjiCnnStatus = {
        available: true,
        modelName: loadedModelName,
        modelPath: resolvedPath,
        numClasses: loadedLabels.length,
        imageSize: loadedImageSize,
        device: 'onnx-cpu',
      };
      cachedStatus = okStatus;
      return okStatus;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastFailureAt = Date.now();
      lastFailureKey = failureKey;
      const fail: KanjiCnnStatus = {
        available: false,
        modelName: DEFAULT_ONNX_MODEL_NAME,
        modelPath: configuredPath,
        reason: `Không khởi tạo được ONNX runtime (${msg})`,
      };
      cachedStatus = fail;
      session = null;
      return fail;
    } finally {
      readyPromise = null;
    }
  })();

  return readyPromise;
}

export async function getKanjiOnnxStatus(): Promise<KanjiCnnStatus> {
  return ensureOnnxReady();
}

function normalizeBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  refW: number,
  refH: number,
  minPad = 4,
): KanjiSegmentBox {
  const rw = Math.max(1, refW);
  const rh = Math.max(1, refH);
  const bx0 = Math.max(0, x0 - minPad);
  const by0 = Math.max(0, y0 - minPad);
  const bx1 = Math.min(rw, x1 + minPad);
  const by1 = Math.min(rh, y1 + minPad);
  const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
  return {
    x: round4(bx0 / rw),
    y: round4(by0 / rh),
    width: round4(Math.max(0.01, (bx1 - bx0) / rw)),
    height: round4(Math.max(0.01, (by1 - by0) / rh)),
  };
}

export function mergeXGroupsSquareAware<T>(groups: XGroup<T>[], charSize: number): XGroup<T>[] {
  if (groups.length <= 1) return groups;
  const sorted = [...groups].sort((a, b) => a.x0 - b.x0 || a.x1 - b.x1);
  const overlapTol = 0.04 * charSize;

  const first = sorted[0]!;
  const merged: XGroup<T>[] = [
    { x0: first.x0, y0: first.y0, x1: first.x1, y1: first.y1, items: [...first.items] },
  ];

  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i]!;
    const prev = merged[merged.length - 1]!;
    if (g.x0 <= prev.x1 + overlapTol) {
      prev.x0 = Math.min(prev.x0, g.x0);
      prev.y0 = Math.min(prev.y0, g.y0);
      prev.x1 = Math.max(prev.x1, g.x1);
      prev.y1 = Math.max(prev.y1, g.y1);
      prev.items.push(...g.items);
    } else {
      merged.push({ x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, items: [...g.items] });
    }
  }

  while (merged.length > 1) {
    let bestIdx = -1;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let i = 0; i < merged.length - 1; i++) {
      const a = merged[i]!;
      const b = merged[i + 1]!;
      const gap = b.x0 - a.x1;
      const combinedW = Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0);
      const minW = Math.min(a.x1 - a.x0, b.x1 - b.x0);
      const canMerge =
        combinedW <= 1.22 * charSize &&
        (gap <= 0.25 * charSize || (minW < 0.42 * charSize && gap <= 0.34 * charSize));
      if (canMerge && gap < bestGap) {
        bestGap = gap;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const a = merged[bestIdx]!;
    const b = merged[bestIdx + 1]!;
    merged[bestIdx] = {
      x0: Math.min(a.x0, b.x0),
      y0: Math.min(a.y0, b.y0),
      x1: Math.max(a.x1, b.x1),
      y1: Math.max(a.y1, b.y1),
      items: [...a.items, ...b.items],
    };
    merged.splice(bestIdx + 1, 1);
  }

  return merged;
}

export function segmentStrokes(strokes: number[][][], autoSegment: boolean): StrokeSegment[] {
  const strokeGroups: XGroup<number[][]>[] = [];
  let ax0 = Number.POSITIVE_INFINITY;
  let ay0 = Number.POSITIVE_INFINITY;
  let ax1 = Number.NEGATIVE_INFINITY;
  let ay1 = Number.NEGATIVE_INFINITY;

  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length === 0) continue;
    const pts: number[][] = [];
    let sx0 = Number.POSITIVE_INFINITY;
    let sy0 = Number.POSITIVE_INFINITY;
    let sx1 = Number.NEGATIVE_INFINITY;
    let sy1 = Number.NEGATIVE_INFINITY;
    for (const pt of stroke) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const px = Number(pt[0]);
        const py = Number(pt[1]);
        pts.push([px, py]);
        if (px < sx0) sx0 = px;
        if (py < sy0) sy0 = py;
        if (px > sx1) sx1 = px;
        if (py > sy1) sy1 = py;
      }
    }
    if (pts.length === 0) continue;
    if (sx0 < ax0) ax0 = sx0;
    if (sy0 < ay0) ay0 = sy0;
    if (sx1 > ax1) ax1 = sx1;
    if (sy1 > ay1) ay1 = sy1;
    strokeGroups.push({ x0: sx0, y0: sy0, x1: sx1, y1: sy1, items: [pts] });
  }

  if (strokeGroups.length === 0) return [];
  if (strokeGroups.length === 1 || !autoSegment) {
    return [
      {
        x0: ax0,
        y0: ay0,
        x1: ax1,
        y1: ay1,
        strokes: strokeGroups.flatMap((g) => g.items),
      },
    ];
  }

  const totalW = ax1 - ax0;
  const totalH = ay1 - ay0;
  if (totalH <= 0 || totalW / Math.max(totalH, 1) < 1.32) {
    return [
      {
        x0: ax0,
        y0: ay0,
        x1: ax1,
        y1: ay1,
        strokes: strokeGroups.flatMap((g) => g.items),
      },
    ];
  }

  const charSize = Math.max(totalH, 48);
  const merged = mergeXGroupsSquareAware(strokeGroups, charSize).slice(0, 8);
  return merged.map((g) => ({
    x0: g.x0,
    y0: g.y0,
    x1: g.x1,
    y1: g.y1,
    strokes: g.items,
  }));
}

function drawCapsuleAA(
  buf: Uint8Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): void {
  const minPx = Math.max(0, Math.floor(Math.min(x0, x1) - radius - 1));
  const maxPx = Math.min(width - 1, Math.ceil(Math.max(x0, x1) + radius + 1));
  const minPy = Math.max(0, Math.floor(Math.min(y0, y1) - radius - 1));
  const maxPy = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + radius + 1));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  const innerR = Math.max(0, radius - 0.5);
  const outerR = radius + 0.5;
  const outerSq = outerR * outerR;

  for (let py = minPy; py <= maxPy; py++) {
    const rowOff = py * width;
    for (let px = minPx; px <= maxPx; px++) {
      let t = 0;
      if (lenSq > 1e-6) {
        t = ((px - x0) * dx + (py - y0) * dy) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }
      const cx = x0 + t * dx;
      const cy = y0 + t * dy;
      const ddx = px - cx;
      const ddy = py - cy;
      const distSq = ddx * ddx + ddy * ddy;
      if (distSq > outerSq) continue;
      const dist = Math.sqrt(distSq);
      const val =
        dist <= innerR ? 255 : Math.max(0, Math.min(255, Math.round(255 * (outerR - dist))));
      const idx = rowOff + px;
      if (val > buf[idx]!) buf[idx] = val;
    }
  }
}

function downsampleBilinear(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8Array {
  if (srcW === dstW && srcH === dstH) return src;
  const dst = new Uint8Array(dstW * dstH);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  if (scaleX >= 1.5 && scaleY >= 1.5) {
    // Area average downsample (matches cv2.INTER_AREA cleanly)
    for (let dy = 0; dy < dstH; dy++) {
      const sy0 = dy * scaleY;
      const sy1 = (dy + 1) * scaleY;
      const iy0 = Math.floor(sy0);
      const iy1 = Math.min(srcH - 1, Math.floor(sy1));
      for (let dx = 0; dx < dstW; dx++) {
        const sx0 = dx * scaleX;
        const sx1 = (dx + 1) * scaleX;
        const ix0 = Math.floor(sx0);
        const ix1 = Math.min(srcW - 1, Math.floor(sx1));
        let sum = 0;
        let weightSum = 0;
        for (let sy = iy0; sy <= iy1; sy++) {
          const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
          if (wy <= 0) continue;
          const rowOff = sy * srcW;
          for (let sx = ix0; sx <= ix1; sx++) {
            const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
            if (wx <= 0) continue;
            const w = wx * wy;
            sum += src[rowOff + sx]! * w;
            weightSum += w;
          }
        }
        dst[dy * dstW + dx] = weightSum > 0 ? Math.round(sum / weightSum) : 0;
      }
    }
    return dst;
  }

  for (let dy = 0; dy < dstH; dy++) {
    const sy = Math.min(srcH - 1, Math.max(0, (dy + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.min(srcW - 1, Math.max(0, (dx + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const v00 = src[y0 * srcW + x0]!;
      const v10 = src[y0 * srcW + x1]!;
      const v01 = src[y1 * srcW + x0]!;
      const v11 = src[y1 * srcW + x1]!;
      const top = v00 + fx * (v10 - v00);
      const bot = v01 + fx * (v11 - v01);
      dst[dy * dstW + dx] = Math.round(top + fy * (bot - top));
    }
  }
  return dst;
}

function renderStrokeSegmentToGray64(segStrokes: number[][][]): PreparedGraySegment | null {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let hasPt = false;

  for (const stroke of segStrokes) {
    for (const pt of stroke) {
      if (pt.length < 2) continue;
      hasPt = true;
      const px = pt[0]!;
      const py = pt[1]!;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (!hasPt) return null;

  const segW = Math.max(1, maxX - minX);
  const segH = Math.max(1, maxY - minY);
  const maxDim = Math.max(segW, segH, 16);
  const pad = Math.max(8, Math.round(maxDim * 0.15));
  const side = Math.round(maxDim) + pad * 2;
  const xOff = (side - segW) / 2 - minX;
  const yOff = (side - segH) / 2 - minY;
  const radius = Math.max(2.2, (maxDim * 0.052) / 2);

  const canvas = new Uint8Array(side * side);
  for (const stroke of segStrokes) {
    if (stroke.length === 0) continue;
    if (stroke.length === 1) {
      const pt = stroke[0]!;
      drawCapsuleAA(bufOr(canvas), side, side, pt[0]! + xOff, pt[1]! + yOff, pt[0]! + xOff, pt[1]! + yOff, Math.max(2.5, radius));
      continue;
    }
    for (let i = 0; i < stroke.length - 1; i++) {
      const p0 = stroke[i]!;
      const p1 = stroke[i + 1]!;
      drawCapsuleAA(
        canvas,
        side,
        side,
        p0[0]! + xOff,
        p0[1]! + yOff,
        p1[0]! + xOff,
        p1[1]! + yOff,
        radius,
      );
    }
  }

  return {
    gray: downsampleBilinear(canvas, side, side, 64, 64),
    width: 64,
    height: 64,
    box: { x: 0, y: 0, width: 1, height: 1 },
  };
}

function bufOr(buf: Uint8Array): Uint8Array {
  return buf;
}

function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]!]!++;
  }
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t]!;

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return threshold;
}

function dilate5x5(src: Uint8Array, w: number, h: number): Uint8Array {
  const dst = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 2);
    const y1 = Math.min(h - 1, y + 2);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 2);
      const x1 = Math.min(w - 1, x + 2);
      let active = 0;
      outer: for (let ny = y0; ny <= y1; ny++) {
        const off = ny * w;
        for (let nx = x0; nx <= x1; nx++) {
          if (src[off + nx]! > 0) {
            active = 255;
            break outer;
          }
        }
      }
      dst[y * w + x] = active;
    }
  }
  return dst;
}

function padCropToSquare(
  thresh: Uint8Array,
  srcW: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  labelMap?: Int32Array,
  allowedLabels?: Set<number>,
): { gray: Uint8Array; side: number } {
  const maxDim = Math.max(w, h);
  const pad = Math.max(8, Math.round(maxDim * 0.15));
  const side = maxDim + pad * 2;
  const square = new Uint8Array(side * side);
  const xOff = Math.floor((side - w) / 2);
  const yOff = Math.floor((side - h) / 2);

  for (let dy = 0; dy < h; dy++) {
    const srcRow = (y0 + dy) * srcW;
    const dstRow = (yOff + dy) * side + xOff;
    for (let dx = 0; dx < w; dx++) {
      const srcIdx = srcRow + x0 + dx;
      if (labelMap && allowedLabels && !allowedLabels.has(labelMap[srcIdx]!)) {
        continue;
      }
      square[dstRow + dx] = thresh[srcIdx]!;
    }
  }
  return { gray: square, side };
}

async function imageBase64ToSegments(
  b64: string,
  isUpload: boolean,
  autoSegment: boolean,
): Promise<PreparedGraySegment[]> {
  const rawB64 = b64.includes(',') ? b64.split(',', 2)[1]! : b64;
  const imgBuf = Buffer.from(rawB64, 'base64');
  const { data, info } = await sharp(imgBuf)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const iw = info.width;
  const ih = info.height;
  const rawGray = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

  let thresh: Uint8Array = new Uint8Array(iw * ih);
  const cutoff = isUpload ? computeOtsuThreshold(rawGray) : 150;
  for (let i = 0; i < rawGray.length; i++) {
    thresh[i] = rawGray[i]! <= cutoff ? 255 : 0;
  }
  if (!isUpload) {
    thresh = dilate5x5(thresh, iw, ih);
  }

  let ax0 = iw;
  let ay0 = ih;
  let ax1 = -1;
  let ay1 = -1;
  for (let y = 0; y < ih; y++) {
    const row = y * iw;
    for (let x = 0; x < iw; x++) {
      if (thresh[row + x]! > 0) {
        if (x < ax0) ax0 = x;
        if (x > ax1) ax1 = x;
        if (y < ay0) ay0 = y;
        if (y > ay1) ay1 = y;
      }
    }
  }

  if (ax1 < ax0 || ay1 < ay0) {
    return [
      {
        gray: downsampleBilinear(thresh, iw, ih, 64, 64),
        width: 64,
        height: 64,
        box: { x: 0, y: 0, width: 1, height: 1 },
      },
    ];
  }

  const aw = ax1 - ax0 + 1;
  const ah = ay1 - ay0 + 1;
  const finishSegment = (sq: Uint8Array, side: number, box: KanjiSegmentBox): PreparedGraySegment => {
    if (isUpload) {
      return { gray: sq, width: side, height: side, box };
    }
    return {
      gray: downsampleBilinear(sq, side, side, 64, 64),
      width: 64,
      height: 64,
      box,
    };
  };

  if (!autoSegment || ah <= 0 || aw / Math.max(ah, 1) < 1.32) {
    const { gray: sq, side } = padCropToSquare(thresh, iw, ax0, ay0, aw, ah);
    return [finishSegment(sq, side, normalizeBox(ax0, ay0, ax1 + 1, ay1 + 1, iw, ih))];
  }

  // 8-neighbor connected components BFS
  const labels = new Int32Array(iw * ih);
  const groups: XGroup<number>[] = [];
  const queue = new Int32Array(iw * ih);
  let currentLabel = 0;

  for (let y = ay0; y <= ay1; y++) {
    for (let x = ax0; x <= ax1; x++) {
      const start = y * iw + x;
      if (thresh[start]! === 0 || labels[start]! !== 0) continue;
      currentLabel += 1;
      labels[start] = currentLabel;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      let gx0 = x;
      let gx1 = x + 1;
      let gy0 = y;
      let gy1 = y + 1;
      let area = 0;

      while (head < tail) {
        const idx = queue[head++]!;
        area += 1;
        const cx = idx % iw;
        const cy = (idx - cx) / iw;
        if (cx < gx0) gx0 = cx;
        if (cx + 1 > gx1) gx1 = cx + 1;
        if (cy < gy0) gy0 = cy;
        if (cy + 1 > gy1) gy1 = cy + 1;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= ih) continue;
          const nRow = ny * iw;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= iw) continue;
            const nIdx = nRow + nx;
            if (thresh[nIdx]! > 0 && labels[nIdx]! === 0) {
              labels[nIdx] = currentLabel;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      if (area >= 12) {
        groups.push({ x0: gx0, y0: gy0, x1: gx1, y1: gy1, items: [currentLabel] });
      }
    }
  }

  if (groups.length <= 1) {
    const { gray: sq, side } = padCropToSquare(thresh, iw, ax0, ay0, aw, ah);
    return [finishSegment(sq, side, normalizeBox(ax0, ay0, ax1 + 1, ay1 + 1, iw, ih))];
  }

  const merged = mergeXGroupsSquareAware(groups, Math.max(ah, 48)).slice(0, 8);
  return merged.map((g) => {
    const gx0 = Math.max(0, Math.floor(g.x0));
    const gy0 = Math.max(0, Math.floor(g.y0));
    const gx1 = Math.min(iw, Math.ceil(g.x1));
    const gy1 = Math.min(ih, Math.ceil(g.y1));
    const { gray: sq, side } = padCropToSquare(
      thresh,
      iw,
      gx0,
      gy0,
      Math.max(1, gx1 - gx0),
      Math.max(1, gy1 - gy0),
      labels,
      new Set(g.items),
    );
    return finishSegment(sq, side, normalizeBox(g.x0, g.y0, g.x1, g.y1, iw, ih));
  });
}

function buildOnnxBatchTensor(segments: PreparedGraySegment[], imageSize: number): ort.Tensor {
  const batchSize = segments.length;
  const planeSize = imageSize * imageSize;
  const out = new Float32Array(batchSize * 3 * planeSize);

  for (let b = 0; b < batchSize; b++) {
    const seg = segments[b]!;
    const resized = downsampleBilinear(seg.gray, seg.width, seg.height, imageSize, imageSize);
    const batchOff = b * 3 * planeSize;
    for (let c = 0; c < 3; c++) {
      const mean = IMAGENET_MEAN[c]!;
      const std = IMAGENET_STD[c]!;
      const chOff = batchOff + c * planeSize;
      for (let i = 0; i < planeSize; i++) {
        out[chOff + i] = (resized[i]! / 255 - mean) / std;
      }
    }
  }

  return new ort.Tensor('float32', out, [batchSize, 3, imageSize, imageSize]);
}

function softmaxTopK(logits: Float32Array, offset: number, numClasses: number, k: number) {
  let maxLogit = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < numClasses; i++) {
    const val = logits[offset + i]!;
    if (val > maxLogit) maxLogit = val;
  }

  const probs = new Float32Array(numClasses);
  let sumExp = 0;
  for (let i = 0; i < numClasses; i++) {
    const e = Math.exp(logits[offset + i]! - maxLogit);
    probs[i] = e;
    sumExp += e;
  }
  const invSum = sumExp > 0 ? 1 / sumExp : 1;

  const top: Array<{ index: number; confidence: number }> = [];
  for (let i = 0; i < numClasses; i++) {
    const conf = probs[i]! * invSum;
    if (top.length < k || conf > top[top.length - 1]!.confidence) {
      top.push({ index: i, confidence: conf });
      top.sort((a, b) => b.confidence - a.confidence);
      if (top.length > k) top.pop();
    }
  }
  return top;
}

export async function predictKanjiWithOnnx(
  input: KanjiCnnInferInput,
): Promise<KanjiCnnInferResult> {
  const status = await ensureOnnxReady();
  if (!status.available || !session) {
    throw new Error(status.reason || 'ONNX model is unavailable');
  }

  const t0 = performance.now();
  const canvasWidth = Number(input.canvasWidth || input.canvasSize || 280);
  const canvasHeight = Number(input.canvasHeight || input.canvasSize || 280);
  const isUpload = Boolean(input.isUpload);
  const autoSegment = input.autoSegment !== false;
  const hasImage = typeof input.imageBase64 === 'string' && input.imageBase64.trim().length > 0;
  const hasStrokes = Array.isArray(input.strokes) && input.strokes.length > 0;

  let preparedSegments: PreparedGraySegment[] = [];

  if (hasStrokes) {
    const strokeSegs = segmentStrokes(input.strokes!, autoSegment);
    if (strokeSegs.length > 1) {
      for (const seg of strokeSegs) {
        const rendered = renderStrokeSegmentToGray64(seg.strokes);
        if (rendered) {
          rendered.box = normalizeBox(seg.x0, seg.y0, seg.x1, seg.y1, canvasWidth, canvasHeight);
          preparedSegments.push(rendered);
        }
      }
    } else if (strokeSegs.length === 1) {
      const seg = strokeSegs[0]!;
      const box = normalizeBox(seg.x0, seg.y0, seg.x1, seg.y1, canvasWidth, canvasHeight);
      if (hasImage) {
        const imgSegs = await imageBase64ToSegments(input.imageBase64!.trim(), isUpload, false);
        if (imgSegs[0]) {
          imgSegs[0].box = box;
          preparedSegments = [imgSegs[0]];
        }
      } else {
        const rendered = renderStrokeSegmentToGray64(seg.strokes);
        if (rendered) {
          rendered.box = box;
          preparedSegments = [rendered];
        }
      }
    }
  }

  if (preparedSegments.length === 0 && hasImage) {
    preparedSegments = await imageBase64ToSegments(
      input.imageBase64!.trim(),
      isUpload,
      autoSegment,
    );
  }

  if (preparedSegments.length === 0) {
    return { predictions: [], segments: [], isCompound: false, compoundText: '', latencyMs: 0, device: 'onnx-cpu' };
  }

  const inputName = session.inputNames[0] || 'input';
  const outputName = session.outputNames[0] || 'logits';
  const inputTensor = buildOnnxBatchTensor(preparedSegments, loadedImageSize);
  const outputs = await runSerializedInference(() => session!.run({ [inputName]: inputTensor }));
  const logitsTensor = outputs[outputName];
  if (!logitsTensor) {
    throw new Error('ONNX runtime không trả về logits.');
  }

  const logits = logitsTensor.data as Float32Array;
  const numClasses = loadedLabels.length;
  const metaMap = getKanjiMetaMap();
  const topCount = Math.min(10, numClasses);

  const segmentsOut: KanjiCnnSegment[] = preparedSegments.map((seg, segIdx) => {
    const top = softmaxTopK(logits, segIdx * numClasses, numClasses, topCount);
    const preds: KanjiCnnPrediction[] = [];
    for (const item of top) {
      const ch = loadedLabels[item.index];
      if (!ch) continue;
      const meta = metaMap.get(ch);
      preds.push({
        kanji: ch,
        confidence: Math.round(item.confidence * 10_000) / 10_000,
        source: 'efficientnet-b3',
        jlpt: meta?.jlpt || '',
        meaningHv: meta?.meaningHv || '',
        meaningVi: meta?.meaningVi || '',
        readingOn: meta?.readingOn || '',
        readingKun: meta?.readingKun || '',
        strokes: meta?.strokes || 0,
      });
    }
    return {
      index: segIdx,
      box: seg.box,
      predictions: preds,
    };
  });

  const isCompound = segmentsOut.length > 1;
  const compoundText = segmentsOut
    .map((s) => s.predictions[0]?.kanji || '')
    .join('');

  return {
    predictions: segmentsOut[0]?.predictions ?? [],
    segments: segmentsOut,
    isCompound,
    compoundText,
    latencyMs: Math.round(performance.now() - t0),
    device: 'onnx-cpu',
  };
}
