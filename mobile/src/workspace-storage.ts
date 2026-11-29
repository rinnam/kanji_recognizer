import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { FolderDto, PullResult, VocabularyDto } from '../../packages/contracts/src/study';
import { getUserScopedKey, getUserScopedKeySync } from './features/auth/auth-store';

export type WordInput = Pick<VocabularyDto, 'word' | 'meaning' | 'reading' | 'jlptLevel'>;
export interface LocalWorkspace {
  folders: FolderDto[];
  vocabularies: VocabularyDto[];
}

const localKey = 'kanji-nest.expo.local.v2';
const cacheKey = 'kanji-nest.expo.server-cache.v2';
export const emptyWorkspace: LocalWorkspace = { folders: [], vocabularies: [] };
const memoryServerCache = new Map<string, PullResult>();

export function getCachedServerLibrarySync(endpoint: string | undefined): PullResult | undefined {
  if (!endpoint) return undefined;
  const key = getUserScopedKeySync(cacheKey);
  const memKey = `${key}|${endpoint}`;
  const inMem = memoryServerCache.get(memKey);
  if (inMem) return inMem;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const value = window.localStorage.getItem(key);
      if (!value) return undefined;
      const cached: { endpoint: string; library: PullResult } = JSON.parse(value);
      if (cached.endpoint === endpoint && cached.library) {
        memoryServerCache.set(memKey, cached.library);
        return cached.library;
      }
    } catch {
      // ignore storage errors
    }
  }
  return undefined;
}

export async function readLocalWorkspace(): Promise<LocalWorkspace> {
  const key = await getUserScopedKey(localKey);
  const stored = await AsyncStorage.getItem(key);
  if (stored === null) return emptyWorkspace;
  const workspace: LocalWorkspace = JSON.parse(stored);
  if (!Array.isArray(workspace.folders) || !Array.isArray(workspace.vocabularies)) {
    throw new Error('Không đọc được thư viện đã lưu trên thiết bị.');
  }
  return workspace;
}

export async function saveLocalWorkspace(workspace: LocalWorkspace) {
  const key = await getUserScopedKey(localKey);
  await AsyncStorage.setItem(key, JSON.stringify(workspace));
}

export async function readServerCache(endpoint: string): Promise<PullResult | undefined> {
  const key = await getUserScopedKey(cacheKey);
  const memKey = `${key}|${endpoint}`;
  const inMem = memoryServerCache.get(memKey);
  if (inMem) return inMem;
  const value = await AsyncStorage.getItem(key);
  if (!value) return undefined;
  const cached: { endpoint: string; library: PullResult } = JSON.parse(value);
  if (cached.endpoint === endpoint && cached.library) {
    memoryServerCache.set(memKey, cached.library);
    return cached.library;
  }
  return undefined;
}

export async function saveServerCache(endpoint: string, library: PullResult) {
  const key = await getUserScopedKey(cacheKey);
  memoryServerCache.set(`${key}|${endpoint}`, library);
  await AsyncStorage.setItem(key, JSON.stringify({ endpoint, library }));
}

function localId() {
  return `expo-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function createLocalWord(input: WordInput, folderId: string | null): VocabularyDto {
  const now = new Date().toISOString();
  return {
    ...input, id: localId(), folderIds: folderId === null ? [] : [folderId],
    sinoVietnamese: null, note: null, example: null, exampleMeaning: null, tags: [],
    srsInterval: null, srsRepetition: null, srsEaseFactor: null, srsNextReview: null,
    createdAt: now, updatedAt: now, deletedAt: null,
  };
}

export function createLocalFolder(name: string, parentId: string | null): FolderDto {
  const now = new Date().toISOString();
  return { id: localId(), name, parentId, order: null, createdAt: now, updatedAt: now, deletedAt: null };
}
