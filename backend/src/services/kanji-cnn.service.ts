import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {
  getKanjiOnnxStatus,
  hasOnnxConfigOrFile,
  predictKanjiWithOnnx,
  resetKanjiOnnxSession,
} from './kanji-onnx.service.js';

export interface KanjiCnnPrediction {
  kanji: string;
  confidence: number;
  source: 'efficientnet-b3';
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

export interface KanjiCnnSegment {
  index: number;
  box: KanjiSegmentBox;
  predictions: KanjiCnnPrediction[];
}

export interface KanjiCnnStatus {
  available: boolean;
  modelName: string;
  modelPath: string;
  numClasses?: number;
  imageSize?: number;
  device?: string;
  reason?: string;
}

export interface KanjiCnnInferInput {
  imageBase64?: string | undefined;
  strokes?: number[][][] | undefined;
  canvasSize?: number | undefined;
  canvasWidth?: number | undefined;
  canvasHeight?: number | undefined;
  isUpload?: boolean | undefined;
  autoSegment?: boolean | undefined;
}

export interface KanjiCnnInferResult {
  predictions: KanjiCnnPrediction[];
  segments?: KanjiCnnSegment[] | undefined;
  isCompound?: boolean | undefined;
  compoundText?: string | undefined;
  latencyMs?: number;
  device?: string;
}

interface PendingJob {
  resolve: (result: KanjiCnnInferResult) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_MODEL_NAME = 'EfficientNet-B3 (N4-N5)';
const STARTUP_FAILURE_COOLDOWN_MS = 60_000;

let workerProc: ChildProcessWithoutNullStreams | null = null;
let workerReadyPromise: Promise<KanjiCnnStatus> | null = null;
let cachedStatus: KanjiCnnStatus | null = null;
let lastFailureAt = 0;
let lastFailureModelPath = '';
const pendingJobs = new Map<string, PendingJob>();

function resolveBackendRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'scripts', 'kanji_cnn_worker.py'))) {
    return cwd;
  }
  const nested = path.join(cwd, 'backend');
  if (fs.existsSync(path.join(nested, 'scripts', 'kanji_cnn_worker.py'))) {
    return nested;
  }
  return cwd;
}

export function resolveKanjiModelPath(): string {
  const envPath = process.env.KANJI_CNN_MODEL_PATH?.trim();
  if (envPath) {
    return path.resolve(envPath);
  }
  return path.join(
    resolveBackendRoot(),
    'models',
    'kanji',
    'efficientnet_b3_kanji_n4_n5.pt',
  );
}

function resolveWorkerScriptPath(): string {
  return path.join(resolveBackendRoot(), 'scripts', 'kanji_cnn_worker.py');
}

function resolveDataJsonPath(): string {
  return path.join(resolveBackendRoot(), 'data', 'jlpt-kanji.json');
}

export function resetKanjiCnnWorker(reason = 'Worker reset'): void {
  resetKanjiOnnxSession();
  if (workerProc) {
    try {
      workerProc.kill();
    } catch {
      // ignore kill error
    }
  }
  workerProc = null;
  workerReadyPromise = null;
  cachedStatus = null;
  for (const [id, job] of pendingJobs.entries()) {
    clearTimeout(job.timer);
    job.reject(new Error(reason));
    pendingJobs.delete(id);
  }
}

async function ensureWorkerReady(): Promise<KanjiCnnStatus> {
  const modelPath = resolveKanjiModelPath();

  if (!fs.existsSync(modelPath)) {
    const missingStatus: KanjiCnnStatus = {
      available: false,
      modelName: DEFAULT_MODEL_NAME,
      modelPath,
      reason: 'Chưa có tệp trọng số efficientnet_b3_kanji_n4_n5.pt — đang dùng nhận diện nét vẽ.',
    };
    cachedStatus = missingStatus;
    return missingStatus;
  }

  if (workerProc && workerReadyPromise) {
    return workerReadyPromise;
  }

  if (
    cachedStatus &&
    !cachedStatus.available &&
    lastFailureModelPath === modelPath &&
    Date.now() - lastFailureAt < STARTUP_FAILURE_COOLDOWN_MS
  ) {
    return cachedStatus;
  }

  const scriptPath = resolveWorkerScriptPath();
  if (!fs.existsSync(scriptPath)) {
    const missingScriptStatus: KanjiCnnStatus = {
      available: false,
      modelName: DEFAULT_MODEL_NAME,
      modelPath,
      reason: `Thiếu script worker: ${scriptPath}`,
    };
    cachedStatus = missingScriptStatus;
    return missingScriptStatus;
  }

  const pythonCmd = process.env.PYTHON_BIN?.trim() || 'python';
  const dataJsonPath = resolveDataJsonPath();

  const proc = spawn(pythonCmd, [scriptPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      KANJI_CNN_MODEL_PATH: modelPath,
      KANJI_DATA_JSON_PATH: dataJsonPath,
    },
  });
  workerProc = proc;

  const rl = readline.createInterface({ input: proc.stdout });
  let stderrTail = '';
  proc.stderr.on('data', (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString('utf-8')).slice(-500);
  });

  workerReadyPromise = new Promise<KanjiCnnStatus>((resolveReady) => {
    let settled = false;
    const readyTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      lastFailureAt = Date.now();
      lastFailureModelPath = modelPath;
      const failStatus: KanjiCnnStatus = {
        available: false,
        modelName: DEFAULT_MODEL_NAME,
        modelPath,
        reason: 'Quá thời gian khởi động Python CNN worker.',
      };
      resetKanjiCnnWorker('Kanji CNN worker startup timeout');
      cachedStatus = failStatus;
      resolveReady(failStatus);
    }, 30_000);

    rl.on('line', (line) => {
      try {
        const msg = JSON.parse(line) as {
          ready?: boolean;
          reason?: string;
          device?: string;
          numClasses?: number;
          imageSize?: number;
          modelName?: string;
          id?: string;
          predictions?: KanjiCnnPrediction[];
          segments?: KanjiCnnSegment[];
          isCompound?: boolean;
          compoundText?: string;
          latencyMs?: number;
          error?: string;
        };

        if (typeof msg.ready === 'boolean' && !settled) {
          settled = true;
          clearTimeout(readyTimeout);
          if (msg.ready) {
            const okStatus: KanjiCnnStatus = {
              available: true,
              modelName: msg.modelName || DEFAULT_MODEL_NAME,
              modelPath,
              ...(typeof msg.numClasses === 'number' ? { numClasses: msg.numClasses } : {}),
              ...(typeof msg.imageSize === 'number' ? { imageSize: msg.imageSize } : {}),
              ...(msg.device ? { device: msg.device } : {}),
            };
            cachedStatus = okStatus;
            resolveReady(okStatus);
          } else {
            lastFailureAt = Date.now();
            lastFailureModelPath = modelPath;
            const failStatus: KanjiCnnStatus = {
              available: false,
              modelName: DEFAULT_MODEL_NAME,
              modelPath,
              reason: msg.reason || 'Model CNN chưa sẵn sàng.',
            };
            resetKanjiCnnWorker(failStatus.reason);
            cachedStatus = failStatus;
            resolveReady(failStatus);
          }
          return;
        }

        if (msg.id) {
          const job = pendingJobs.get(msg.id);
          if (!job) return;
          pendingJobs.delete(msg.id);
          clearTimeout(job.timer);
          if (msg.error) {
            job.reject(new Error(msg.error));
          } else {
            job.resolve({
              predictions: Array.isArray(msg.predictions) ? msg.predictions : [],
              ...(Array.isArray(msg.segments) ? { segments: msg.segments } : {}),
              ...(typeof msg.isCompound === 'boolean' ? { isCompound: msg.isCompound } : {}),
              ...(typeof msg.compoundText === 'string' ? { compoundText: msg.compoundText } : {}),
              ...(typeof msg.latencyMs === 'number' ? { latencyMs: msg.latencyMs } : {}),
              ...(cachedStatus?.device ? { device: cachedStatus.device } : {}),
            });
          }
        }
      } catch {
        // ignore non-JSON lines
      }
    });

    proc.on('exit', (code) => {
      clearTimeout(readyTimeout);
      if (!settled) {
        settled = true;
        lastFailureAt = Date.now();
        lastFailureModelPath = modelPath;
        const failStatus: KanjiCnnStatus = {
          available: false,
          modelName: DEFAULT_MODEL_NAME,
          modelPath,
          reason: stderrTail.trim() || `Python CNN worker thoát sớm (code ${code ?? 'unknown'}).`,
        };
        resetKanjiCnnWorker(failStatus.reason);
        cachedStatus = failStatus;
        resolveReady(failStatus);
      } else {
        resetKanjiCnnWorker(`Kanji CNN worker exited (${code ?? 'unknown'})`);
      }
    });

    proc.on('error', (err) => {
      clearTimeout(readyTimeout);
      if (!settled) {
        settled = true;
        lastFailureAt = Date.now();
        lastFailureModelPath = modelPath;
        const failStatus: KanjiCnnStatus = {
          available: false,
          modelName: DEFAULT_MODEL_NAME,
          modelPath,
          reason: `Không gọi được Python (${err.message}).`,
        };
        resetKanjiCnnWorker(failStatus.reason);
        cachedStatus = failStatus;
        resolveReady(failStatus);
      } else {
        resetKanjiCnnWorker(`Kanji CNN worker error: ${err.message}`);
      }
    });
  });

  return workerReadyPromise;
}

function hasCustomMissingPtPath(): boolean {
  return Boolean(process.env.KANJI_CNN_MODEL_PATH?.trim()) && !fs.existsSync(resolveKanjiModelPath());
}

export async function getKanjiCnnStatus(): Promise<KanjiCnnStatus> {
  if (!hasCustomMissingPtPath() && hasOnnxConfigOrFile()) {
    const onnxStatus = await getKanjiOnnxStatus();
    if (onnxStatus.available) return onnxStatus;
    if (!fs.existsSync(resolveKanjiModelPath())) {
      return onnxStatus;
    }
  }
  return ensureWorkerReady();
}

export async function predictKanjiWithCnn(
  input: KanjiCnnInferInput,
): Promise<KanjiCnnInferResult> {
  if (!hasCustomMissingPtPath() && hasOnnxConfigOrFile()) {
    try {
      return await predictKanjiWithOnnx(input);
    } catch (err) {
      if (!fs.existsSync(resolveKanjiModelPath())) {
        throw err;
      }
    }
  }

  const status = await ensureWorkerReady();
  if (!status.available || !workerProc) {
    throw new Error(status.reason || 'EfficientNet-B3 model is unavailable');
  }

  const id = crypto.randomUUID();
  const result = await new Promise<KanjiCnnInferResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingJobs.delete(id);
      reject(new Error('Quá thời gian suy luận EfficientNet-B3 (15s).'));
    }, 15_000);

    pendingJobs.set(id, { resolve, reject, timer });
    workerProc!.stdin.write(
      `${JSON.stringify({
        id,
        ...(input.imageBase64 ? { imageBase64: input.imageBase64 } : {}),
        ...(input.strokes ? { strokes: input.strokes } : {}),
        ...(input.canvasSize ? { canvasSize: input.canvasSize } : {}),
        ...(input.canvasWidth ? { canvasWidth: input.canvasWidth } : {}),
        ...(input.canvasHeight ? { canvasHeight: input.canvasHeight } : {}),
        ...(typeof input.isUpload === 'boolean' ? { isUpload: input.isUpload } : {}),
        ...(typeof input.autoSegment === 'boolean' ? { autoSegment: input.autoSegment } : {}),
      })}\n`,
    );
  });

  return {
    ...result,
    ...(status.device ? { device: status.device } : {}),
  };
}
