import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { pool } from '../config/database.js';
import { callGeminiJson } from './gemini-client.js';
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

let cacheTableReadyPromise: Promise<void> | null = null;

async function ensureTranscriptCacheTable(): Promise<void> {
  if (!cacheTableReadyPromise) {
    cacheTableReadyPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS youtube_transcript_cache (
          video_id   text PRIMARY KEY,
          lines_json jsonb NOT NULL,
          source     text NOT NULL DEFAULT 'supadata',
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `)
      .then(() => undefined)
      .catch((err) => {
        cacheTableReadyPromise = null;
        throw err;
      });
  }
  await cacheTableReadyPromise;
}

const MERGE_CACHE_VERSION = ':v2';
const MERGE_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
] as const;
const MERGE_CHUNK_SIZE = 80;

function joinTranscriptSegments(parts: string[]): string {
  let out = '';
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (!out) {
      out = part;
      continue;
    }
    const lastChar = out[out.length - 1] ?? '';
    const firstChar = part[0] ?? '';
    const needsSpace = /[A-Za-z0-9]/.test(lastChar) && /[A-Za-z0-9]/.test(firstChar);
    out += (needsSpace ? ' ' : '') + part;
  }
  return out;
}

function buildMergedLine(lines: RawTranscriptLine[], indices: number[]): RawTranscriptLine {
  const first = lines[indices[0]!]!;
  const last = lines[indices[indices.length - 1]!]!;
  const end = Math.max(first.start, last.start + last.duration);
  return {
    start: first.start,
    duration: Math.round((end - first.start) * 100) / 100,
    text: joinTranscriptSegments(indices.map((i) => lines[i]!.text)),
  };
}

function mergeLinesRuleBased(lines: RawTranscriptLine[]): RawTranscriptLine[] {
  if (lines.length <= 1) return lines;
  const merged: RawTranscriptLine[] = [];
  let group: number[] = [];
  let charCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const curr = lines[i]!;
    group.push(i);
    charCount += curr.text.trim().length;

    const next = lines[i + 1];
    const first = lines[group[0]!]!;
    const groupDuration = curr.start + curr.duration - first.start;
    const gapToNext = next ? next.start - (curr.start + curr.duration) : 999;
    const endsSentence = /[。！？!?♪」』]$/.test(curr.text.trim());

    if (!next || endsSentence || gapToNext >= 1.0 || charCount >= 45 || groupDuration >= 10) {
      merged.push(buildMergedLine(lines, group));
      group = [];
      charCount = 0;
    }
  }

  if (group.length > 0) {
    merged.push(buildMergedLine(lines, group));
  }
  return merged;
}

function validateAndBuildGroups(lines: RawTranscriptLine[], rawGroups: unknown): RawTranscriptLine[] | null {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) return null;
  const seen = new Set<number>();
  const result: RawTranscriptLine[] = [];
  let expectedNext = 0;

  for (const g of rawGroups) {
    if (!Array.isArray(g) || g.length === 0) return null;
    const indices: number[] = [];
    for (const item of g) {
      if (typeof item !== 'number' || !Number.isInteger(item)) return null;
      if (item !== expectedNext || item < 0 || item >= lines.length || seen.has(item)) {
        return null;
      }
      seen.add(item);
      indices.push(item);
      expectedNext++;
    }
    result.push(buildMergedLine(lines, indices));
  }

  if (expectedNext !== lines.length) return null;
  return result;
}

async function mergeChunkWithGemini(chunk: RawTranscriptLine[]): Promise<RawTranscriptLine[]> {
  const formatted = chunk
    .map((line, idx) => `[${idx}] ${line.text.replace(/\r?\n/g, ' ').trim()}`)
    .join('\n');

  const prompt = [
    'You are an expert Japanese subtitle editor preparing transcripts for shadowing practice.',
    'Raw YouTube auto-captions arbitrarily break natural Japanese sentences into fragmented lines (splitting words, isolating particles, or cutting mid-phrase).',
    '',
    '### TASK',
    `Group consecutive subtitle lines (indices 0 to ${chunk.length - 1}) into complete, natural-sounding sentences or meaningful breath groups suitable for shadowing.`,
    '',
    '### STRICT GROUPING RULES',
    '1. **NEVER SPLIT (Must merge with the next line):**',
    '   - Split words/conjugations across lines (e.g., [0] "食べ" + [1] "ました" -> merge).',
    '   - Lines ending with particles (は, が, を, に, で, と, の, へ, から, まで, も) or conjunctive particles (けど, ので, から, し, て).',
    '   - Modifiers separated from the noun they modify (e.g., [0] "昨日買った" + [1] "本" -> merge).',
    '2. **IDEAL BREAK POINTS (End the group here):**',
    '   - Sentence-ending predicates/particles (です, ます, だ, よ, ね, か, た, ない, etc.).',
    '   - Standalone filler words or interjections (えーと, あの, 実は, それで, つまり).',
    '   - For overly long run-on sentences (>5 lines), break at natural clause boundaries (after 〜て, 〜けど, 〜が) only if the preceding clause forms a complete thought.',
    '3. **INTEGRITY:**',
    '   - Output ONLY a valid JSON object: {"groups": [[0, 1], [2, 3, 4], ...]}.',
    `   - Cover ALL indices from 0 to ${chunk.length - 1} sequentially without gaps, overlaps, or reordering.`,
    '',
    '### EXAMPLE',
    'Input:',
    '[0] 今日は',
    '[1] 友達と渋谷に',
    '[2] 行って映画を',
    '[3] 見ました',
    '[4] とても',
    '[5] 面白かったです',
    'Output:',
    '{"groups": [[0, 1, 2, 3], [4, 5]]}',
    '',
    '### SUBTITLE LINES',
    formatted,
  ].join('\n');

  try {
    const res = await callGeminiJson<{ groups?: unknown }>(
      [{ text: prompt }],
      {
        models: MERGE_MODELS,
        temperature: 0.1,
        maxOutputTokens: 4096,
        timeoutMs: 25000,
      },
    );
    const validated = validateAndBuildGroups(chunk, res.groups);
    if (validated) return validated;
    console.warn('[TranscriptMerge] Gemini returned invalid groups, falling back to rule-based.');
  } catch (err) {
    console.warn('[TranscriptMerge] Gemini failed, falling back to rule-based:', err);
  }
  return mergeLinesRuleBased(chunk);
}

async function mergeTranscriptLines(rawLines: RawTranscriptLine[]): Promise<RawTranscriptLine[]> {
  if (rawLines.length <= 1) return rawLines;
  const merged: RawTranscriptLine[] = [];
  for (let i = 0; i < rawLines.length; i += MERGE_CHUNK_SIZE) {
    const chunk = rawLines.slice(i, i + MERGE_CHUNK_SIZE);
    const chunkMerged = await mergeChunkWithGemini(chunk);
    merged.push(...chunkMerged);
  }
  return merged;
}

async function readTranscriptFromDb(
  videoId: string,
): Promise<{ result: VideoTranscriptResult; source: string; isMerged: boolean } | null> {
  try {
    await ensureTranscriptCacheTable();
    const res = await pool.query<{ lines_json: TranscriptLine[] | string; source: string }>(
      'SELECT lines_json, source FROM youtube_transcript_cache WHERE video_id = $1',
      [videoId],
    );
    const row = res.rows[0];
    if (!row) return null;
    const lines = typeof row.lines_json === 'string'
      ? (JSON.parse(row.lines_json) as TranscriptLine[])
      : row.lines_json;
    if (!Array.isArray(lines) || lines.length === 0) return null;
    const source = row.source || 'supadata';
    return {
      result: { videoId, lines },
      source,
      isMerged: source.endsWith(MERGE_CACHE_VERSION),
    };
  } catch (err) {
    console.warn('[TranscriptCache] Failed to read from DB:', err);
    return null;
  }
}

async function saveTranscriptToDb(
  videoId: string,
  lines: TranscriptLine[],
  source: string,
): Promise<void> {
  try {
    await ensureTranscriptCacheTable();
    await pool.query(
      `INSERT INTO youtube_transcript_cache (video_id, lines_json, source, created_at, updated_at)
       VALUES ($1, $2::jsonb, $3, now(), now())
       ON CONFLICT (video_id) DO UPDATE SET
         lines_json = EXCLUDED.lines_json,
         source = EXCLUDED.source,
         updated_at = now()`,
      [videoId, JSON.stringify(lines), source],
    );
  } catch (err) {
    console.warn('[TranscriptCache] Failed to write to DB:', err);
  }
}

async function fetchRawLinesViaSupadata(cleanId: string): Promise<RawTranscriptLine[]> {
  const apiKey = (process.env.SUPADATA_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('SUPADATA_API_KEY chưa được cấu hình.');
  }

  const videoUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`;
  for (const lang of ['ja', 'en'] as const) {
    const endpoint = `https://api.supadata.ai/v1/youtube/transcript?url=${encodeURIComponent(videoUrl)}&lang=${lang}`;
    const resp = await fetch(endpoint, {
      headers: { 'x-api-key': apiKey },
    });
    if (resp.status === 404) continue;
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`Supadata HTTP ${resp.status}: ${errText.slice(0, 200)}`);
    }
    const data = (await resp.json()) as {
      content?: Array<{ text?: string; offset?: number; duration?: number }>;
    };
    if (!Array.isArray(data.content) || data.content.length === 0) continue;
    const lines: RawTranscriptLine[] = [];
    for (const item of data.content) {
      const text = (item.text ?? '').trim();
      if (!text) continue;
      lines.push({
        start: Math.round(((item.offset ?? 0) / 1000) * 100) / 100,
        duration: Math.round(((item.duration ?? 0) / 1000) * 100) / 100,
        text,
      });
    }
    if (lines.length > 0) return lines;
  }

  throw new Error('Supadata không tìm thấy phụ đề tiếng Nhật hoặc tiếng Anh cho video này.');
}

export async function fetchVideoTranscript(videoId: string): Promise<VideoTranscriptResult> {
  const cleanId = videoId.trim();
  if (!cleanId) {
    throw new Error('Video ID không được để trống.');
  }

  const cached = transcriptCache.get(cleanId);
  if (cached) return cached;

  const dbCached = await readTranscriptFromDb(cleanId);
  if (dbCached?.isMerged) {
    transcriptCache.set(cleanId, dbCached.result);
    return dbCached.result;
  }

  let rawLines: RawTranscriptLine[] | null = null;
  let source = 'supadata';
  const errors: string[] = [];

  if (dbCached && !dbCached.isMerged) {
    // Upgrade legacy unmerged DB cache without re-fetching Supadata/YouTube
    rawLines = dbCached.result.lines.map((l) => ({
      start: l.start,
      duration: l.duration,
      text: l.text,
    }));
    source = dbCached.source;
  }

  if (!rawLines && (process.env.SUPADATA_API_KEY ?? '').trim()) {
    try {
      rawLines = await fetchRawLinesViaSupadata(cleanId);
      source = 'supadata';
    } catch (sdErr: unknown) {
      errors.push(`Supadata: ${sdErr instanceof Error ? sdErr.message : String(sdErr)}`);
    }
  }

  if (!rawLines) {
    try {
      rawLines = await fetchRawLinesViaPython(cleanId);
      source = 'python';
    } catch (pyErr: unknown) {
      errors.push(`Python: ${pyErr instanceof Error ? pyErr.message : String(pyErr)}`);
      try {
        rawLines = await fetchRawLinesViaInnerTube(cleanId);
        source = 'innertube';
      } catch (itErr: unknown) {
        errors.push(`Fallback: ${itErr instanceof Error ? itErr.message : String(itErr)}`);
      }
    }
  }

  if (!rawLines) {
    throw new Error(errors.join(' | '));
  }

  // Merge fragmented caption lines into complete sentences before tokenizing
  const mergedLines = await mergeTranscriptLines(rawLines);

  // Tokenize each merged sentence
  const linesWithTokens: TranscriptLine[] = [];
  for (const rawLine of mergedLines) {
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

  const versionedSource = source.endsWith(MERGE_CACHE_VERSION)
    ? source
    : `${source}${MERGE_CACHE_VERSION}`;

  transcriptCache.set(cleanId, result);
  await saveTranscriptToDb(cleanId, linesWithTokens, versionedSource);
  return result;
}
