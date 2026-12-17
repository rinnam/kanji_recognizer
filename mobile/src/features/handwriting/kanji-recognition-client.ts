import { libraryEndpoint } from '../../library-source';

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

export interface KanjiSegmentBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KanjiSegmentResult {
  index: number;
  box: KanjiSegmentBox;
  predictions: KanjiPredictionItem[];
}

export interface KanjiModelStatus {
  available: boolean;
  modelName: string;
  modelPath: string;
  numClasses?: number;
  imageSize?: number;
  device?: string;
  reason?: string;
}

export interface KanjiRecognizePayload {
  strokes?: number[][][];
  imageBase64?: string;
  mode?: KanjiRecognitionMode;
  canvasSize?: number;
  canvasWidth?: number;
  canvasHeight?: number;
  isUpload?: boolean;
  autoSegment?: boolean;
}

export interface KanjiRecognizeResponse {
  candidates: string[];
  predictions: KanjiPredictionItem[];
  isCompound?: boolean;
  compoundText?: string;
  segments?: KanjiSegmentResult[];
  engineUsed: 'efficientnet-b3' | 'hybrid' | 'strokes';
  cnnAvailable: boolean;
  cnnDevice?: string;
  latencyMs?: number;
  fallbackReason?: string;
}

function resolveApiBase(): string {
  return (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
}

export async function fetchKanjiModelStatus(signal?: AbortSignal): Promise<KanjiModelStatus> {
  const res = await fetch(`${resolveApiBase()}/kanji/model-status`, {
    method: 'GET',
    signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as KanjiModelStatus;
}

export async function recognizeKanjiApi(
  payload: KanjiRecognizePayload,
  signal?: AbortSignal,
): Promise<KanjiRecognizeResponse> {
  const res = await fetch(`${resolveApiBase()}/kanji/recognize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(errBody.message || `HTTP ${res.status}`);
  }
  return (await res.json()) as KanjiRecognizeResponse;
}

/**
 * Mirrors backend Hybrid ranking when Web runs local KanjiCanvas strokes
 * alongside EfficientNet-B3 image inference.
 */
export function mergeWebPredictions(
  cnnItems: KanjiPredictionItem[],
  localStrokeCandidates: string[],
  mode: KanjiRecognitionMode,
): KanjiPredictionItem[] {
  const cleanCnn: KanjiPredictionItem[] = [];
  const seenCnn = new Set<string>();
  for (const item of cnnItems) {
    const ch = item.kanji?.trim();
    if (!ch || seenCnn.has(ch)) continue;
    seenCnn.add(ch);
    cleanCnn.push({ ...item, kanji: ch, source: 'efficientnet-b3' });
  }

  const cleanStrokes: KanjiPredictionItem[] = [];
  const seenStr = new Set<string>();
  for (const raw of localStrokeCandidates) {
    const ch = raw.trim();
    if (!ch || seenStr.has(ch)) continue;
    seenStr.add(ch);
    cleanStrokes.push({ kanji: ch, confidence: null, source: 'strokes' });
  }

  if (mode === 'cnn') {
    return cleanCnn.slice(0, 10);
  }
  if (mode === 'strokes') {
    return cleanStrokes.slice(0, 10);
  }
  if (cleanCnn.length === 0) return cleanStrokes.slice(0, 10);
  if (cleanStrokes.length === 0) return cleanCnn.slice(0, 10);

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
