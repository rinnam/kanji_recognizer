import { recognizeKanjiStrokes as recognizeLocalKanjiStrokes } from './kanji-recognizer.service.js';
import {
  getKanjiCnnStatus,
  predictKanjiWithCnn,
  type KanjiCnnPrediction,
  type KanjiCnnStatus,
  type KanjiSegmentBox,
} from './kanji-cnn.service.js';
import { segmentStrokes } from './kanji-onnx.service.js';

export type { KanjiSegmentBox };

export interface KanjiSegmentResult {
  index: number;
  box: KanjiSegmentBox;
  predictions: KanjiPredictionItem[];
}

const GOOGLE_HANDWRITING_URL =
  'https://inputtools.google.com/request?itc=ja-t-i0-handwrit&app=translate';

export type KanjiRecognitionMode = 'hybrid' | 'cnn' | 'strokes';

export interface KanjiPredictionItem {
  kanji: string;
  confidence: number | null;
  source: 'efficientnet-b3' | 'strokes';
  jlpt?: string;
  meaningHv?: string;
  meaningVi?: string;
  readingOn?: string;
  readingKun?: string;
  strokes?: number;
}

export interface KanjiRecognizeInput {
  strokes?: number[][][] | undefined;
  imageBase64?: string | undefined;
  mode?: KanjiRecognitionMode | undefined;
  canvasSize?: number | undefined;
  canvasWidth?: number | undefined;
  canvasHeight?: number | undefined;
  isUpload?: boolean | undefined;
  autoSegment?: boolean | undefined;
}

export interface KanjiRecognizeResult {
  candidates: string[];
  predictions: KanjiPredictionItem[];
  isCompound?: boolean | undefined;
  compoundText?: string | undefined;
  segments?: KanjiSegmentResult[] | undefined;
  engineUsed: 'efficientnet-b3' | 'hybrid' | 'strokes';
  cnnAvailable: boolean;
  cnnDevice?: string;
  latencyMs?: number;
  fallbackReason?: string;
}

async function recognizeGoogleKanjiStrokes(strokes: number[][][]): Promise<string[]> {
  if (!Array.isArray(strokes) || strokes.length === 0) return [];

  const ink: [number[], number[]][] = [];
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length === 0) continue;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const pt of stroke) {
      if (Array.isArray(pt) && pt.length >= 2) {
        xs.push(Math.round(Number(pt[0]) || 0));
        ys.push(Math.round(Number(pt[1]) || 0));
      }
    }
    if (xs.length > 0) {
      ink.push([xs, ys]);
    }
  }

  if (ink.length === 0) return [];

  const body = {
    options: 'enable_pre_space',
    requests: [
      {
        writing_guide: {
          writing_area_width: 300,
          writing_area_height: 300,
        },
        ink,
        language: 'ja',
      },
    ],
  };

  const response = await fetch(GOOGLE_HANDWRITING_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  });

  if (!response.ok) {
    return [];
  }

  const data = (await response.json()) as unknown;
  if (
    Array.isArray(data) &&
    data[0] === 'SUCCESS' &&
    Array.isArray(data[1]) &&
    Array.isArray(data[1][0]) &&
    Array.isArray(data[1][0][1])
  ) {
    return (data[1][0][1] as unknown[])
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 12);
  }

  return [];
}

/**
 * Backward-compatible stroke-only recognizer: tries local offline KanjiCanvas
 * first, then falls back to Google Handwriting Input Tools if needed.
 */
export async function recognizeKanjiStrokes(strokes: number[][][]): Promise<string[]> {
  if (!Array.isArray(strokes) || strokes.length === 0) return [];

  const localCandidates = recognizeLocalKanjiStrokes(strokes);
  if (localCandidates.length > 0) {
    return localCandidates.slice(0, 12);
  }

  try {
    return await recognizeGoogleKanjiStrokes(strokes);
  } catch {
    return [];
  }
}

function dedupeCnnItems(items: KanjiCnnPrediction[]): KanjiPredictionItem[] {
  const seen = new Set<string>();
  const out: KanjiPredictionItem[] = [];
  for (const item of items) {
    const ch = item.kanji?.trim();
    if (!ch || seen.has(ch)) continue;
    seen.add(ch);
    out.push({
      ...item,
      kanji: ch,
      source: 'efficientnet-b3',
    });
  }
  return out;
}

function toStrokeItems(candidates: string[]): KanjiPredictionItem[] {
  const seen = new Set<string>();
  const out: KanjiPredictionItem[] = [];
  for (const raw of candidates) {
    const ch = raw.trim();
    if (!ch || seen.has(ch)) continue;
    seen.add(ch);
    out.push({
      kanji: ch,
      confidence: null,
      source: 'strokes',
    });
  }
  return out;
}

function normalizeSegmentStrokes(segStrokes: number[][][]): number[][][] {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const stroke of segStrokes) {
    for (const pt of stroke) {
      if (pt.length < 2) continue;
      if (pt[0]! < minX) minX = pt[0]!;
      if (pt[0]! > maxX) maxX = pt[0]!;
      if (pt[1]! < minY) minY = pt[1]!;
      if (pt[1]! > maxY) maxY = pt[1]!;
    }
  }
  if (!Number.isFinite(minX)) return segStrokes;
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const targetBox = 280 - 24 * 2;
  const scale = targetBox / Math.max(w, h);
  const xOff = (280 - w * scale) / 2;
  const yOff = (280 - h * scale) / 2;
  return segStrokes.map((stroke) =>
    stroke.map((pt) => [
      Math.round((pt[0]! - minX) * scale + xOff),
      Math.round((pt[1]! - minY) * scale + yOff),
    ]),
  );
}

/**
 * Pure merger combining EfficientNet-B3 Top-10 predictions with stroke-engine candidates.
 * - 'cnn': only CNN predictions (up to 10)
 * - 'strokes': only stroke predictions (up to 10)
 * - 'hybrid' (Top-10 Consensus + Related):
 *   1. Promote Kanji agreed on by BOTH CNN (>= 0.01) and Top-10 stroke candidates first.
 *   2. With consensus, include up to 5 CNN candidates if top-1 >= 0.40; without consensus,
 *      require >= 0.78 so uncertain N2-N1 misses yield Top-1 to the 2,135-Kanji stroke matcher.
 *   3. Fill remaining slots up to 10 with non-duplicate stroke candidates.
 *   4. If still under 10, fill from remaining CNN Top-10.
 */
export function mergeKanjiPredictions(
  cnnItems: KanjiCnnPrediction[],
  strokeCandidates: string[],
  mode: KanjiRecognitionMode = 'hybrid',
): KanjiPredictionItem[] {
  const cleanCnn = dedupeCnnItems(cnnItems);
  const cleanStrokes = toStrokeItems(strokeCandidates);

  if (mode === 'cnn') {
    return cleanCnn.slice(0, 10);
  }
  if (mode === 'strokes') {
    return cleanStrokes.slice(0, 10);
  }

  if (cleanCnn.length === 0) {
    return cleanStrokes.slice(0, 10);
  }
  if (cleanStrokes.length === 0) {
    return cleanCnn.slice(0, 10);
  }

  const merged: KanjiPredictionItem[] = [];
  const seen = new Set<string>();
  const pushUnique = (item: KanjiPredictionItem) => {
    if (seen.has(item.kanji) || merged.length >= 10) return;
    seen.add(item.kanji);
    merged.push(item);
  };

  const top10StrokeSet = new Set(cleanStrokes.slice(0, 10).map((s) => s.kanji));
  const consensusItems = cleanCnn
    .filter((item) => (item.confidence ?? 0) >= 0.01 && top10StrokeSet.has(item.kanji))
    .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));

  for (const item of consensusItems) {
    pushUnique(item);
  }

  const topConfidence = cleanCnn[0]?.confidence ?? 0;
  const allowUnconfirmedCnnLead =
    consensusItems.length > 0 ? topConfidence >= 0.4 : topConfidence >= 0.78;
  if (allowUnconfirmedCnnLead) {
    for (const item of cleanCnn.slice(0, 5)) {
      pushUnique(item);
    }
  }

  for (const item of cleanStrokes) {
    pushUnique(item);
  }

  for (const item of cleanCnn) {
    pushUnique(item);
  }

  return merged;
}

export async function recognizeKanji(input: KanjiRecognizeInput): Promise<KanjiRecognizeResult> {
  const mode: KanjiRecognitionMode = input.mode ?? 'hybrid';
  const hasStrokes = Array.isArray(input.strokes) && input.strokes.length > 0;
  const hasImage = typeof input.imageBase64 === 'string' && input.imageBase64.trim().length > 0;

  if (!hasStrokes && !hasImage) {
    const status = await getKanjiCnnStatus().catch((): KanjiCnnStatus => ({
      available: false,
      modelName: 'EfficientNet-B3 (N4-N5)',
      modelPath: '',
    }));
    return {
      candidates: [],
      predictions: [],
      engineUsed: mode === 'cnn' ? 'efficientnet-b3' : mode,
      cnnAvailable: status.available,
      ...(status.device ? { cnnDevice: status.device } : {}),
    };
  }

  if (mode === 'strokes') {
    const strokeCandidates = hasStrokes ? await recognizeKanjiStrokes(input.strokes!) : [];
    const predictions = mergeKanjiPredictions([], strokeCandidates, 'strokes');
    const status = await getKanjiCnnStatus().catch((): KanjiCnnStatus => ({
      available: false,
      modelName: 'EfficientNet-B3 (N4-N5)',
      modelPath: '',
    }));
    return {
      candidates: predictions.map((p) => p.kanji),
      predictions,
      engineUsed: 'strokes',
      cnnAvailable: status.available,
      ...(status.device ? { cnnDevice: status.device } : {}),
    };
  }

  const runCnnPromise = predictKanjiWithCnn({
    imageBase64: input.imageBase64,
    strokes: input.strokes,
    canvasSize: input.canvasSize,
    canvasWidth: input.canvasWidth,
    canvasHeight: input.canvasHeight,
    isUpload: input.isUpload,
    autoSegment: input.autoSegment,
  });

  const runStrokesPromise =
    mode === 'hybrid' && hasStrokes ? recognizeKanjiStrokes(input.strokes!) : Promise.resolve([]);

  const [cnnOutcome, strokesOutcome] = await Promise.allSettled([
    runCnnPromise,
    runStrokesPromise,
  ]);

  const cnnResult = cnnOutcome.status === 'fulfilled' ? cnnOutcome.value : null;
  const cnnPredictions = cnnResult?.predictions ?? [];
  const strokeCandidates = strokesOutcome.status === 'fulfilled' ? strokesOutcome.value : [];
  const cnnAvailable = cnnOutcome.status === 'fulfilled';
  const fallbackReason =
    cnnOutcome.status === 'rejected'
      ? cnnOutcome.reason instanceof Error
        ? cnnOutcome.reason.message
        : String(cnnOutcome.reason)
      : undefined;

  if (cnnResult?.isCompound && cnnResult.segments && cnnResult.segments.length > 1) {
    const strokeSegs =
      mode === 'hybrid' && hasStrokes
        ? segmentStrokes(input.strokes!, input.autoSegment !== false)
        : [];
    const canHybridPerSegment =
      mode === 'hybrid' && hasStrokes && strokeSegs.length === cnnResult.segments.length;

    const normalizedSegments: KanjiSegmentResult[] = cnnResult.segments.map((seg, idx) => {
      if (canHybridPerSegment) {
        const segStrokes = normalizeSegmentStrokes(strokeSegs[idx]!.strokes);
        const segStrokeCandidates = recognizeLocalKanjiStrokes(segStrokes).slice(0, 10);
        return {
          index: seg.index,
          box: seg.box,
          predictions: mergeKanjiPredictions(seg.predictions, segStrokeCandidates, 'hybrid'),
        };
      }
      return {
        index: seg.index,
        box: seg.box,
        predictions: dedupeCnnItems(seg.predictions).slice(0, 10),
      };
    });

    const compoundText = normalizedSegments
      .map((seg) => seg.predictions[0]?.kanji ?? '')
      .join('');
    const firstPreds = normalizedSegments[0]?.predictions ?? [];
    return {
      candidates: [compoundText, ...firstPreds.map((p) => p.kanji)].filter(Boolean),
      predictions: firstPreds,
      isCompound: true,
      compoundText,
      segments: normalizedSegments,
      engineUsed: canHybridPerSegment ? 'hybrid' : 'efficientnet-b3',
      cnnAvailable,
      ...(cnnResult.device ? { cnnDevice: cnnResult.device } : {}),
      ...(typeof cnnResult.latencyMs === 'number' ? { latencyMs: cnnResult.latencyMs } : {}),
    };
  }

  const effectiveMode: KanjiRecognitionMode =
    mode === 'cnn' && !cnnAvailable && hasStrokes ? 'cnn' : mode;

  const predictions = mergeKanjiPredictions(cnnPredictions, strokeCandidates, effectiveMode);

  let engineUsed: KanjiRecognizeResult['engineUsed'] = 'strokes';
  if (cnnPredictions.length > 0 && strokeCandidates.length > 0 && mode === 'hybrid') {
    engineUsed = 'hybrid';
  } else if (cnnPredictions.length > 0) {
    engineUsed = 'efficientnet-b3';
  }

  const singleSegments: KanjiSegmentResult[] | undefined =
    cnnResult?.segments && cnnResult.segments.length === 1
      ? [
          {
            index: cnnResult.segments[0]!.index,
            box: cnnResult.segments[0]!.box,
            predictions,
          },
        ]
      : undefined;

  return {
    candidates: predictions.map((p) => p.kanji),
    predictions,
    ...(singleSegments ? { isCompound: false, segments: singleSegments } : {}),
    engineUsed,
    cnnAvailable,
    ...(cnnResult?.device ? { cnnDevice: cnnResult.device } : {}),
    ...(typeof cnnResult?.latencyMs === 'number' ? { latencyMs: cnnResult.latencyMs } : {}),
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}
