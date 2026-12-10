import type { FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../config/database.js';
import { fetchVideoTranscript } from '../services/transcript.service.js';
import { tokenizeText } from '../services/tokenizer.service.js';
import { recognizeKanjiStrokes } from '../services/kanji-recognizer.service.js';
import { callGeminiJson } from '../services/gemini-client.js';
import { analyzeBodySchema, transcriptQuerySchema } from '../validators/transcript.js';

export async function getTranscript(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const query = transcriptQuerySchema.parse(req.query);

  try {
    const data = await fetchVideoTranscript(query.id);
    void reply.send(data);
  } catch (err: unknown) {
    req.log.warn({ err, videoId: query.id }, 'transcript fetch failed');
    const rawMsg = err instanceof Error ? err.message : '';
    const isInternalCmd =
      /command failed|enoent|spawn|python|scripts[\\/]/i.test(rawMsg);
    const message = isInternalCmd || !rawMsg
      ? 'Video này chưa có phụ đề tiếng Nhật (CC) hoặc tạm thời không trích xuất được phụ đề.'
      : rawMsg;
    void reply.code(400).send({
      error: 'TranscriptError',
      message,
    });
  }
}

export async function analyzeSentence(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const body = analyzeBodySchema.parse(req.body);

  try {
    const tokens = await tokenizeText(body.text);
    void reply.send({ text: body.text, tokens });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi phân tích câu';
    void reply.code(400).send({
      error: 'AnalyzeError',
      message,
    });
  }
}

export async function recognizeKanji(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const body = req.body as { strokes?: number[][][] };
  if (!body || !Array.isArray(body.strokes)) {
    void reply.code(400).send({
      error: 'ValidationError',
      message: 'Dữ liệu nét vẽ strokes không hợp lệ',
    });
    return;
  }

  try {
    const candidates = recognizeKanjiStrokes(body.strokes);
    void reply.send({ candidates });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi nhận diện nét vẽ';
    void reply.code(500).send({
      error: 'RecognizeError',
      message,
    });
  }
}

const translationCache = new Map<string, string>();
let translationTableReadyPromise: Promise<void> | null = null;

async function ensureTranslationCacheTable(): Promise<void> {
  if (!translationTableReadyPromise) {
    translationTableReadyPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS ja_vi_translation_cache (
          source_text text PRIMARY KEY,
          translation text NOT NULL,
          created_at  timestamptz NOT NULL DEFAULT now(),
          updated_at  timestamptz NOT NULL DEFAULT now()
        );
      `)
      .then(() => undefined)
      .catch((err) => {
        translationTableReadyPromise = null;
        throw err;
      });
  }
  await translationTableReadyPromise;
}

async function readTranslationsFromDb(texts: string[]): Promise<Record<string, string>> {
  if (texts.length === 0) return {};
  try {
    await ensureTranslationCacheTable();
    const res = await pool.query<{ source_text: string; translation: string }>(
      'SELECT source_text, translation FROM ja_vi_translation_cache WHERE source_text = ANY($1::text[])',
      [texts],
    );
    const out: Record<string, string> = {};
    for (const row of res.rows) {
      out[row.source_text] = row.translation;
      translationCache.set(row.source_text, row.translation);
    }
    return out;
  } catch (err) {
    console.warn('[TranslationCache] Failed to read from DB:', err);
    return {};
  }
}

async function saveTranslationsToDb(entries: Array<[string, string]>): Promise<void> {
  const valid = entries.filter(([src, tr]) => src.length > 0 && tr.length > 0);
  if (valid.length === 0) return;
  try {
    await ensureTranslationCacheTable();
    const sources = valid.map(([src]) => src);
    const targets = valid.map(([, tr]) => tr);
    await pool.query(
      `INSERT INTO ja_vi_translation_cache (source_text, translation, created_at, updated_at)
       SELECT src, tr, now(), now()
       FROM unnest($1::text[], $2::text[]) AS t(src, tr)
       ON CONFLICT (source_text) DO UPDATE SET
         translation = EXCLUDED.translation,
         updated_at = now()`,
      [sources, targets],
    );
  } catch (err) {
    console.warn('[TranslationCache] Failed to write to DB:', err);
  }
}

const SHADOWING_TRANSLATE_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
] as const;
const TRANSLATE_BATCH_SIZE = 40;

async function translateLinesWithGemini(lines: string[]): Promise<string[]> {
  if (lines.length === 0) return [];
  const numberedLines = lines
    .map((line, idx) => `${idx}: ${line.replace(/\r?\n/g, ' ').trim()}`)
    .join('\n');

  const prompt = [
    'Bạn là chuyên gia dịch phụ đề tiếng Nhật sang tiếng Việt tự nhiên cho người học shadowing.',
    'Dưới đây là các dòng phụ đề nối tiếp nhau trong một video (có đánh số thứ tự).',
    'Hãy đọc toàn bộ ngữ cảnh các dòng liền kề để hiểu đúng chủ ngữ, đại từ, thì và mạch ý tổng thể (kể cả khi một câu dài bị ngắt qua nhiều dòng).',
    `Trả về JSON object có dạng {"translations": [...]} với mảng "translations" chứa ĐÚNG ${lines.length} chuỗi tiếng Việt tương ứng 1-1 theo thứ tự từ 0 đến ${lines.length - 1}. Không gộp dòng, không bỏ dòng, không thêm giải thích.`,
    '',
    'Danh sách dòng tiếng Nhật:',
    numberedLines,
  ].join('\n');

  const res = await callGeminiJson<{ translations?: unknown }>(
    [{ text: prompt }],
    {
      models: SHADOWING_TRANSLATE_MODELS,
      temperature: 0.2,
      maxOutputTokens: 4096,
      timeoutMs: 25000,
    },
  );

  if (!Array.isArray(res.translations)) {
    throw new Error('Gemini translation response missing translations array');
  }
  return res.translations.map((item) => (typeof item === 'string' ? item.trim() : ''));
}

export async function translateSentence(
  req: { query: unknown },
  reply: { status: (code: number) => { send: (body: unknown) => unknown }; send: (body: unknown) => unknown },
) {
  const q = req.query as { text?: string };
  const text = typeof q?.text === 'string' ? q.text.trim() : '';
  if (!text) {
    return reply.status(400).send({ message: 'Thiếu tham số text.' });
  }
  const cached = translationCache.get(text);
  if (cached !== undefined) {
    return reply.send({ translation: cached });
  }
  const dbCached = await readTranslationsFromDb([text]);
  if (dbCached[text] !== undefined) {
    return reply.send({ translation: dbCached[text] });
  }
  try {
    const [translation] = await translateLinesWithGemini([text]);
    if (!translation) {
      return reply.status(502).send({ message: 'Không nhận được kết quả dịch từ Gemini.' });
    }
    translationCache.set(text, translation);
    await saveTranslationsToDb([[text, translation]]);
    return reply.send({ translation });
  } catch (err) {
    console.warn('[TranslateSentence] Gemini failed:', err);
    return reply.status(502).send({ message: 'Lỗi kết nối dịch tiếng Việt (Gemini).' });
  }
}

export async function translateSentencesBatch(
  req: { body: unknown },
  reply: { status: (code: number) => { send: (body: unknown) => unknown }; send: (body: unknown) => unknown },
) {
  const body = (req.body ?? {}) as { texts?: unknown };
  const rawTexts = Array.isArray(body.texts) ? body.texts : [];
  const uniqueTexts = Array.from(
    new Set(
      rawTexts
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ).slice(0, 300);

  const translations: Record<string, string> = {};
  const missingAfterRam: string[] = [];

  for (const text of uniqueTexts) {
    const cached = translationCache.get(text);
    if (cached !== undefined) {
      translations[text] = cached;
    } else {
      missingAfterRam.push(text);
    }
  }

  const dbHits = await readTranslationsFromDb(missingAfterRam);
  const missing: string[] = [];
  for (const text of missingAfterRam) {
    if (dbHits[text] !== undefined) {
      translations[text] = dbHits[text]!;
    } else {
      missing.push(text);
    }
  }

  const chunks: string[][] = [];
  for (let i = 0; i < missing.length; i += TRANSLATE_BATCH_SIZE) {
    chunks.push(missing.slice(i, i + TRANSLATE_BATCH_SIZE));
  }

  const newlyTranslated: Array<[string, string]> = [];

  for (const chunk of chunks) {
    try {
      const translatedLines = await translateLinesWithGemini(chunk);
      if (translatedLines.length === chunk.length) {
        chunk.forEach((orig, idx) => {
          const vi = translatedLines[idx] ?? '';
          if (vi) {
            translationCache.set(orig, vi);
            newlyTranslated.push([orig, vi]);
          }
          translations[orig] = vi;
        });
        continue;
      }

      // Fallback: translate individually if line count mismatched
      for (const orig of chunk) {
        const [vi = ''] = await translateLinesWithGemini([orig]).catch(() => ['']);
        if (vi) {
          translationCache.set(orig, vi);
          newlyTranslated.push([orig, vi]);
        }
        translations[orig] = vi;
      }
    } catch (err) {
      console.warn('[TranslateBatch] Gemini chunk failed:', err);
      // Skip failed chunk so partial results still return cleanly
    }
  }

  await saveTranslationsToDb(newlyTranslated);

  return reply.send({ translations });
}

export async function getVideoLibrary(
  _req: unknown,
  reply: { status: (code: number) => { send: (body: unknown) => unknown }; send: (body: unknown) => unknown },
) {
  try {
    const { pool } = await import('../config/database.js');
    const [foldersRes, videosRes] = await Promise.all([
      pool.query('SELECT id, name FROM video_folders WHERE deleted_at IS NULL ORDER BY created_at ASC'),
      pool.query(
        'SELECT video_id AS "videoId", title, channel, level, duration, description, folder_id AS "folderId" FROM listening_videos WHERE deleted_at IS NULL ORDER BY created_at DESC',
      ),
    ]);
    return reply.send({
      folders: foldersRes.rows,
      customVideos: videosRes.rows.map((v: Record<string, unknown>) => ({ ...v, isCustom: true })),
    });
  } catch (err) {
    return reply.status(500).send({ message: err instanceof Error ? err.message : 'Lỗi đọc thư viện video.' });
  }
}

export async function saveVideoLibrary(
  req: { body: unknown },
  reply: { status: (code: number) => { send: (body: unknown) => unknown }; send: (body: unknown) => unknown },
) {
  const body = (req.body ?? {}) as {
    folders?: Array<{ id: string; name: string }>;
    customVideos?: Array<{
      videoId: string;
      title: string;
      channel?: string;
      level?: string;
      duration?: string;
      description?: string;
      folderId?: string | null;
    }>;
  };
  try {
    const { pool } = await import('../config/database.js');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const f of body.folders ?? []) {
        if (!f?.id || !f?.name) continue;
        await client.query(
          `INSERT INTO video_folders (id, name, updated_at, deleted_at)
           VALUES ($1, $2, now(), NULL)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, updated_at = now(), deleted_at = NULL`,
          [f.id, f.name],
        );
      }
      for (const v of body.customVideos ?? []) {
        if (!v?.videoId || !v?.title) continue;
        await client.query(
          `INSERT INTO listening_videos (video_id, title, channel, level, duration, description, folder_id, updated_at, deleted_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, now(), NULL)
           ON CONFLICT (video_id) DO UPDATE SET
             title = EXCLUDED.title,
             channel = EXCLUDED.channel,
             level = EXCLUDED.level,
             duration = EXCLUDED.duration,
             description = EXCLUDED.description,
             folder_id = EXCLUDED.folder_id,
             updated_at = now(),
             deleted_at = NULL`,
          [
            v.videoId,
            v.title,
            v.channel ?? null,
            v.level ?? null,
            v.duration ?? null,
            v.description ?? null,
            v.folderId ?? null,
          ],
        );
      }
      await client.query('COMMIT');
      return reply.send({ ok: true });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    return reply.status(500).send({ message: err instanceof Error ? err.message : 'Lỗi lưu thư viện video.' });
  }
}
