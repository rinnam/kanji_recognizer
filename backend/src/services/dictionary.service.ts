import fs from 'node:fs';
import path from 'node:path';
import { db, pool } from '../config/database.js';

const DEFAULT_OWNER_ID = '00000000-0000-4000-8000-000000000000';

export type DictionarySearchScope = 'fast' | 'full';

export interface DictionaryWordEntry {
  id: string;
  word: string;
  reading: string;
  meaningVi: string;
  meaningEn?: string;
  sinoVietnamese?: string | null;
  jlpt: string[];
  partsOfSpeech: string[];
  source: 'library' | 'jisho';
}

export interface DictionaryKanjiEntry {
  kanji: string;
  strokeCount: number | null;
  jlpt: number | null;
  grade: number | null;
  onReadings: string[];
  kunReadings: string[];
  meaningsEn: string[];
  meaningsVi: string;
}

export interface DictionarySearchResult {
  query: string;
  words: DictionaryWordEntry[];
  kanji: DictionaryKanjiEntry[];
  cached?: boolean;
  hasMore?: boolean;
}

interface CacheBucket<T> {
  expiresAt: number;
  value: T;
}

const RAM_CACHE_TTL_MS = 60 * 60 * 1000;
const RAM_CACHE_MAX_ITEMS = 500;
const jishoCache = new Map<string, CacheBucket<DictionaryWordEntry[]>>();
const kanjiCache = new Map<string, CacheBucket<DictionaryKanjiEntry | null>>();

let localKanjiMap: Map<string, DictionaryKanjiEntry> | null = null;
let cacheTableReadyPromise: Promise<boolean> | null = null;

function resolveJlptKanjiPath(): string | null {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, 'data', 'jlpt-kanji.json'),
    path.join(cwd, 'backend', 'data', 'jlpt-kanji.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function splitReadingList(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(/[、,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);
}

function splitEnglishMeanings(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(/[;,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);
}

function parseJlptNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const match = raw.match(/N([1-5])/i);
    if (match?.[1]) return Number(match[1]);
  }
  return null;
}

function getLocalKanjiMap(): Map<string, DictionaryKanjiEntry> {
  if (localKanjiMap) return localKanjiMap;
  const map = new Map<string, DictionaryKanjiEntry>();
  const jsonPath = resolveJlptKanjiPath();
  if (!jsonPath) {
    localKanjiMap = map;
    return map;
  }
  try {
    const raw = fs.readFileSync(jsonPath, 'utf-8');
    const items = JSON.parse(raw) as Array<{
      kanji?: unknown;
      strokes?: unknown;
      jlpt?: unknown;
      meaning_hv?: unknown;
      meaning_en?: unknown;
      meaning_vi?: unknown;
      reading_on?: unknown;
      reading_kun?: unknown;
    }>;
    if (Array.isArray(items)) {
      for (const item of items) {
        const ch = typeof item?.kanji === 'string' ? item.kanji.trim() : '';
        if (!ch) continue;
        const meaningViRaw = typeof item.meaning_vi === 'string' ? item.meaning_vi.trim() : '';
        const meaningHvRaw = typeof item.meaning_hv === 'string' ? item.meaning_hv.trim() : '';
        const meaningsEn = splitEnglishMeanings(item.meaning_en);
        const meaningsVi = meaningViRaw || meaningHvRaw || meaningsEn.join(', ');
        map.set(ch, {
          kanji: ch,
          strokeCount: typeof item.strokes === 'number' && item.strokes > 0 ? item.strokes : null,
          jlpt: parseJlptNumber(item.jlpt),
          grade: null,
          onReadings: splitReadingList(item.reading_on),
          kunReadings: splitReadingList(item.reading_kun),
          meaningsEn,
          meaningsVi,
        });
      }
    }
  } catch {
    // fallback gracefully to kanjiapi.dev if local JSON cannot be read
  }
  localKanjiMap = map;
  return map;
}

export function getLocalKanjiEntry(char: string): DictionaryKanjiEntry | undefined {
  return getLocalKanjiMap().get(char);
}

function getCached<T>(map: Map<string, CacheBucket<T>>, key: string): T | undefined {
  const hit = map.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    map.delete(key);
    return undefined;
  }
  return hit.value;
}

function setCached<T>(map: Map<string, CacheBucket<T>>, key: string, value: T): void {
  if (map.size >= RAM_CACHE_MAX_ITEMS) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, { expiresAt: Date.now() + RAM_CACHE_TTL_MS, value });
}

async function ensureDictionaryCacheTable(): Promise<boolean> {
  if (cacheTableReadyPromise) return cacheTableReadyPromise;
  cacheTableReadyPromise = pool
    .query(`
      CREATE TABLE IF NOT EXISTS dictionary_cache (
        query_key  text PRIMARY KEY,
        words_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_dictionary_cache_updated ON dictionary_cache(updated_at DESC);
    `)
    .then(() => true)
    .catch(() => false);
  return cacheTableReadyPromise;
}

async function readJishoCache(queryKey: string): Promise<DictionaryWordEntry[] | undefined> {
  const ramHit = getCached(jishoCache, queryKey);
  if (ramHit !== undefined) return ramHit;

  try {
    const ready = await ensureDictionaryCacheTable();
    if (!ready) return undefined;
    const res = await pool.query<{ words_json: unknown }>(
      `SELECT words_json FROM dictionary_cache
       WHERE query_key = $1 AND updated_at > now() - interval '30 days'
       LIMIT 1`,
      [queryKey],
    );
    const row = res.rows[0];
    if (!row || !Array.isArray(row.words_json)) return undefined;
    const words = row.words_json as DictionaryWordEntry[];
    setCached(jishoCache, queryKey, words);
    return words;
  } catch {
    return undefined;
  }
}

async function writeJishoCache(queryKey: string, words: DictionaryWordEntry[]): Promise<void> {
  setCached(jishoCache, queryKey, words);
  try {
    const ready = await ensureDictionaryCacheTable();
    if (!ready) return;
    await pool.query(
      `INSERT INTO dictionary_cache (query_key, words_json, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (query_key)
       DO UPDATE SET words_json = EXCLUDED.words_json, updated_at = now()`,
      [queryKey, JSON.stringify(words)],
    );
  } catch {
    // ignore PG write errors when DB is unavailable
  }
}

async function translateBatchEnToVi(lines: string[]): Promise<string[]> {
  if (lines.length === 0) return [];
  try {
    const joined = lines.join('\n');
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return lines;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return lines;
    const full = (data[0] as unknown[])
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('');
    const split = full.split('\n').map((s) => s.trim());
    if (split.length === lines.length) return split;
    return lines;
  } catch {
    return lines;
  }
}

async function searchLocalVocabularies(
  userId: string,
  query: string,
): Promise<DictionaryWordEntry[]> {
  try {
    const pattern = `%${query}%`;
    const rows = await db
      .selectFrom('vocabularies')
      .select(['id', 'word', 'reading', 'meaning', 'sino_vietnamese'])
      .where('owner_id', '=', userId)
      .where('deleted_at', 'is', null)
      .where((eb) =>
        eb.or([
          eb('word', 'ilike', pattern),
          eb('reading', 'ilike', pattern),
          eb('meaning', 'ilike', pattern),
          eb('sino_vietnamese', 'ilike', pattern),
        ]),
      )
      .limit(10)
      .execute();

    return rows.map((row) => ({
      id: `lib-${row.id}`,
      word: row.word,
      reading: row.reading ?? '',
      meaningVi: row.meaning,
      sinoVietnamese: row.sino_vietnamese,
      jlpt: [],
      partsOfSpeech: [],
      source: 'library' as const,
    }));
  } catch {
    return [];
  }
}

interface JishoApiResponse {
  data?: Array<{
    slug?: string;
    jlpt?: string[];
    japanese?: Array<{ word?: string; reading?: string }>;
    senses?: Array<{
      english_definitions?: string[];
      parts_of_speech?: string[];
    }>;
  }>;
}

async function searchJishoWords(query: string): Promise<DictionaryWordEntry[]> {
  const key = query.toLowerCase();
  const cached = await readJishoCache(key);
  if (cached !== undefined) return cached;

  try {
    const url = `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'KanjiNest/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as JishoApiResponse;
    const rawItems = (payload.data ?? []).slice(0, 12);

    const englishLines = rawItems.map((item) => {
      const defs = (item.senses ?? [])
        .slice(0, 2)
        .flatMap((s) => (s.english_definitions ?? []).slice(0, 3));
      return defs.slice(0, 4).join('; ');
    });

    const vietnameseLines = await translateBatchEnToVi(englishLines);

    const results: DictionaryWordEntry[] = rawItems.map((item, idx) => {
      const primary = item.japanese?.[0];
      const word = primary?.word || primary?.reading || item.slug || '';
      const reading = primary?.reading || '';
      const jlpt = (item.jlpt ?? []).map((tag) => tag.replace(/^jlpt-/i, '').toUpperCase());
      const partsOfSpeech = (item.senses?.[0]?.parts_of_speech ?? []).slice(0, 2);
      const meaningEn = englishLines[idx] || '';
      const meaningVi = vietnameseLines[idx] || meaningEn;

      return {
        id: `jisho-${item.slug || idx}-${idx}`,
        word,
        reading,
        meaningVi,
        meaningEn,
        jlpt,
        partsOfSpeech,
        source: 'jisho' as const,
      };
    });

    void writeJishoCache(key, results);
    return results;
  } catch {
    return [];
  }
}

interface KanjiApiResponse {
  kanji?: string;
  stroke_count?: number;
  jlpt?: number | null;
  grade?: number | null;
  on_readings?: string[];
  kun_readings?: string[];
  meanings?: string[];
}

async function fetchRawSingleKanjiApi(char: string): Promise<KanjiApiResponse | null> {
  try {
    const res = await fetch(`https://kanjiapi.dev/v1/kanji/${encodeURIComponent(char)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as KanjiApiResponse;
  } catch {
    return null;
  }
}

async function fetchKanjiEntries(chars: string[]): Promise<DictionaryKanjiEntry[]> {
  if (chars.length === 0) return [];
  const localMap = getLocalKanjiMap();
  const resolved = new Map<string, DictionaryKanjiEntry | null>();
  const missingChars: string[] = [];

  for (const ch of chars) {
    const localHit = localMap.get(ch);
    if (localHit) {
      resolved.set(ch, localHit);
      continue;
    }
    const ramHit = getCached(kanjiCache, ch);
    if (ramHit !== undefined) {
      resolved.set(ch, ramHit);
      continue;
    }
    missingChars.push(ch);
  }

  if (missingChars.length > 0) {
    const rawList = await Promise.all(missingChars.map(fetchRawSingleKanjiApi));
    const toTranslateIndices: number[] = [];
    const linesToTranslate: string[] = [];

    rawList.forEach((raw, idx) => {
      if (raw && (raw.meanings ?? []).length > 0) {
        toTranslateIndices.push(idx);
        linesToTranslate.push((raw.meanings ?? []).slice(0, 5).join(', '));
      }
    });

    const translated = await translateBatchEnToVi(linesToTranslate);
    const translatedByIdx = new Map<number, string>();
    toTranslateIndices.forEach((origIdx, tIdx) => {
      translatedByIdx.set(origIdx, translated[tIdx] || '');
    });

    missingChars.forEach((ch, idx) => {
      const data = rawList[idx];
      if (!data) {
        setCached(kanjiCache, ch, null);
        resolved.set(ch, null);
        return;
      }
      const meaningsEn = (data.meanings ?? []).slice(0, 5);
      const meaningVi = translatedByIdx.get(idx) || meaningsEn.join(', ');
      const entry: DictionaryKanjiEntry = {
        kanji: data.kanji || ch,
        strokeCount: typeof data.stroke_count === 'number' ? data.stroke_count : null,
        jlpt: typeof data.jlpt === 'number' ? data.jlpt : null,
        grade: typeof data.grade === 'number' ? data.grade : null,
        onReadings: (data.on_readings ?? []).slice(0, 6),
        kunReadings: (data.kun_readings ?? []).slice(0, 6),
        meaningsEn,
        meaningsVi: meaningVi,
      };
      setCached(kanjiCache, ch, entry);
      resolved.set(ch, entry);
    });
  }

  return chars
    .map((ch) => resolved.get(ch) ?? null)
    .filter((item): item is DictionaryKanjiEntry => item !== null);
}

function extractKanjiChars(text: string): string[] {
  const matches = text.match(/[\u4e00-\u9faf]/g) ?? [];
  return [...new Set(matches)].slice(0, 6);
}

function mergeWords(
  localWords: DictionaryWordEntry[],
  jishoWords: DictionaryWordEntry[],
): DictionaryWordEntry[] {
  const seen = new Set(localWords.map((w) => `${w.word}|${w.reading}`));
  return [
    ...localWords,
    ...jishoWords.filter((w) => !seen.has(`${w.word}|${w.reading}`)),
  ];
}

export async function searchDictionary(
  rawQuery: string,
  userId?: string,
  scope: DictionarySearchScope = 'full',
): Promise<DictionarySearchResult> {
  const query = rawQuery.trim();
  if (!query) {
    return { query: '', words: [], kanji: [], cached: false, hasMore: false };
  }

  const ownerId = userId || DEFAULT_OWNER_ID;
  const queryKey = query.toLowerCase();
  const queryKanjiChars = extractKanjiChars(query);

  const [localWords, cachedJisho] = await Promise.all([
    searchLocalVocabularies(ownerId, query),
    readJishoCache(queryKey),
  ]);

  if (cachedJisho !== undefined) {
    const mergedWords = mergeWords(localWords, cachedJisho);
    const targetKanjiChars =
      queryKanjiChars.length > 0
        ? queryKanjiChars
        : extractKanjiChars(
            mergedWords
              .slice(0, 3)
              .map((w) => w.word)
              .join(''),
          );
    const kanjiEntries = await fetchKanjiEntries(targetKanjiChars);
    return {
      query,
      words: mergedWords,
      kanji: kanjiEntries,
      cached: true,
      hasMore: false,
    };
  }

  if (scope === 'fast') {
    const localMap = getLocalKanjiMap();
    const fastKanjiChars =
      queryKanjiChars.length > 0
        ? queryKanjiChars
        : extractKanjiChars(
            localWords
              .slice(0, 3)
              .map((w) => w.word)
              .join(''),
          );
    const fastKanji = fastKanjiChars
      .map((ch) => localMap.get(ch))
      .filter((item): item is DictionaryKanjiEntry => item !== undefined);

    return {
      query,
      words: localWords,
      kanji: fastKanji,
      cached: false,
      hasMore: true,
    };
  }

  const jishoWords = await searchJishoWords(query);
  const mergedWords = mergeWords(localWords, jishoWords);
  const targetKanjiChars =
    queryKanjiChars.length > 0
      ? queryKanjiChars
      : extractKanjiChars(
          mergedWords
            .slice(0, 3)
            .map((w) => w.word)
            .join(''),
        );
  const kanjiEntries = await fetchKanjiEntries(targetKanjiChars);

  return {
    query,
    words: mergedWords,
    kanji: kanjiEntries,
    cached: false,
    hasMore: false,
  };
}
