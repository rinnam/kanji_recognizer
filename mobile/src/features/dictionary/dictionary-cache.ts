import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserScopedKey } from '../auth/auth-store';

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

export interface CachedLookupResult {
  words: DictionaryWordEntry[];
  kanji: DictionaryKanjiEntry[];
}

interface StoredCacheItem extends CachedLookupResult {
  key: string;
  savedAt: number;
}

const DICT_CACHE_STORAGE_KEY = 'kanji_nest_dict_cache_v1';
const DICT_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DICT_CACHE_MAX_ITEMS = 100;

let activeScopedKey: string | null = null;
const memoryCache = new Map<string, StoredCacheItem>();

function normalizeCacheKey(term: string): string {
  return term.trim().toLowerCase();
}

function evictOverflow(): void {
  while (memoryCache.size > DICT_CACHE_MAX_ITEMS) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

async function persistMemoryCache(scopedKey: string): Promise<void> {
  try {
    const items = Array.from(memoryCache.values());
    await AsyncStorage.setItem(scopedKey, JSON.stringify(items));
  } catch {
    // ignore storage quota failures
  }
}

export async function hydrateClientDictCache(): Promise<void> {
  try {
    const scopedKey = await getUserScopedKey(DICT_CACHE_STORAGE_KEY);
    if (activeScopedKey === scopedKey && memoryCache.size > 0) return;

    activeScopedKey = scopedKey;
    memoryCache.clear();

    const raw = await AsyncStorage.getItem(scopedKey);
    if (!raw) return;

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;

    const now = Date.now();
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as StoredCacheItem).key === 'string' &&
        typeof (item as StoredCacheItem).savedAt === 'number' &&
        now - (item as StoredCacheItem).savedAt <= DICT_CACHE_TTL_MS &&
        Array.isArray((item as StoredCacheItem).words) &&
        Array.isArray((item as StoredCacheItem).kanji)
      ) {
        const entry = item as StoredCacheItem;
        memoryCache.set(entry.key, entry);
      }
    }
    evictOverflow();
  } catch {
    // ignore corrupt cache
  }
}

export function getClientDictCache(term: string): CachedLookupResult | null {
  const key = normalizeCacheKey(term);
  if (!key) return null;

  const hit = memoryCache.get(key);
  if (!hit) return null;

  if (Date.now() - hit.savedAt > DICT_CACHE_TTL_MS) {
    memoryCache.delete(key);
    return null;
  }

  // Refresh LRU position
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return { words: hit.words, kanji: hit.kanji };
}

export async function setClientDictCache(
  term: string,
  value: CachedLookupResult,
): Promise<void> {
  const key = normalizeCacheKey(term);
  if (!key) return;

  const entry: StoredCacheItem = {
    key,
    words: value.words,
    kanji: value.kanji,
    savedAt: Date.now(),
  };

  memoryCache.delete(key);
  memoryCache.set(key, entry);
  evictOverflow();

  const scopedKey = activeScopedKey ?? (await getUserScopedKey(DICT_CACHE_STORAGE_KEY));
  activeScopedKey = scopedKey;
  await persistMemoryCache(scopedKey);
}
