import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getUserScopedKey, readAuthSession } from '../auth/auth-store';
import { libraryEndpoint } from '../../library-source';

export type JlptLevelFilter = 'ALL' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type GrammarCategory =
  | 'time_sequence'
  | 'cause_result'
  | 'purpose_habit'
  | 'condition_scope'
  | 'contrast'
  | 'compound_particle'
  | 'inference_quote'
  | 'state_attitude';

export const GRAMMAR_CATEGORIES: ReadonlyArray<{ key: GrammarCategory; label: string }> = [
  { key: 'time_sequence', label: 'Thời gian & Trình tự' },
  { key: 'cause_result', label: 'Nguyên nhân & Kết quả' },
  { key: 'purpose_habit', label: 'Mục đích & Thói quen' },
  { key: 'condition_scope', label: 'Điều kiện & Phạm vi' },
  { key: 'contrast', label: 'Tương phản & Nhượng bộ' },
  { key: 'compound_particle', label: 'Trợ từ kép & Quan hệ' },
  { key: 'inference_quote', label: 'Phán đoán & Truyền đạt' },
  { key: 'state_attitude', label: 'Trạng thái & Thái độ' },
];

export interface GrammarPoint {
  id: string;
  level: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  category: GrammarCategory;
  pattern: string;
  structure: string;
  meaningVi: string;
  nuanceVi: string;
  examples: Array<{ ja: string; reading: string; vi: string }>;
}

export interface StarSentenceQuestion {
  id: string;
  level: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  meaningVi: string;
  prefixJa: string;
  suffixJa: string;
  parts: [string, string, string, string];
  starIndex: 0 | 1 | 2 | 3;
  explanationVi: string;
}

export interface GrammarBlitzQuestion {
  id: string;
  kind: 'particle' | 'conjugation';
  level: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  promptMain: string;
  promptSub: string;
  meaningVi: string;
  correct: string;
  choices: [string, string, string, string];
  tipVi: string;
}

export interface PublicGrammarCatalogResponse {
  points: GrammarPoint[];
  starSentences: StarSentenceQuestion[];
  particleBlitz: GrammarBlitzQuestion[];
  conjugationBlitz: GrammarBlitzQuestion[];
  levelCounts: Record<JlptLevelFilter, number>;
}

export interface PublicGrammarSummaryResponse {
  totalPoints: number;
  levelCounts: Record<'N5' | 'N4' | 'N3' | 'N2' | 'N1', number>;
}

const CATALOG_CACHE_KEY = 'kanji_smart_grammar_catalog_cache_v1';
const SUMMARY_CACHE_KEY = 'kanji_smart_grammar_summary_cache_v1';

let memoryGrammarCatalog: PublicGrammarCatalogResponse | null = null;
let memoryGrammarSummary: PublicGrammarSummaryResponse | null = null;

export function getCachedGrammarCatalogSync(): PublicGrammarCatalogResponse | null {
  if (memoryGrammarCatalog) return memoryGrammarCatalog;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const cachedRaw = window.localStorage.getItem(CATALOG_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as PublicGrammarCatalogResponse;
        if (parsed && Array.isArray(parsed.points)) {
          memoryGrammarCatalog = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

export function getCachedGrammarSummarySync(): PublicGrammarSummaryResponse | null {
  if (memoryGrammarSummary) return memoryGrammarSummary;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const cachedRaw = window.localStorage.getItem(SUMMARY_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as PublicGrammarSummaryResponse;
        if (parsed && typeof parsed.totalPoints === 'number') {
          memoryGrammarSummary = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

function resolveApiBase(): string {
  return (
    libraryEndpoint ||
    (Platform.OS === 'web' ? 'http://localhost:3000/api' : 'http://localhost:3000/api')
  ).replace(/\/+$/, '');
}

export async function fetchPublicGrammarCatalog(
  level: JlptLevelFilter = 'ALL',
): Promise<PublicGrammarCatalogResponse> {
  try {
    const resp = await fetch(`${resolveApiBase()}/grammar?level=${encodeURIComponent(level)}`);
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { message?: string };
      throw new Error(err.message || `Không tải được dữ liệu ngữ pháp (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as PublicGrammarCatalogResponse;
    if (level === 'ALL') {
      memoryGrammarCatalog = data;
      void AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(data)).catch(() => undefined);
    }
    return data;
  } catch (err) {
    let baseCatalog = memoryGrammarCatalog;
    if (!baseCatalog) {
      const cachedRaw = await AsyncStorage.getItem(CATALOG_CACHE_KEY).catch(() => null);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as PublicGrammarCatalogResponse;
        memoryGrammarCatalog = parsed;
        baseCatalog = parsed;
      }
    }
    if (baseCatalog) {
      if (level === 'ALL') return baseCatalog;
      return {
        ...baseCatalog,
        points: baseCatalog.points.filter((p) => p.level === level),
        starSentences: baseCatalog.starSentences.filter((s) => s.level === level),
        particleBlitz: baseCatalog.particleBlitz.filter((b) => b.level === level),
        conjugationBlitz: baseCatalog.conjugationBlitz.filter((b) => b.level === level),
      };
    }
    throw err instanceof Error ? err : new Error('Không thể kết nối máy chủ ngữ pháp.');
  }
}

export async function fetchPublicGrammarSummary(): Promise<PublicGrammarSummaryResponse> {
  try {
    const resp = await fetch(`${resolveApiBase()}/grammar/summary`);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as PublicGrammarSummaryResponse;
    memoryGrammarSummary = data;
    void AsyncStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(data)).catch(() => undefined);
    return data;
  } catch {
    if (memoryGrammarSummary) return memoryGrammarSummary;
    const cachedRaw = await AsyncStorage.getItem(SUMMARY_CACHE_KEY).catch(() => null);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw) as PublicGrammarSummaryResponse;
        memoryGrammarSummary = parsed;
        return parsed;
      } catch {
        // ignore corrupt cache
      }
    }
    return {
      totalPoints: 0,
      levelCounts: { N5: 0, N4: 0, N3: 0, N2: 0, N1: 0 },
    };
  }
}

export type GrammarProgressMark = 'new' | 'learning' | 'mastered';

const GRAMMAR_PROGRESS_KEY = 'kanji_smart_grammar_progress_v1';
const GRAMMAR_PROGRESS_DIRTY_KEY = 'kanji_smart_grammar_progress_dirty_v1';

export async function syncGrammarProgressToServer(
  progressMap: Record<string, GrammarProgressMark>,
): Promise<boolean> {
  const session = await readAuthSession();
  if (!session?.accessToken) return false;
  try {
    const res = await fetch(`${resolveApiBase()}/auth/study-state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ grammarProgress: progressMap }),
    });
    if (!res.ok) return false;
    const dirtyKey = await getUserScopedKey(GRAMMAR_PROGRESS_DIRTY_KEY);
    await AsyncStorage.removeItem(dirtyKey).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export async function saveAndSyncGrammarProgress(
  nextMap: Record<string, GrammarProgressMark>,
): Promise<void> {
  const [progKey, dirtyKey] = await Promise.all([
    getUserScopedKey(GRAMMAR_PROGRESS_KEY),
    getUserScopedKey(GRAMMAR_PROGRESS_DIRTY_KEY),
  ]);
  await AsyncStorage.setItem(progKey, JSON.stringify(nextMap)).catch(() => undefined);
  await AsyncStorage.setItem(dirtyKey, '1').catch(() => undefined);
  await syncGrammarProgressToServer(nextMap);
}

export async function flushPendingGrammarProgress(): Promise<boolean> {
  const dirtyKey = await getUserScopedKey(GRAMMAR_PROGRESS_DIRTY_KEY);
  const isDirty = await AsyncStorage.getItem(dirtyKey).catch(() => null);
  if (!isDirty) return true;
  const progKey = await getUserScopedKey(GRAMMAR_PROGRESS_KEY);
  const raw = await AsyncStorage.getItem(progKey).catch(() => null);
  if (!raw) {
    await AsyncStorage.removeItem(dirtyKey).catch(() => undefined);
    return true;
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, GrammarProgressMark>;
    return await syncGrammarProgressToServer(parsed);
  } catch {
    return false;
  }
}

export async function fetchAndMergeGrammarProgress(): Promise<Record<string, GrammarProgressMark> | null> {
  const session = await readAuthSession();
  if (!session?.accessToken) return null;
  const [progKey, dirtyKey] = await Promise.all([
    getUserScopedKey(GRAMMAR_PROGRESS_KEY),
    getUserScopedKey(GRAMMAR_PROGRESS_DIRTY_KEY),
  ]);
  const isDirty = await AsyncStorage.getItem(dirtyKey).catch(() => null);
  if (isDirty) {
    await flushPendingGrammarProgress();
  }
  try {
    const res = await fetch(`${resolveApiBase()}/auth/study-state`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      grammarProgress?: Record<string, GrammarProgressMark>;
    };
    const serverMap = data.grammarProgress ?? {};
    const localRaw = await AsyncStorage.getItem(progKey).catch(() => null);
    const localMap = localRaw ? (JSON.parse(localRaw) as Record<string, GrammarProgressMark>) : {};
    const merged: Record<string, GrammarProgressMark> = { ...serverMap, ...localMap };
    await AsyncStorage.setItem(progKey, JSON.stringify(merged)).catch(() => undefined);
    return merged;
  } catch {
    return null;
  }
}
