import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { type AnalyzedToken, tokenizeText } from './tokenizer.service.js';

const execFileAsync = promisify(execFile);

export interface TranscriptLine {
  start: number;
  duration: number;
  text: string;
  tokens: AnalyzedToken[];
}

export interface VideoTranscriptResult {
  videoId: string;
  lines: TranscriptLine[];
}

const transcriptCache = new Map<string, VideoTranscriptResult>();

function findPythonExe(): string {
  const candidates = [
    path.resolve(process.cwd(), '.venv/bin/python'),
    path.resolve(process.cwd(), '../.venv/bin/python'),
    path.resolve(process.cwd(), 'test_module/ja-vi-translator/.venv/Scripts/python.exe'),
    path.resolve(process.cwd(), '../test_module/ja-vi-translator/.venv/Scripts/python.exe'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'python';
}

function findScriptPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'src/scripts/get-transcript.py'),
    path.resolve(process.cwd(), 'backend/src/scripts/get-transcript.py'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return path.resolve(process.cwd(), 'src/scripts/get-transcript.py');
}

interface RawTranscriptLine {
  start: number;
  duration: number;
  text: string;
}

function extractPythonError(err: unknown): string {
  const execErr = err as { stdout?: string; stderr?: string; message?: string };
  const stdoutText = typeof execErr.stdout === 'string' ? execErr.stdout.trim() : '';
  if (stdoutText) {
    try {
      const parsed = JSON.parse(stdoutText) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // ignore non-JSON stdout
    }
  }
  const stderrText = typeof execErr.stderr === 'string' ? execErr.stderr.trim() : '';
  return stderrText || execErr.message || String(err);
}

async function fetchRawLinesViaPython(cleanId: string): Promise<RawTranscriptLine[]> {
  const pythonExe = findPythonExe();
  const scriptPath = findScriptPath();

  try {
    const { stdout, stderr } = await execFileAsync(pythonExe, [scriptPath, cleanId], {
      timeout: 25000,
      maxBuffer: 10 * 1024 * 1024,
      encoding: 'utf-8',
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    });

    if (stderr && !stdout) {
      throw new Error(stderr.trim());
    }

    const parsed = JSON.parse(stdout) as { videoId: string; lines?: RawTranscriptLine[]; error?: string };
    if (parsed.error) {
      throw new Error(parsed.error);
    }
    if (!Array.isArray(parsed.lines)) {
      throw new Error('Định dạng phụ đề trả về không hợp lệ.');
    }
    return parsed.lines;
  } catch (err: unknown) {
    throw new Error(extractPythonError(err));
  }
}

async function fetchRawLinesViaInnerTube(cleanId: string): Promise<RawTranscriptLine[]> {
  const watchResp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}&hl=ja`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'ja,en;q=0.9',
    },
  });
  if (!watchResp.ok) {
    throw new Error(`YouTube watch HTTP ${watchResp.status}`);
  }
  const html = await watchResp.text();
  const apiKeyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  if (!apiKeyMatch?.[1]) {
    throw new Error('Không tìm thấy INNERTUBE_API_KEY (YouTube có thể đã chặn IP server).');
  }

  const playerResp = await fetch(
    `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKeyMatch[1])}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/19.29.37 (Linux; U; Android 11) gzip',
      },
      body: JSON.stringify({
        videoId: cleanId,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '19.29.37',
            androidSdkVersion: 30,
            hl: 'ja',
            gl: 'JP',
          },
        },
      }),
    },
  );
  if (!playerResp.ok) {
    throw new Error(`InnerTube player HTTP ${playerResp.status}`);
  }
  const playerData = (await playerResp.json()) as {
    captions?: {
      playerCaptionsTracklistRenderer?: {
        captionTracks?: Array<{ baseUrl?: string; languageCode?: string }>;
      };
    };
  };
  const tracks = playerData.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const chosen =
    tracks.find((t) => t.languageCode === 'ja') ||
    tracks.find((t) => t.languageCode?.startsWith('ja')) ||
    tracks.find((t) => t.languageCode === 'en') ||
    tracks.find((t) => t.languageCode?.startsWith('en'));

  if (!chosen?.baseUrl) {
    throw new Error('Không tìm thấy track phụ đề tiếng Nhật/Anh từ InnerTube.');
  }

  const subResp = await fetch(`${chosen.baseUrl}&fmt=json3`);
  if (!subResp.ok) {
    throw new Error(`Tải phụ đề HTTP ${subResp.status}`);
  }
  const subJson = (await subResp.json()) as {
    events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }>;
  };
  const lines: RawTranscriptLine[] = [];
  for (const ev of subJson.events ?? []) {
    if (!Array.isArray(ev.segs)) continue;
    const text = ev.segs.map((s) => s.utf8 ?? '').join('').trim();
    if (!text) continue;
    lines.push({
      start: Math.round(((ev.tStartMs ?? 0) / 1000) * 100) / 100,
      duration: Math.round(((ev.dDurationMs ?? 0) / 1000) * 100) / 100,
      text,
    });
  }
  if (lines.length === 0) {
    throw new Error('Phụ đề trả về rỗng.');
  }
  return lines;
}

export async function fetchVideoTranscript(videoId: string): Promise<VideoTranscriptResult> {
  const cleanId = videoId.trim();
  if (!cleanId) {
    throw new Error('Video ID không được để trống.');
  }

  const cached = transcriptCache.get(cleanId);
  if (cached) return cached;

  let rawLines: RawTranscriptLine[];
  try {
    rawLines = await fetchRawLinesViaPython(cleanId);
  } catch (pyErr: unknown) {
    const pyMsg = pyErr instanceof Error ? pyErr.message : String(pyErr);
    try {
      rawLines = await fetchRawLinesViaInnerTube(cleanId);
    } catch (itErr: unknown) {
      const itMsg = itErr instanceof Error ? itErr.message : String(itErr);
      throw new Error(`Python: ${pyMsg} | Fallback: ${itMsg}`);
    }
  }

  // Tokenize each line
  const linesWithTokens: TranscriptLine[] = [];
  for (const rawLine of rawLines) {
    const tokens = await tokenizeText(rawLine.text);
    linesWithTokens.push({
      start: rawLine.start,
      duration: rawLine.duration,
      text: rawLine.text,
      tokens,
    });
  }

  const result: VideoTranscriptResult = {
    videoId: cleanId,
    lines: linesWithTokens,
  };

  transcriptCache.set(cleanId, result);
  return result;
}
