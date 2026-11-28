import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useFocusEffect, useRouter } from 'expo-router';
import type { FolderDto, VocabularyDto } from '../../../packages/contracts/src/study';
import { speakJapanese } from '../../src/utils/speak-japanese';
import {
  AiFlashcardModal,
  type AiExtractedCard,
} from '../../src/features/flashcards/AiFlashcardModal';
import { parseCsv } from '../../src/import-parser';
import { AppShell } from '../../src/components/AppShell';
import { TopHeader } from '../../src/components/TopHeader';
import { CatFrame } from '../../src/CatFrame';
import {
  BulbIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  ResetIcon,
  ShuffleIcon,
  UploadIcon,
  VolumeIcon,
} from '../../src/components/AppIcons';
import { nihongoTheme } from '../../src/theme/nihongo-theme';
import { sampleLibrary } from '../../src/sample-library';
import {
  createLocalFolder,
  createLocalWord,
  getCachedServerLibrarySync,
  readLocalWorkspace,
  readServerCache,
  saveLocalWorkspace,
  saveServerCache,
} from '../../src/workspace-storage';
import { libraryEndpoint, loadLibrary, pushLibrary } from '../../src/library-source';
import { getUserScopedKey, getUserScopedKeySync } from '../../src/features/auth/auth-store';
import { recordMeaningfulStudyAction } from '../../src/features/study-tracker/use-study-tracker';
import { deletionPreview, folderWrites, type FolderAction } from '../../src/folder-actions';
import { overlayPending } from '../../src/sync-merge';
import {
  applyQuizletRating,
  createInitialCardState,
  getQuizletOptions,
  hydrateQuizletStates,
  pickNextQuizletCard,
  type QuizletCardState,
  type QuizletRating,
} from '../../src/features/flashcards/quizlet-srs';

const SRS_SESSION_STORAGE_KEY = 'kanji_nest_quizlet_srs_session_v1';
const SRS_OPTIONS_STORAGE_KEY = 'kanji_nest_quizlet_srs_options_v1';
const RECENT_DECKS_STORAGE_KEY = 'kanji_nest_recent_fc_decks_v1';

interface PublicFlashcardDeckSummary {
  id: string;
  title: string;
  description: string;
  jlptLevel: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  cardCount: number;
}

interface RecentFlashcardDeck {
  kind: 'personal' | 'admin';
  id: string;
  title: string;
  jlptLevel?: string;
  count: number;
  lastOpenedAt: string;
}

interface ActiveAdminDeck {
  id: string;
  title: string;
  jlptLevel: string;
  words: VocabularyDto[];
}

interface QuizletOptionsConfig {
  sortingMode: 'srs' | 'basic';
  newCardsPerDay: number;
  autoTts: boolean;
  frontSide: 'japanese' | 'vietnamese';
}

const DEFAULT_OPTIONS: QuizletOptionsConfig = {
  sortingMode: 'srs',
  newCardsPerDay: 100,
  autoTts: false,
  frontSide: 'japanese',
};

interface CachedSrsSession {
  states: Record<string, QuizletCardState>;
  batchNewCount: number;
  currentCardId: string | null;
  folderId: string | null;
}

let cachedAdminDecks: PublicFlashcardDeckSummary[] | null = null;
const cachedRecentDecksByKey = new Map<string, RecentFlashcardDeck[]>();
const cachedSrsSessionByKey = new Map<string, CachedSrsSession>();
const cachedQuizletOptionsByKey = new Map<string, QuizletOptionsConfig>();

function readWebJsonSync<T>(scopedKey: string): T | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(scopedKey);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function flashcardLibrarySignature(
  folders: readonly FolderDto[],
  words: readonly VocabularyDto[],
): string {
  return (
    `${folders.length}:${words.length}:` +
    folders.map((f) => `${f.id}@${f.updatedAt}`).join('|') +
    ':' +
    words.map((w) => `${w.id}@${w.updatedAt}`).join('|')
  );
}

function getInitialFlashcardBoot() {
  const srsKey = getUserScopedKeySync(SRS_SESSION_STORAGE_KEY);
  let srs = cachedSrsSessionByKey.get(srsKey) ?? null;
  if (!srs) {
    const parsed = readWebJsonSync<Partial<CachedSrsSession>>(srsKey);
    if (parsed) {
      srs = {
        states: parsed.states ?? {},
        batchNewCount: parsed.batchNewCount ?? 0,
        currentCardId: parsed.currentCardId ?? null,
        folderId: parsed.folderId ?? null,
      };
      cachedSrsSessionByKey.set(srsKey, srs);
    }
  }

  const optKey = getUserScopedKeySync(SRS_OPTIONS_STORAGE_KEY);
  let opt = cachedQuizletOptionsByKey.get(optKey) ?? null;
  if (!opt) {
    const parsedOpt = readWebJsonSync<Partial<QuizletOptionsConfig>>(optKey);
    if (parsedOpt) {
      opt = { ...DEFAULT_OPTIONS, ...parsedOpt };
      cachedQuizletOptionsByKey.set(optKey, opt);
    }
  }

  const recentKey = getUserScopedKeySync(RECENT_DECKS_STORAGE_KEY);
  let recent = cachedRecentDecksByKey.get(recentKey) ?? null;
  if (!recent) {
    const parsedRecent = readWebJsonSync<RecentFlashcardDeck[]>(recentKey);
    if (Array.isArray(parsedRecent)) {
      recent = parsedRecent;
      cachedRecentDecksByKey.set(recentKey, recent);
    }
  }

  const cachedLib = getCachedServerLibrarySync(libraryEndpoint);
  const hasCachedLib = Boolean(cachedLib && cachedLib.vocabularies.length > 0);
  const folders = hasCachedLib
    ? cachedLib!.folders.filter((f) => !f.deletedAt)
    : sampleLibrary.folders;
  const words = hasCachedLib
    ? cachedLib!.vocabularies.filter((v) => !v.deletedAt)
    : sampleLibrary.vocabularies;

  const validFolderId =
    srs?.folderId && folders.some((f) => f.id === srs!.folderId) ? srs.folderId : null;

  return {
    hasCachedLib,
    folders,
    words,
    srsStates: hasCachedLib ? hydrateQuizletStates(words, srs?.states ?? {}) : {},
    batchNewCount: srs?.batchNewCount ?? 0,
    currentCardId: srs?.currentCardId ?? null,
    folderId: validFolderId,
    options: opt ?? DEFAULT_OPTIONS,
    recentDecks: recent ?? [],
    adminDecks: cachedAdminDecks ?? [],
    hasAdminCache: cachedAdminDecks !== null,
  };
}

type Mode = 'flashcard' | 'quiz' | 'library';

export default function FlashcardQuizPracticeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;

  const initBootRef = useRef<ReturnType<typeof getInitialFlashcardBoot> | undefined>(undefined);
  if (initBootRef.current === undefined) {
    initBootRef.current = getInitialFlashcardBoot();
  }
  const initBoot = initBootRef.current;

  const [mode, setMode] = useState<Mode>('flashcard');
  const [showLobby, setShowLobby] = useState(true);
  const [lobbyTab, setLobbyTab] = useState<'preset' | 'mine'>('mine');
  const [adminDecks, setAdminDecks] = useState<PublicFlashcardDeckSummary[]>(() => initBoot.adminDecks);
  const [loadingAdminDecks, setLoadingAdminDecks] = useState(false);
  const [activeAdminDeck, setActiveAdminDeck] = useState<ActiveAdminDeck | null>(null);
  const [openingDeckId, setOpeningDeckId] = useState<string | null>(null);
  const [savingDeckId, setSavingDeckId] = useState<string | null>(null);
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);
  const [recentDecks, setRecentDecks] = useState<RecentFlashcardDeck[]>(() => initBoot.recentDecks);
  const [folders, setFolders] = useState<FolderDto[]>(() => initBoot.folders);
  const [words, setWords] = useState<VocabularyDto[]>(() => initBoot.words);
  const [folderId, setFolderId] = useState<string | null>(() => initBoot.folderId);
  const [syncStatus, setSyncStatus] = useState<string>(() =>
    initBoot.hasCachedLib ? `Đã nối Backend (${libraryEndpoint ?? 'local'})` : 'Đang kết nối backend…',
  );
  const [connected, setConnected] = useState<boolean>(() => initBoot.hasCachedLib);

  const librarySigRef = useRef<string>(
    initBoot.hasCachedLib ? flashcardLibrarySignature(initBoot.folders, initBoot.words) : '',
  );
  const adminDecksJsonRef = useRef<string>(
    initBoot.hasAdminCache ? JSON.stringify(initBoot.adminDecks) : '',
  );

  // Folder manager modal state
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderQuery, setFolderQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [movingFolderId, setMovingFolderId] = useState<string | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);

  // Quick add / edit / bulk import word & library pagination state
  const [addWordOpen, setAddWordOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [mnemonicMap, setMnemonicMap] = useState<
    Record<string, { radicalBreakdown: string; storyVi: string; usageTipVi: string }>
  >({});
  const [mnemonicLoading, setMnemonicLoading] = useState(false);
  const [importText, setImportText] = useState('');
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [newWord, setNewWord] = useState('');
  const [newReading, setNewReading] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newHanViet, setNewHanViet] = useState('');
  const [libQuery, setLibQuery] = useState('');
  const [libLimit, setLibLimit] = useState(40);

  // Exact Quizlet Spaced Repetition session state
  const [srsStates, setSrsStates] = useState<Record<string, QuizletCardState>>(() => initBoot.srsStates);
  const [currentCardId, setCurrentCardId] = useState<string | null>(() => initBoot.currentCardId);
  const [batchNewCount, setBatchNewCount] = useState(() => initBoot.batchNewCount);
  const [flipped, setFlipped] = useState(false);
  const [srsFeedback, setSrsFeedback] = useState<string | null>(null);

  // Quizlet Options modal state
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [options, setOptions] = useState<QuizletOptionsConfig>(() => initBoot.options);
  const [newCardsInput, setNewCardsInput] = useState(() => String(initBoot.options.newCardsPerDay));

  const srsJsonRef = useRef<string>(
    initBoot.hasCachedLib
      ? JSON.stringify({
          states: initBoot.srsStates,
          batchNewCount: initBoot.batchNewCount,
          currentCardId: initBoot.currentCardId,
          folderId: initBoot.folderId,
        })
      : '',
  );

  // Quiz state
  const [quizMode, setQuizMode] = useState<'random' | 'jp_to_vi' | 'vi_to_jp'>('random');
  const [quizShuffled, setQuizShuffled] = useState(false);
  const [quizShuffleSeed, setQuizShuffleSeed] = useState(0);
  const [quizAutoSecInput, setQuizAutoSecInput] = useState('2');
  const [quizIndex, setQuizIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [quizResult, setQuizResult] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [quizScore, setQuizScore] = useState(0);
  const [showHint, setShowHint] = useState(false);

  const persistSrsSession = useCallback(
    async (
      nextStates: Record<string, QuizletCardState>,
      nextBatch: number,
      nextCardId: string | null,
      nextFolderId: string | null,
    ) => {
      try {
        const sessionKey = await getUserScopedKey(SRS_SESSION_STORAGE_KEY);
        const payload: CachedSrsSession = {
          states: nextStates,
          batchNewCount: nextBatch,
          currentCardId: nextCardId,
          folderId: nextFolderId,
        };
        const serialized = JSON.stringify(payload);
        cachedSrsSessionByKey.set(sessionKey, payload);
        srsJsonRef.current = serialized;
        await AsyncStorage.setItem(sessionKey, serialized);
      } catch {
        // ignore storage errors
      }
    },
    [],
  );

  const fetchFromBackend = useCallback(async () => {
    const controller = new AbortController();
    if (!librarySigRef.current) {
      setSyncStatus((prev) => (prev === 'Đang tải từ backend…' ? prev : 'Đang tải từ backend…'));
    }
    let savedLocal: Record<string, QuizletCardState> = {};
    let savedBatch = 0;
    let savedCurrentId: string | null = null;
    let savedFolderId: string | null = null;
    try {
      const sessionKey = await getUserScopedKey(SRS_SESSION_STORAGE_KEY);
      const raw = await AsyncStorage.getItem(sessionKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CachedSrsSession>;
        savedLocal = parsed.states ?? {};
        savedBatch = parsed.batchNewCount ?? 0;
        savedCurrentId = parsed.currentCardId ?? null;
        savedFolderId = parsed.folderId ?? null;
        cachedSrsSessionByKey.set(sessionKey, {
          states: savedLocal,
          batchNewCount: savedBatch,
          currentCardId: savedCurrentId,
          folderId: savedFolderId,
        });
      }
    } catch {
      // ignore malformed storage
    }

    const applyLibrarySnapshot = (
      nextFolders: FolderDto[],
      nextWords: VocabularyDto[],
    ) => {
      const nextSig = flashcardLibrarySignature(nextFolders, nextWords);
      if (nextSig !== librarySigRef.current) {
        librarySigRef.current = nextSig;
        setFolders(nextFolders);
        setWords(nextWords);
      }
      const hydratedStates = hydrateQuizletStates(nextWords, savedLocal);
      const validFolder =
        savedFolderId && nextFolders.some((f) => f.id === savedFolderId) ? savedFolderId : null;
      const nextSrsJson = JSON.stringify({
        states: hydratedStates,
        batchNewCount: savedBatch,
        currentCardId: savedCurrentId,
        folderId: validFolder,
      });
      if (nextSrsJson !== srsJsonRef.current) {
        srsJsonRef.current = nextSrsJson;
        setSrsStates(hydratedStates);
        setBatchNewCount(savedBatch);
        setCurrentCardId(savedCurrentId);
        if (validFolder) {
          setFolderId(validFolder);
        }
      }
    };

    // 1) Local-First: load cached library from device storage immediately (works 100% offline)
    if (libraryEndpoint) {
      const cached = await readServerCache(libraryEndpoint).catch(() => undefined);
      if (cached && cached.vocabularies.length > 0) {
        applyLibrarySnapshot(
          cached.folders.filter((f) => !f.deletedAt),
          cached.vocabularies.filter((v) => !v.deletedAt),
        );
      }
    }

    // 2) Background sync from Backend when online
    try {
      const result = await loadLibrary(controller.signal);
      if (libraryEndpoint) {
        void saveServerCache(libraryEndpoint, result).catch(() => undefined);
      }
      applyLibrarySnapshot(
        result.folders.filter((f) => !f.deletedAt),
        result.vocabularies.filter((v) => !v.deletedAt),
      );
      setConnected((prev) => (prev ? prev : true));
      const nextMsg = `Đã nối Backend (${libraryEndpoint ?? 'local'})`;
      setSyncStatus((prev) => (prev === nextMsg ? prev : nextMsg));
    } catch {
      setConnected((prev) => (prev ? false : prev));
      const offMsg = 'Chế độ offline (dùng dữ liệu lưu trên máy)';
      setSyncStatus((prev) => (prev === offMsg ? prev : offMsg));
      const local = await readLocalWorkspace().catch(() => undefined);
      if (local && local.vocabularies.length > 0) {
        applyLibrarySnapshot(
          local.folders.filter((f) => !f.deletedAt),
          local.vocabularies.filter((v) => !v.deletedAt),
        );
      }
    }
  }, []);

  const fetchAdminDecks = useCallback(async () => {
    if (cachedAdminDecks === null) {
      setLoadingAdminDecks(true);
    }
    try {
      const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
      const res = await fetch(`${base}/flashcards/decks`);
      if (!res.ok) return;
      const data = (await res.json()) as { decks?: PublicFlashcardDeckSummary[] };
      const nextDecks = data.decks ?? [];
      cachedAdminDecks = nextDecks;
      const nextJson = JSON.stringify(nextDecks);
      if (nextJson !== adminDecksJsonRef.current) {
        adminDecksJsonRef.current = nextJson;
        setAdminDecks(nextDecks);
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingAdminDecks((prev) => (prev ? false : prev));
    }
  }, []);

  const recordRecentDeck = useCallback(
    async (entry: Omit<RecentFlashcardDeck, 'lastOpenedAt'>) => {
      const nextItem: RecentFlashcardDeck = { ...entry, lastOpenedAt: new Date().toISOString() };
      setRecentDecks((prev) => {
        const filtered = prev.filter((item) => !(item.kind === entry.kind && item.id === entry.id));
        const next = [nextItem, ...filtered].slice(0, 6);
        void getUserScopedKey(RECENT_DECKS_STORAGE_KEY)
          .then((k) => {
            cachedRecentDecksByKey.set(k, next);
            return AsyncStorage.setItem(k, JSON.stringify(next));
          })
          .catch(() => undefined);
        return next;
      });
    },
    [],
  );

  const openPersonalDeck = (targetFolderId: string | null, title: string, count: number) => {
    setActiveAdminDeck(null);
    setFolderId(targetFolderId);
    setMode('flashcard');
    setShowLobby(false);
    setFlipped(false);
    setSrsFeedback(null);
    void recordRecentDeck({
      kind: 'personal',
      id: targetFolderId ?? '__ALL__',
      title,
      count,
    });
  };

  const openAdminDeck = async (deck: PublicFlashcardDeckSummary) => {
    if (openingDeckId) return;
    setOpeningDeckId(deck.id);
    try {
      const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
      const res = await fetch(`${base}/flashcards/decks/${encodeURIComponent(deck.id)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        deck?: {
          id: string;
          title: string;
          jlptLevel: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
          cards: Array<{
            id: string;
            word: string;
            reading: string;
            meaning: string;
            sinoVietnamese: string | null;
            example: string | null;
            exampleMeaning: string | null;
            createdAt: string;
            updatedAt: string;
          }>;
        };
      };
      if (!data.deck) return;
      const mappedWords: VocabularyDto[] = data.deck.cards.map((c) => ({
        id: c.id,
        word: c.word,
        reading: c.reading || c.word,
        meaning: c.meaning,
        sinoVietnamese: c.sinoVietnamese,
        example: c.example,
        exampleMeaning: c.exampleMeaning,
        note: null,
        tags: [],
        jlptLevel: data.deck!.jlptLevel,
        srsInterval: null,
        srsRepetition: null,
        srsEaseFactor: null,
        srsNextReview: null,
        folderIds: [],
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        deletedAt: null,
      }));
      setActiveAdminDeck({
        id: data.deck.id,
        title: data.deck.title,
        jlptLevel: data.deck.jlptLevel,
        words: mappedWords,
      });
      setSrsStates((prev) => hydrateQuizletStates(mappedWords, prev));
      setMode('flashcard');
      setShowLobby(false);
      setFlipped(false);
      setSrsFeedback(null);
      void recordRecentDeck({
        kind: 'admin',
        id: data.deck.id,
        title: data.deck.title,
        jlptLevel: data.deck.jlptLevel,
        count: mappedWords.length,
      });
    } catch {
      // ignore error
    } finally {
      setOpeningDeckId(null);
    }
  };

  const saveAdminDeckToMine = async (deck: PublicFlashcardDeckSummary) => {
    if (savingDeckId) return;
    setSavingDeckId(deck.id);
    setLobbyNotice(null);
    try {
      const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
      const res = await fetch(`${base}/flashcards/decks/${encodeURIComponent(deck.id)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        deck?: {
          id: string;
          title: string;
          jlptLevel: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
          cards: Array<{
            id: string;
            word: string;
            reading: string;
            meaning: string;
            sinoVietnamese: string | null;
            example: string | null;
            exampleMeaning: string | null;
          }>;
        };
      };
      if (!data.deck) return;

      const existingFolder = folders.find(
        (f) => f.name.trim().toLowerCase() === data.deck!.title.trim().toLowerCase(),
      );
      const createdFolder = existingFolder ? null : createLocalFolder(data.deck.title.trim(), null);
      const targetFolder = existingFolder ?? createdFolder!;

      const existingWordsInFolder = new Set(
        words
          .filter((w) => w.folderIds.includes(targetFolder.id))
          .map((w) => `${w.word.trim()}|${w.meaning.trim()}`),
      );

      const newCards: VocabularyDto[] = [];
      for (const c of data.deck.cards) {
        const key = `${c.word.trim()}|${c.meaning.trim()}`;
        if (existingWordsInFolder.has(key)) continue;
        existingWordsInFolder.add(key);
        const baseCard = createLocalWord(
          {
            word: c.word,
            reading: c.reading || c.word,
            meaning: c.meaning,
            jlptLevel: data.deck.jlptLevel,
          },
          targetFolder.id,
        );
        newCards.push({
          ...baseCard,
          sinoVietnamese: c.sinoVietnamese,
          example: c.example,
          exampleMeaning: c.exampleMeaning,
        });
      }

      const nextFolders = createdFolder ? [...folders, createdFolder] : folders;
      const nextWords = [...newCards, ...words];
      setFolders(nextFolders);
      setWords(nextWords);
      setSrsStates((prev) => hydrateQuizletStates(nextWords, prev));
      await saveLocalWorkspace({ folders: nextFolders, vocabularies: nextWords }).catch(() => undefined);

      if (connected && (createdFolder || newCards.length > 0)) {
        const controller = new AbortController();
        await pushLibrary(
          {
            folders: createdFolder ? [createdFolder] : [],
            vocabularies: newCards,
          },
          controller.signal,
        ).catch(() => undefined);
      }

      setLobbyNotice(
        newCards.length > 0
          ? `Đã lưu bộ "${data.deck.title}" (${newCards.length} từ) vào Flashcard của tôi.`
          : `Bộ "${data.deck.title}" đã có sẵn trong Flashcard của tôi.`,
      );
    } catch {
      setLobbyNotice('Không thể lưu bộ thẻ lúc này. Vui lòng thử lại.');
    } finally {
      setSavingDeckId(null);
    }
  };

  useFocusEffect(
    useCallback(() => {
      void fetchFromBackend();
      void fetchAdminDecks();
      void getUserScopedKey(RECENT_DECKS_STORAGE_KEY)
        .then(async (k) => ({ key: k, raw: await AsyncStorage.getItem(k) }))
        .then(({ key, raw }) => {
          if (!raw) return;
          const parsed = JSON.parse(raw) as RecentFlashcardDeck[];
          if (Array.isArray(parsed)) {
            cachedRecentDecksByKey.set(key, parsed);
            const nextJson = JSON.stringify(parsed);
            setRecentDecks((prev) => (JSON.stringify(prev) === nextJson ? prev : parsed));
          }
        })
        .catch(() => undefined);
    }, [fetchFromBackend, fetchAdminDecks]),
  );

  useEffect(() => {
    void getUserScopedKey(SRS_OPTIONS_STORAGE_KEY)
      .then(async (optKey) => ({ optKey, raw: await AsyncStorage.getItem(optKey) }))
      .then(({ optKey, raw }) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<QuizletOptionsConfig>;
        const merged: QuizletOptionsConfig = { ...DEFAULT_OPTIONS, ...parsed };
        cachedQuizletOptionsByKey.set(optKey, merged);
        const mergedJson = JSON.stringify(merged);
        setOptions((prev) => (JSON.stringify(prev) === mergedJson ? prev : merged));
        const nextStr = String(merged.newCardsPerDay);
        setNewCardsInput((prev) => (prev === nextStr ? prev : nextStr));
      })
      .catch(() => undefined);
  }, []);

  const updateOptions = (patch: Partial<QuizletOptionsConfig>) => {
    setOptions((prev) => {
      const next = { ...prev, ...patch };
      void getUserScopedKey(SRS_OPTIONS_STORAGE_KEY)
        .then((optKey) => {
          cachedQuizletOptionsByKey.set(optKey, next);
          return AsyncStorage.setItem(optKey, JSON.stringify(next));
        })
        .catch(() => undefined);
      return next;
    });
  };

  const folderTreeRows = useMemo(() => {
    const sorted = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
    const rows = sorted.map((f) => {
      const count = words.filter((w) => w.folderIds.includes(f.id)).length;
      return { folder: f, depth: 0, count };
    });
    const q = folderQuery.trim().toLowerCase();
    return q ? rows.filter((r) => r.folder.name.toLowerCase().includes(q)) : rows;
  }, [folders, words, folderQuery]);

  const selectedFolderName = useMemo(() => {
    if (!folderId) return 'Tất cả thư mục';
    return folders.find((f) => f.id === folderId)?.name ?? 'Tất cả thư mục';
  }, [folders, folderId]);

  const activeWords = useMemo(() => {
    if (activeAdminDeck) return activeAdminDeck.words;
    if (!folderId) return words;
    return words.filter((w) => w.folderIds.includes(folderId));
  }, [activeAdminDeck, words, folderId]);

  const activeWordIds = useMemo(() => {
    const ids = activeWords.map((w) => w.id);
    const limit = Math.max(1, options.newCardsPerDay);
    let newSeen = 0;
    return ids.filter((id) => {
      const st = srsStates[id];
      if (st && st.stage !== 'new') return true;
      if (newSeen < limit) {
        newSeen += 1;
        return true;
      }
      return false;
    });
  }, [activeWords, options.newCardsPerDay, srsStates]);

  const effectiveCardId = useMemo(() => {
    if (currentCardId && activeWordIds.includes(currentCardId)) {
      const st = srsStates[currentCardId];
      if (!st || st.stage !== 'graduated') return currentCardId;
    }
    return pickNextQuizletCard(activeWordIds, srsStates, batchNewCount).nextId;
  }, [activeWordIds, currentCardId, srsStates, batchNewCount]);

  const currentCard = useMemo(
    () => (effectiveCardId ? activeWords.find((w) => w.id === effectiveCardId) : undefined),
    [activeWords, effectiveCardId],
  );
  const currentCardState = useMemo(
    () => (effectiveCardId ? (srsStates[effectiveCardId] ?? createInitialCardState(effectiveCardId)) : undefined),
    [effectiveCardId, srsStates],
  );
  const quizletOptions = useMemo(
    () => (currentCardState ? getQuizletOptions(currentCardState) : []),
    [currentCardState],
  );

  const dueReviewCount = useMemo(
    () => activeWordIds.filter((id) => srsStates[id]?.stage === 'review' || srsStates[id]?.stage === 'learning').length,
    [activeWordIds, srsStates],
  );
  const dueNewCount = useMemo(
    () => activeWordIds.filter((id) => !srsStates[id] || srsStates[id].stage === 'new').length,
    [activeWordIds, srsStates],
  );
  const reviewedCount = useMemo(
    () => activeWordIds.filter((id) => srsStates[id] && srsStates[id].stage !== 'new').length,
    [activeWordIds, srsStates],
  );
  const completedCount = useMemo(
    () => activeWordIds.filter((id) => srsStates[id]?.stage === 'graduated').length,
    [activeWordIds, srsStates],
  );
  const quizWords = useMemo(() => {
    if (!quizShuffled) return activeWords;
    const copy = [...activeWords];
    let seed = quizShuffleSeed + 1;
    for (let i = copy.length - 1; i > 0; i -= 1) {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      const j = seed % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [activeWords, quizShuffled, quizShuffleSeed]);

  const roundDone = activeWordIds.length > 0 && completedCount >= activeWordIds.length;
  const currentQuiz = quizWords[quizIndex % Math.max(quizWords.length, 1)];

  const resetRound = () => {
    const activeSet = new Set(activeWordIds);
    const nextStates: Record<string, QuizletCardState> = {};
    for (const [id, st] of Object.entries(srsStates)) {
      if (!activeSet.has(id)) nextStates[id] = st;
    }
    setSrsStates(nextStates);
    setCurrentCardId(null);
    setBatchNewCount(0);
    setFlipped(false);
    setSrsFeedback(null);
    void persistSrsSession(nextStates, 0, null, folderId);
  };

  const selectFolder = (id: string | null) => {
    setFolderId(id);
    setCurrentCardId(null);
    setBatchNewCount(0);
    setFlipped(false);
    setQuizIndex(0);
    setQuizResult('idle');
    setFolderModalOpen(false);
    void persistSrsSession(srsStates, 0, null, id);
  };

  const applyFolderAction = async (action: FolderAction) => {
    try {
      setFolderError(null);
      const writes = folderWrites({ folders, vocabularies: words }, action);
      const nextFolders = overlayPending(folders, writes.folders).filter((f) => !f.deletedAt);
      const nextWords = overlayPending(words, writes.vocabularies).filter((w) => !w.deletedAt);
      setFolders(nextFolders);
      setWords(nextWords);
      if (action.kind === 'remove' && folderId === action.id) {
        setFolderId(null);
      }
      if (connected) {
        const controller = new AbortController();
        await pushLibrary(writes, controller.signal);
      }
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Không thể cập nhật thư mục.');
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await applyFolderAction({ kind: 'create', parentId: null, name: newFolderName.trim() });
    setNewFolderName('');
  };

  const handleRenameFolder = async (id: string) => {
    if (!editingFolderName.trim()) return;
    await applyFolderAction({ kind: 'rename', id, name: editingFolderName.trim() });
    setEditingFolderId(null);
    setEditingFolderName('');
  };

  const handleDeleteFolder = async (id: string) => {
    const preview = deletionPreview({ folders, vocabularies: words }, id);
    await applyFolderAction({ kind: 'remove', id, signature: preview.signature });
  };

  const handleMoveFolder = async (targetParentId: string | null) => {
    if (!movingFolderId || movingFolderId === targetParentId) {
      setMovingFolderId(null);
      return;
    }
    await applyFolderAction({ kind: 'move', id: movingFolderId, parentId: targetParentId });
    setMovingFolderId(null);
  };

  const handleAddWord = async () => {
    if (!newWord.trim() || !newMeaning.trim()) return;
    if (editingWordId) {
      const existing = words.find((w) => w.id === editingWordId);
      if (existing) {
        const updated: VocabularyDto = {
          ...existing,
          word: newWord.trim(),
          reading: newReading.trim() || newWord.trim(),
          meaning: newMeaning.trim(),
          sinoVietnamese: newHanViet.trim() || null,
          updatedAt: new Date(Math.max(Date.now(), Date.parse(existing.updatedAt) + 1)).toISOString(),
        };
        setWords((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
        if (connected) {
          const controller = new AbortController();
          void pushLibrary({ folders: [], vocabularies: [updated] }, controller.signal).catch(() => undefined);
        }
      }
      setEditingWordId(null);
    } else {
      const created: VocabularyDto = {
        ...createLocalWord(
          {
            word: newWord.trim(),
            reading: newReading.trim() || newWord.trim(),
            meaning: newMeaning.trim(),
            jlptLevel: 'N3',
          },
          folderId,
        ),
        sinoVietnamese: newHanViet.trim() || null,
      };
      setWords((prev) => [created, ...prev]);
      if (connected) {
        const controller = new AbortController();
        void pushLibrary({ folders: [], vocabularies: [created] }, controller.signal).catch(() => undefined);
      }
    }
    setNewWord('');
    setNewReading('');
    setNewMeaning('');
    setNewHanViet('');
    setAddWordOpen(false);
  };

  const handleDeleteWord = (item: VocabularyDto) => {
    const now = new Date(Math.max(Date.now(), Date.parse(item.updatedAt) + 1)).toISOString();
    const deleted: VocabularyDto = { ...item, updatedAt: now, deletedAt: now };
    setWords((prev) => prev.filter((w) => w.id !== item.id));
    if (connected) {
      const controller = new AbortController();
      void pushLibrary({ folders: [], vocabularies: [deleted] }, controller.signal).catch(() => undefined);
    }
  };

  const SAMPLE_CSV =
    'word,reading,meaning,sinoVietnamese,jlptLevel,example,exampleMeaning\n' +
    '就職,しゅうしょく,"xin được việc, đi làm",TỰU CHỨC,N3,卒業したら、日本の会社に就職したいです。,Sau khi tốt nghiệp tôi muốn xin việc ở công ty Nhật.\n' +
    '正確な,せいかくな,chính xác,CHÍNH XÁC,N3,正確な情報を伝えてください。,Hãy truyền đạt thông tin chính xác.';

  const handleDownloadSampleCsv = () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob(['\uFEFF' + SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kanji_nest_template.csv';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    setImportText(SAMPLE_CSV);
  };

  const handlePickImportFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/plain', 'text/tab-separated-values', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (Platform.OS === 'web') {
        const resp = await fetch(asset.uri);
        const text = await resp.text();
        setImportText(text);
      } else {
        const text = await FileSystem.readAsStringAsync(asset.uri);
        setImportText(text);
      }
    } catch {
      // ignore picker cancel/error
    }
  };

  const handleBulkImport = () => {
    if (!importText.trim()) return;
    const rows = parseCsv(importText).filter((r) => r.some((cell) => cell.trim().length > 0));
    if (rows.length === 0) return;

    const first = rows[0].map((c) => c.trim().toLowerCase());
    const hasHeader = first.includes('word') || first.includes('meaning') || first.includes('từ');
    const dataRows = hasHeader ? rows.slice(1) : rows;

    const createdList: VocabularyDto[] = [];
    for (const cols of dataRows) {
      const word = (cols[0] ?? '').trim();
      const reading = (cols.length >= 3 ? cols[1] : cols[0])?.trim() ?? '';
      const meaning = (cols.length >= 3 ? cols[2] : cols[1])?.trim() ?? '';
      const sinoVietnamese = (cols[3] ?? '').trim() || null;
      const rawLevel = (cols[4] ?? '').trim().toUpperCase();
      const jlptLevel = (['N1', 'N2', 'N3', 'N4', 'N5'].includes(rawLevel) ? rawLevel : 'N3') as VocabularyDto['jlptLevel'];
      const example = (cols[5] ?? '').trim() || null;
      const exampleMeaning = (cols[6] ?? '').trim() || null;
      if (!word || !meaning) continue;
      createdList.push({
        ...createLocalWord({ word, reading, meaning, jlptLevel: jlptLevel ?? 'N3' }, folderId),
        sinoVietnamese,
        example,
        exampleMeaning,
      });
    }
    if (createdList.length === 0) return;
    setWords((prev) => [...createdList, ...prev]);
    setImportText('');
    setImportOpen(false);
    if (connected) {
      const controller = new AbortController();
      void pushLibrary({ folders: [], vocabularies: createdList }, controller.signal).catch(() => undefined);
    }
  };

  const handleImportAiCards = (aiCards: AiExtractedCard[]) => {
    const targetFolderId = folderId;
    const createdList: VocabularyDto[] = aiCards
      .filter((c) => c.word.trim() && c.meaning.trim())
      .map((c) => {
        const lvl = (['N1', 'N2', 'N3', 'N4', 'N5'].includes(c.jlptLevel)
          ? c.jlptLevel
          : 'N3') as VocabularyDto['jlptLevel'];
        return {
          ...createLocalWord({ word: c.word, reading: c.reading, meaning: c.meaning, jlptLevel: lvl }, targetFolderId),
          sinoVietnamese: c.sinoVietnamese || null,
          example: c.example || null,
          exampleMeaning: c.exampleMeaning || null,
        };
      });
    if (createdList.length === 0) return;
    setWords((prev) => [...createdList, ...prev]);
    if (connected) {
      const controller = new AbortController();
      void pushLibrary({ folders: [], vocabularies: createdList }, controller.signal).catch(() => undefined);
    }
  };

  const handleFetchMnemonic = async (card: VocabularyDto) => {
    if (mnemonicMap[card.id] || mnemonicLoading) return;
    setMnemonicLoading(true);
    try {
      const base = (libraryEndpoint || 'http://localhost:3000/api').replace(/\/+$/, '');
      const res = await fetch(`${base}/ai/flashcards/mnemonic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: card.word,
          reading: card.reading,
          meaning: card.meaning,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        radicalBreakdown?: string;
        storyVi?: string;
        usageTipVi?: string;
      };
      setMnemonicMap((prev) => ({
        ...prev,
        [card.id]: {
          radicalBreakdown: data.radicalBreakdown ?? '',
          storyVi: data.storyVi ?? '',
          usageTipVi: data.usageTipVi ?? '',
        },
      }));
    } catch {
      // ignore transient AI failure
    } finally {
      setMnemonicLoading(false);
    }
  };

  const speak = (text: string) => {
    void speakJapanese(text);
  };

  useEffect(() => {
    if (mode !== 'flashcard' || !options.autoTts || !currentCard) return;
    if (options.frontSide === 'japanese') {
      speak(currentCard.reading || currentCard.word);
    }
  }, [mode, options.autoTts, options.frontSide, currentCard]);

  const handleRate = (rating: QuizletRating) => {
    if (!currentCard || !currentCardState) return;
    recordMeaningfulStudyAction(`flashcard_rate_${rating}`);
    const nowMs = Date.now();
    const { next, graduatedDays, feedback } = applyQuizletRating(currentCardState, rating, nowMs);
    const nextStates = { ...srsStates, [currentCard.id]: next };
    const nextBatch = currentCardState.stage === 'new' ? batchNewCount + 1 : batchNewCount;
    const picked = pickNextQuizletCard(activeWordIds, nextStates, nextBatch, currentCard.id);

    const finalBatch = picked.resetBatch ? 0 : nextBatch;
    setSrsStates(nextStates);
    setBatchNewCount(finalBatch);
    setCurrentCardId(picked.nextId);
    setFlipped(false);
    setSrsFeedback(feedback);
    void persistSrsSession(nextStates, finalBatch, picked.nextId, folderId);

    // Persist graduated/learning SRS state to backend / local workspace only for personal decks
    if (!activeAdminDeck) {
      const intervalDays = graduatedDays ?? 0;
      const nextReviewDate = new Date(nowMs + Math.max(intervalDays, 1) * 86_400_000);
      const updatedCard: VocabularyDto = {
        ...currentCard,
        updatedAt: new Date(nowMs).toISOString(),
        srsInterval: intervalDays || currentCard.srsInterval,
        srsRepetition: graduatedDays ? (currentCard.srsRepetition ?? 0) + 1 : 0,
        srsEaseFactor: currentCard.srsEaseFactor,
        srsNextReview: nextReviewDate.toISOString(),
      };
      setWords((prev) => prev.map((w) => (w.id === updatedCard.id ? updatedCard : w)));
      if (connected) {
        const controller = new AbortController();
        void pushLibrary({ folders: [], vocabularies: [updatedCard] }, controller.signal).catch(() => undefined);
      } else {
        void readLocalWorkspace()
          .then((local) =>
            saveLocalWorkspace({
              ...local,
              vocabularies: [...local.vocabularies.filter((w) => w.id !== updatedCard.id), updatedCard],
            }),
          )
          .catch(() => undefined);
      }
    }
  };

  const currentQuizDirection: 'jp_to_vi' | 'vi_to_jp' =
    quizMode === 'random' ? (quizIndex % 2 === 0 ? 'jp_to_vi' : 'vi_to_jp') : quizMode;

  const handleCheckQuiz = () => {
    if (!currentQuiz || !answer.trim()) return;
    recordMeaningfulStudyAction('quiz_check');
    const normalized = answer.trim().toLowerCase();
    const targets =
      currentQuizDirection === 'jp_to_vi'
        ? [currentQuiz.meaning, currentQuiz.reading]
        : [currentQuiz.word, currentQuiz.reading];
    const valid = targets
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .map((s) => s.trim().toLowerCase());
    const ok = valid.some((v) => v === normalized || v.includes(normalized));
    setQuizResult(ok ? 'correct' : 'wrong');
    if (ok) setQuizScore((s) => s + 1);
  };

  const handleNextQuiz = useCallback(() => {
    setAnswer('');
    setQuizResult('idle');
    setShowHint(false);
    setQuizIndex((i) => (i + 1) % Math.max(quizWords.length, 1));
  }, [quizWords.length]);

  const handleResetQuiz = () => {
    setQuizIndex(0);
    setQuizScore(0);
    setAnswer('');
    setQuizResult('idle');
    setShowHint(false);
    if (quizShuffled) setQuizShuffleSeed((s) => s + 1);
  };

  useEffect(() => {
    if (mode !== 'quiz' || quizResult === 'idle') return;
    const sec = Number(quizAutoSecInput);
    if (!Number.isFinite(sec) || sec <= 0) return;
    const timer = setTimeout(() => {
      handleNextQuiz();
    }, sec * 1000);
    return () => clearTimeout(timer);
  }, [mode, quizResult, quizAutoSecInput, handleNextQuiz]);

  // Web keyboard shortcuts (ported from frontend/src/features/flashcard & quiz keymaps)
  const keyStateRef = useRef({
    mode,
    hasModal: folderModalOpen || optionsOpen || importOpen || aiModalOpen,
    currentCard,
    currentQuiz,
    quizResult,
    answer,
    handleRate,
    handleCheckQuiz,
    handleNextQuiz,
  });
  keyStateRef.current = {
    mode,
    hasModal: folderModalOpen || optionsOpen || importOpen || aiModalOpen,
    currentCard,
    currentQuiz,
    quizResult,
    answer,
    handleRate,
    handleCheckQuiz,
    handleNextQuiz,
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const st = keyStateRef.current;
      if (st.hasModal || event.ctrlKey || event.altKey || event.metaKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const isTyping =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);

      if (st.mode === 'flashcard') {
        if (isTyping || !st.currentCard) return;
        if (event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space') {
          if (tag === 'BUTTON') return;
          event.preventDefault();
          setFlipped((v) => !v);
          return;
        }
        if (event.key === 'r' || event.key === 'R' || event.code === 'KeyR') {
          event.preventDefault();
          void speakJapanese(st.currentCard.reading || st.currentCard.word);
          return;
        }
        const ratingMap: Record<string, QuizletRating> = {
          '1': 'repeat',
          '2': 'hard',
          '3': 'okay',
          '4': 'easy',
          Digit1: 'repeat',
          Digit2: 'hard',
          Digit3: 'okay',
          Digit4: 'easy',
        };
        const rating = ratingMap[event.key] ?? ratingMap[event.code];
        if (rating) {
          event.preventDefault();
          st.handleRate(rating);
        }
        return;
      }

      if (st.mode === 'quiz' && st.currentQuiz) {
        if (event.isComposing) return;
        if (event.key === 'Enter') {
          if (st.quizResult !== 'idle') {
            event.preventDefault();
            st.handleNextQuiz();
          } else if (!isTyping && st.answer.trim()) {
            event.preventDefault();
            st.handleCheckQuiz();
          }
          return;
        }
        if (event.key === 'Shift') {
          setShowHint((v) => !v);
          return;
        }
        if (!isTyping && (event.key === 'r' || event.key === 'R' || event.code === 'KeyR')) {
          event.preventDefault();
          void speakJapanese(st.currentQuiz.reading || st.currentQuiz.word);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <AppShell>
      <TopHeader
        mode="subpage"
        title={showLobby ? 'Flashcard & Quiz' : activeAdminDeck ? activeAdminDeck.title : selectedFolderName}
        subtitle={
          showLobby
            ? 'Chọn bộ từ vựng để bắt đầu ôn tập'
            : activeAdminDeck
              ? `Bộ có sẵn · ${activeAdminDeck.jlptLevel} · ${activeAdminDeck.words.length} từ`
              : `${activeWords.length} từ vựng cá nhân`
        }
        onBack={() => {
          if (showLobby) {
            router.replace('/practice');
          } else {
            setShowLobby(true);
          }
        }}
        rightSlot={
          showLobby ? undefined : (
            <View style={styles.headerRight}>
              <Pressable style={styles.ttsBtn} onPress={() => setOptionsOpen(true)} accessibilityLabel="Cài đặt">
                <Text style={styles.ttsText}>{isCompact ? '⚙' : '⚙ Cài đặt'}</Text>
              </Pressable>
              <Pressable style={styles.ttsBtn} onPress={() => void fetchFromBackend()} accessibilityLabel="Đồng bộ">
                <Text style={styles.ttsText}>{isCompact ? '↻' : '↻ Đồng bộ'}</Text>
              </Pressable>
            </View>
          )
        }
      />

      {/* Quizlet-style Options Modal */}
      <Modal visible={optionsOpen} transparent animationType="fade" onRequestClose={() => setOptionsOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Cài đặt học</Text>
              <Pressable onPress={() => setOptionsOpen(false)}>
                <Text style={styles.modalClose}>Đóng</Text>
              </Pressable>
            </View>

            <View style={styles.optionRow}>
              <View style={styles.optionInfo}>
                <Text style={styles.optionLabel}>Chế độ ôn thẻ</Text>
                <Text style={styles.optionDesc}>Chọn lặp lại ngắt quãng 4 mức hoặc cơ bản 2 nút</Text>
              </View>
              <Pressable
                style={styles.smallPill}
                onPress={() =>
                  updateOptions({ sortingMode: options.sortingMode === 'srs' ? 'basic' : 'srs' })
                }
              >
                <Text style={styles.smallPillText}>
                  {options.sortingMode === 'srs' ? 'Spaced repetition ▾' : 'Cơ bản (2 nút) ▾'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.optionRow}>
              <View style={styles.optionInfo}>
                <Text style={styles.optionLabel}>Số thẻ mới mỗi ngày</Text>
                <Text style={styles.optionDesc}>Thêm nhiều thẻ hơn sẽ làm các phiên ôn sau dài hơn.</Text>
              </View>
              <TextInput
                value={newCardsInput}
                onChangeText={(val) => {
                  const digits = val.replace(/[^0-9]/g, '');
                  setNewCardsInput(digits);
                  const n = Number(digits);
                  if (n > 0) updateOptions({ newCardsPerDay: n });
                }}
                keyboardType="numeric"
                style={styles.numInput}
              />
            </View>

            <View style={styles.optionRow}>
              <View style={styles.optionInfo}>
                <Text style={styles.optionLabel}>Tự động phát âm</Text>
                <Text style={styles.optionDesc}>Tự đọc tiếng Nhật khi hiện thẻ mới</Text>
              </View>
              <Switch
                value={options.autoTts}
                onValueChange={(v) => updateOptions({ autoTts: v })}
                trackColor={{ false: nihongoTheme.colors.trackNeutral, true: nihongoTheme.colors.accent }}
              />
            </View>

            <View style={styles.optionRow}>
              <View style={styles.optionInfo}>
                <Text style={styles.optionLabel}>Mặt trước thẻ</Text>
                <Text style={styles.optionDesc}>Chọn ngôn ngữ hiển thị ở mặt trước thẻ</Text>
              </View>
              <Pressable
                style={styles.smallPill}
                onPress={() =>
                  updateOptions({
                    frontSide: options.frontSide === 'japanese' ? 'vietnamese' : 'japanese',
                  })
                }
              >
                <Text style={styles.smallPillText}>
                  {options.frontSide === 'japanese' ? 'Tiếng Nhật ▾' : 'Tiếng Việt ▾'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.optionFooter}>
              <Pressable
                onPress={() => {
                  resetRound();
                  setOptionsOpen(false);
                }}
              >
                <Text style={styles.resetDangerText}>Đặt lại tiến trình SRS</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {showLobby ? (
        <View style={styles.lobbyRoot}>
          {/* 1. Flashcard gần đây */}
          {recentDecks.length > 0 ? (
            <View style={styles.lobbySection}>
              <Text style={styles.lobbySectionTitle}>Flashcard gần đây</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentRow}
              >
                {recentDecks.map((item) => (
                  <Pressable
                    key={`${item.kind}-${item.id}`}
                    style={styles.recentCard}
                    onPress={() => {
                      if (item.kind === 'personal') {
                        const fid = item.id === '__ALL__' ? null : item.id;
                        const cnt =
                          fid === null
                            ? words.length
                            : words.filter((w) => w.folderIds.includes(fid)).length;
                        openPersonalDeck(fid, item.title, cnt);
                      } else {
                        const found = adminDecks.find((d) => d.id === item.id);
                        if (found) {
                          void openAdminDeck(found);
                        } else {
                          void openAdminDeck({
                            id: item.id,
                            title: item.title,
                            description: '',
                            jlptLevel: (item.jlptLevel as PublicFlashcardDeckSummary['jlptLevel']) ?? 'N3',
                            cardCount: item.count,
                          });
                        }
                      }
                    }}
                  >
                    <View style={styles.deckCardTop}>
                      <View
                        style={[
                          styles.deckSourceBadge,
                          item.kind === 'admin' ? styles.deckSourceAdmin : styles.deckSourceMine,
                        ]}
                      >
                        <Text
                          style={[
                            styles.deckSourceText,
                            item.kind === 'admin' ? styles.deckSourceAdminText : styles.deckSourceMineText,
                          ]}
                        >
                          {item.kind === 'admin' ? item.jlptLevel ?? 'Có sẵn' : 'Của tôi'}
                        </Text>
                      </View>
                      <Text style={styles.deckCountPill}>{item.count} từ</Text>
                    </View>
                    <Text style={styles.deckCardTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* 2. Pill Switcher: Flashcard của tôi | Flashcard có sẵn + Quản lý thư mục */}
          <View style={styles.lobbySwitcherRow}>
            <View style={styles.lobbySwitchPills}>
              <Pressable
                style={[styles.lobbyPillBtn, lobbyTab === 'mine' && styles.lobbyPillBtnActive]}
                onPress={() => setLobbyTab('mine')}
              >
                <Text style={[styles.lobbyPillText, lobbyTab === 'mine' && styles.lobbyPillTextActive]}>
                  Flashcard của tôi
                </Text>
              </Pressable>

              <Pressable
                style={[styles.lobbyPillBtn, lobbyTab === 'preset' && styles.lobbyPillBtnActive]}
                onPress={() => setLobbyTab('preset')}
              >
                <Text style={[styles.lobbyPillText, lobbyTab === 'preset' && styles.lobbyPillTextActive]}>
                  Flashcard có sẵn
                </Text>
              </Pressable>
            </View>

            <Pressable style={styles.manageFolderBtn} onPress={() => setFolderModalOpen(true)}>
              <FolderIcon size={14} color={nihongoTheme.colors.accentHover} />
              <Text style={styles.manageFolderText}>Quản lý thư mục</Text>
            </Pressable>
          </View>

          {lobbyNotice ? (
            <View style={styles.lobbyNoticeBanner}>
              <Text style={styles.lobbyNoticeText}>✓ {lobbyNotice}</Text>
            </View>
          ) : null}

          {/* 3A. Tab Flashcard có sẵn (Admin tạo — có nút Lưu về của tôi) */}
          {lobbyTab === 'preset' ? (
            <View style={styles.lobbySection}>
              {loadingAdminDecks && adminDecks.length === 0 ? (
                <View style={styles.lobbyEmptyCard}>
                  <Text style={styles.deckCardDesc}>Đang tải danh sách bộ thẻ có sẵn...</Text>
                </View>
              ) : adminDecks.length === 0 ? (
                <View style={styles.lobbyEmptyCard}>
                  <Text style={styles.deckCardDesc}>Chưa có bộ Flashcard có sẵn nào từ quản trị viên.</Text>
                </View>
              ) : (
                <View style={styles.deckGrid}>
                  {adminDecks.map((deck) => {
                    const alreadySaved = folders.some(
                      (f) => f.name.trim().toLowerCase() === deck.title.trim().toLowerCase(),
                    );
                    const isSavingThis = savingDeckId === deck.id;
                    return (
                      <Pressable
                        key={deck.id}
                        style={[styles.deckCard, !isCompact && styles.deckCardWide]}
                        disabled={openingDeckId === deck.id}
                        onPress={() => void openAdminDeck(deck)}
                      >
                        <View style={styles.deckCardTop}>
                          <View style={[styles.deckSourceBadge, styles.deckSourceAdmin]}>
                            <Text style={[styles.deckSourceText, styles.deckSourceAdminText]}>
                              {deck.jlptLevel}
                            </Text>
                          </View>
                          <Text style={styles.deckCountPill}>
                            {openingDeckId === deck.id ? 'Đang mở...' : `${deck.cardCount} từ`}
                          </Text>
                        </View>

                        <Text style={styles.deckCardTitle} numberOfLines={2}>
                          {deck.title}
                        </Text>
                        {deck.description ? (
                          <Text style={styles.deckCardDesc} numberOfLines={2}>
                            {deck.description}
                          </Text>
                        ) : null}

                        <View style={styles.deckActionRow}>
                          <Text style={styles.studyHintText}>Bấm để học ngay →</Text>
                          <Pressable
                            style={[
                              styles.saveDeckBtn,
                              alreadySaved && styles.saveDeckBtnSaved,
                              isSavingThis && { opacity: 0.6 },
                            ]}
                            disabled={isSavingThis}
                            onPress={(e) => {
                              e.stopPropagation();
                              void saveAdminDeckToMine(deck);
                            }}
                          >
                            <Text style={[styles.saveDeckBtnText, alreadySaved && styles.saveDeckBtnSavedText]}>
                              {isSavingThis ? 'Đang lưu...' : alreadySaved ? '✓ Đã lưu' : '+ Lưu về của tôi'}
                            </Text>
                          </Pressable>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          ) : (
            /* 3B. Tab Flashcard của tôi */
            <View style={styles.lobbySection}>
              <View style={styles.deckGrid}>
                <Pressable
                  style={[styles.deckCard, !isCompact && styles.deckCardWide]}
                  onPress={() => openPersonalDeck(null, 'Tất cả từ của tôi', words.length)}
                >
                  <View style={styles.deckCardTop}>
                    <View style={[styles.deckSourceBadge, styles.deckSourceMine]}>
                      <Text style={[styles.deckSourceText, styles.deckSourceMineText]}>Tất cả</Text>
                    </View>
                    <Text style={styles.deckCountPill}>{words.length} từ</Text>
                  </View>
                  <Text style={styles.deckCardTitle}>Tất cả từ của tôi</Text>
                  <Text style={styles.deckCardDesc}>Ôn tập toàn bộ kho từ vựng cá nhân của bạn</Text>
                </Pressable>

                {folderTreeRows.map(({ folder, count }) => (
                  <Pressable
                    key={folder.id}
                    style={[styles.deckCard, !isCompact && styles.deckCardWide]}
                    onPress={() => openPersonalDeck(folder.id, folder.name, count)}
                  >
                    <View style={styles.deckCardTop}>
                      <View style={styles.folderIconChip}>
                        <FolderIcon size={14} color={nihongoTheme.colors.accentHover} />
                      </View>
                      <Text style={styles.deckCountPill}>{count} từ</Text>
                    </View>
                    <Text style={styles.deckCardTitle} numberOfLines={2}>
                      {folder.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <>
          {/* Mode Switcher */}
          <View style={styles.tabsRow}>
            {(
              [
                ['flashcard', 'Flashcard'],
                ['quiz', 'Quiz gõ từ'],
                ['library', 'Thư viện từ'],
              ] as const
            ).map(([key, label]) => {
              const active = mode === key;
              return (
                <Pressable key={key} style={[styles.tabPill, active && styles.tabPillActive]} onPress={() => setMode(key)}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

      {/* MODE 1: EXACT QUIZLET SPACED REPETITION */}
      {mode === 'flashcard' ? (
        <View style={styles.section}>
          {/* Compact Today's SRS Plan + 3-Layer Segmented Progress Bar */}
          <View style={styles.srsProgressWrap}>
            <View style={styles.srsHeaderRow}>
              <Text style={styles.progressFraction}>
                {completedCount} / {activeWordIds.length} hoàn thành
              </Text>
              <View style={styles.quizletPills}>
                <View style={styles.reviewPill}>
                  <Text style={styles.reviewPillText}>Cần ôn: {dueReviewCount}</Text>
                </View>
                <View style={styles.learningBadge}>
                  <Text style={styles.learningBadgeText}>Thẻ mới: {dueNewCount}</Text>
                </View>
                <View style={styles.knownBadge}>
                  <Text style={styles.knownBadgeText}>Đã xong: {completedCount}</Text>
                </View>
              </View>
            </View>
            <View style={styles.segmentedTrack}>
              <View
                style={[
                  styles.segmentedReviewed,
                  { width: `${activeWordIds.length ? (reviewedCount / activeWordIds.length) * 100 : 0}%` },
                ]}
              />
              <View
                style={[
                  styles.segmentedCompleted,
                  { width: `${activeWordIds.length ? (completedCount / activeWordIds.length) * 100 : 0}%` },
                ]}
              />
            </View>
          </View>

          {roundDone ? (
            <View style={styles.card}>
              <Text style={styles.summaryTitle}>Hoàn thành phiên SRS!</Text>
              <Text style={styles.summaryDesc}>
                Bạn đã hoàn thành toàn bộ {completedCount} / {activeWordIds.length} thẻ trong thư mục này.
              </Text>
              <View style={styles.quizActions}>
                <Pressable style={styles.primaryBtn} onPress={resetRound}>
                  <Text style={styles.primaryBtnText}>Học lại từ đầu</Text>
                </Pressable>
              </View>
            </View>
          ) : currentCard && currentCardState ? (
            <>
              <Pressable
                style={styles.flashcard}
                onPress={() => {
                  recordMeaningfulStudyAction('flashcard_flip');
                  setFlipped((v) => !v);
                }}
              >
                <View pointerEvents="none" style={styles.catFrameOverlay}>
                  <CatFrame color={nihongoTheme.colors.borderStrong} />
                </View>

                <View style={styles.cardTopRow}>
                  <View style={styles.cardTopLeft}>
                    <Text style={styles.flipTag}>⇄ BẤM ĐỂ LẬT</Text>
                    {currentCardState.stage === 'new' ? (
                      <View style={styles.newPill}>
                        <Text style={styles.newPillText}>New</Text>
                      </View>
                    ) : currentCardState.stage === 'review' ? (
                      <View style={styles.reviewPill}>
                        <Text style={styles.reviewPillText}>Review</Text>
                      </View>
                    ) : (
                      <View style={styles.learningBadge}>
                        <Text style={styles.learningBadgeText}>Đang ôn</Text>
                      </View>
                    )}
                  </View>
                  <Pressable style={[styles.ttsBtn, styles.iconPillBtn]} onPress={() => speak(currentCard.reading || currentCard.word)}>
                    <VolumeIcon size={14} color={nihongoTheme.colors.accentHover} />
                    <Text style={styles.ttsText}>Nghe</Text>
                  </Pressable>
                </View>

                <View style={styles.cardCenter}>
                  {flipped ? (
                    <View style={styles.backBox}>
                      <View style={styles.readingRow}>
                        <Text style={styles.readingText}>
                          {options.frontSide === 'japanese' ? currentCard.reading : currentCard.word}
                        </Text>
                      </View>
                      <Text style={styles.meaningLarge}>
                        {options.frontSide === 'japanese' ? currentCard.meaning : currentCard.reading}
                      </Text>
                      {currentCard.sinoVietnamese ? (
                        <Text style={styles.hanVietText}>{currentCard.sinoVietnamese}</Text>
                      ) : null}
                      {currentCard.example ? (
                        <View style={styles.exampleBox}>
                          <Text style={styles.exampleLabel}>VÍ DỤ</Text>
                          <Text style={styles.exampleJp}>{currentCard.example}</Text>
                          {currentCard.exampleMeaning ? (
                            <Text style={styles.exampleVi}>{currentCard.exampleMeaning}</Text>
                          ) : null}
                        </View>
                      ) : null}
                      {mnemonicMap[currentCard.id] ? (
                        <View style={styles.exampleBox}>
                          <Text style={styles.exampleLabel}>MẸO NHỚ KANJI (AI)</Text>
                          {mnemonicMap[currentCard.id]!.radicalBreakdown ? (
                            <Text style={styles.exampleJp}>{mnemonicMap[currentCard.id]!.radicalBreakdown}</Text>
                          ) : null}
                          <Text style={styles.exampleVi}>{mnemonicMap[currentCard.id]!.storyVi}</Text>
                          {mnemonicMap[currentCard.id]!.usageTipVi ? (
                            <Text style={styles.exampleVi}>{mnemonicMap[currentCard.id]!.usageTipVi}</Text>
                          ) : null}
                        </View>
                      ) : (
                        <Pressable
                          style={[styles.modeToggle, { marginTop: 8 }]}
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleFetchMnemonic(currentCard);
                          }}
                        >
                          <Text style={styles.modeToggleText}>
                            {mnemonicLoading ? 'Đang tạo mẹo nhớ AI...' : 'Mẹo nhớ Kanji (AI)'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    <Text style={styles.kanjiLarge}>
                      {options.frontSide === 'japanese' ? currentCard.word : currentCard.meaning}
                    </Text>
                  )}
                </View>

                <View style={styles.cardSpacer} />
              </Pressable>

              {options.sortingMode === 'basic' ? (
                <View style={styles.quizletActions}>
                  <Pressable style={styles.stillLearningBtn} onPress={() => handleRate('repeat')}>
                    <Text style={styles.stillLearningText}>✕ Đang học</Text>
                  </Pressable>
                  <Pressable style={styles.knowBtn} onPress={() => handleRate('easy')}>
                    <Text style={styles.knowText}>✓ Đã biết</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.ratingRow}>
                  {quizletOptions.map((opt) => (
                    <Pressable key={opt.rating} style={styles.ratingBtn} onPress={() => handleRate(opt.rating)}>
                      <Text style={styles.ratingLabel}>{opt.label}</Text>
                      <Text style={styles.ratingHint}>{opt.intervalLabel}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          ) : (
            <View style={styles.card}>
              <Text style={styles.summaryDesc}>Thư mục này chưa có từ vựng nào.</Text>
            </View>
          )}
        </View>
      ) : null}

      {/* MODE 2: TYPING QUIZ (3 modes + Sino-Vietnamese hint + CatFrame style) */}
      {mode === 'quiz' && currentQuiz ? (
        <View style={styles.section}>
          <View style={[styles.quizCatCard, isCompact && styles.quizCatCardCompact]}>
            <View pointerEvents="none" style={styles.catFrameOverlay}>
              <CatFrame color={nihongoTheme.colors.borderStrong} />
            </View>

            <View style={styles.quizTopBar}>
              <View style={styles.quizModeRow}>
                {(
                  [
                    ['random', 'Ngẫu nhiên'],
                    ['jp_to_vi', isCompact ? 'Nhật → Việt' : 'Dạng 1 (Nhật → Việt)'],
                    ['vi_to_jp', isCompact ? 'Việt → Nhật' : 'Dạng 2 (Việt → Nhật)'],
                  ] as const
                ).map(([key, label]) => {
                  const active = quizMode === key;
                  return (
                    <Pressable
                      key={key}
                      style={[styles.quizModeChip, active && styles.quizModeChipActive]}
                      onPress={() => {
                        setQuizMode(key);
                        setQuizResult('idle');
                        setAnswer('');
                        setShowHint(false);
                      }}
                    >
                      <Text style={[styles.quizModeText, active && styles.quizModeTextActive]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.quizToolsRow}>
                <Pressable
                  style={[styles.toolIconBtn, quizShuffled && styles.toolIconBtnActive]}
                  onPress={() => {
                    setQuizShuffled((v) => !v);
                    setQuizShuffleSeed((s) => s + 1);
                    setQuizIndex(0);
                    setQuizResult('idle');
                    setAnswer('');
                  }}
                  accessibilityLabel="Xáo trộn câu hỏi"
                >
                  <ShuffleIcon size={16} color={quizShuffled ? nihongoTheme.colors.accentHover : nihongoTheme.colors.textSecondary} />
                </Pressable>
                <Pressable
                  style={styles.toolIconBtn}
                  onPress={handleResetQuiz}
                  accessibilityLabel="Reset Quiz"
                >
                  <ResetIcon size={16} color={nihongoTheme.colors.textSecondary} />
                </Pressable>
                <View style={styles.timerBox}>
                  <ClockIcon size={15} color={nihongoTheme.colors.textMuted} />
                  <TextInput
                    value={quizAutoSecInput}
                    onChangeText={(val) => setQuizAutoSecInput(val.replace(/[^0-9]/g, '').slice(0, 2))}
                    keyboardType="numeric"
                    style={styles.timerInput}
                    accessibilityLabel="Số giây tự chuyển câu"
                  />
                  <Text style={styles.timerUnit}>s</Text>
                </View>
              </View>
            </View>

            <View style={styles.cardTopRow}>
              <Text style={styles.progressText}>
                Câu {(quizIndex % activeWords.length) + 1}/{activeWords.length} · {quizScore}đ
              </Text>
              <View style={styles.headerRight}>
                <Pressable style={styles.iconPillBtn} onPress={() => setShowHint((v) => !v)}>
                  <BulbIcon size={14} color={nihongoTheme.colors.accentHover} />
                  <Text style={styles.ttsText}>{isCompact ? 'Gợi ý' : 'Gợi ý Hán Việt'}</Text>
                </Pressable>
                {currentQuizDirection === 'jp_to_vi' || quizResult !== 'idle' ? (
                  <Pressable style={styles.iconPillBtn} onPress={() => speak(currentQuiz.reading || currentQuiz.word)}>
                    <VolumeIcon size={14} color={nihongoTheme.colors.accentHover} />
                    {!isCompact ? <Text style={styles.ttsText}>Nghe</Text> : null}
                  </Pressable>
                ) : null}
              </View>
            </View>

            <Text style={styles.kanjiLarge}>
              {currentQuizDirection === 'jp_to_vi' ? currentQuiz.word : currentQuiz.meaning}
            </Text>

            <View style={styles.hintSlot}>
              {showHint ? (
                <View style={styles.hintBox}>
                  <BulbIcon size={14} color={nihongoTheme.colors.accentHover} />
                  <Text style={styles.hintText} numberOfLines={1}>
                    Âm Hán Việt:{' '}
                    {currentQuiz.sinoVietnamese
                      ? currentQuiz.sinoVietnamese
                      : currentQuiz.reading
                        ? `(Không có · Gợi ý chữ đầu: ${currentQuiz.reading.slice(0, 2)}…)`
                        : 'Chưa có gợi ý'}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Answer feedback directly under the question inside the CatFrame card */}
            <View style={styles.feedbackSlot}>
              {quizResult !== 'idle' ? (
                <View style={[styles.feedbackBox, quizResult === 'correct' ? styles.feedbackOk : styles.feedbackWrong]}>
                  <Text
                    style={quizResult === 'correct' ? styles.feedbackOkText : styles.feedbackWrongText}
                    numberOfLines={2}
                  >
                    {quizResult === 'correct'
                      ? `✓ Chính xác! ${currentQuiz.word} (${currentQuiz.reading}) — ${currentQuiz.meaning}`
                      : `✕ Đáp án đúng: ${currentQuiz.word} (${currentQuiz.reading}) — ${currentQuiz.meaning}`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Input & Check button right below the CatFrame card */}
          <TextInput
            value={answer}
            onChangeText={setAnswer}
            onSubmitEditing={handleCheckQuiz}
            placeholder={currentQuizDirection === 'jp_to_vi' ? 'Nhập nghĩa tiếng Việt...' : 'Nhập từ tiếng Nhật / Kana...'}
            placeholderTextColor={nihongoTheme.colors.textMuted}
            style={styles.quizInputOutside}
          />

          <View style={styles.quizActions}>
            <Pressable style={styles.primaryBtn} onPress={quizResult === 'idle' ? handleCheckQuiz : handleNextQuiz}>
              <Text style={styles.primaryBtnText}>{quizResult === 'idle' ? 'Kiểm tra' : 'Câu tiếp theo →'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* MODE 3: LIBRARY + QUICK ADD WORD (Paginated for instant render) */}
      {mode === 'library' ? (
        <View style={styles.list}>
          <TextInput
            value={libQuery}
            onChangeText={(v) => {
              setLibQuery(v);
              setLibLimit(40);
            }}
            placeholder={`Tìm trong ${activeWords.length} từ...`}
            placeholderTextColor={nihongoTheme.colors.textMuted}
            style={styles.input}
          />

          <View style={styles.quizActions}>
            <Pressable
              style={[styles.addWordTrigger, { flex: 1 }]}
              onPress={() => {
                setEditingWordId(null);
                setNewWord('');
                setNewReading('');
                setNewMeaning('');
                setNewHanViet('');
                setImportOpen(false);
                setAddWordOpen((v) => !v);
              }}
            >
              <Text style={styles.addWordTriggerText}>{addWordOpen ? '− Đóng' : '+ Thêm từ mới'}</Text>
            </Pressable>
            <Pressable
              style={[styles.addWordTrigger, { flex: 1 }]}
              onPress={() => {
                setAddWordOpen(false);
                setImportOpen((v) => !v);
              }}
            >
              <Text style={styles.addWordTriggerText}>{importOpen ? '− Đóng Import' : 'Import CSV'}</Text>
            </Pressable>
            <Pressable
              style={[styles.addWordTrigger, { flex: 1, backgroundColor: nihongoTheme.colors.accentSoft }]}
              onPress={() => {
                setAddWordOpen(false);
                setImportOpen(false);
                setAiModalOpen(true);
              }}
            >
              <Text style={[styles.addWordTriggerText, { color: nihongoTheme.colors.accentHover }]}>
                Tạo bằng AI (Ảnh/Text)
              </Text>
            </Pressable>
          </View>

          {importOpen ? (
            <View style={styles.card}>
              <Text style={styles.optionLabel}>Nhập danh sách CSV / TSV</Text>
              <Text style={styles.optionDesc}>
                Cột chuẩn: word, reading, meaning, sinoVietnamese, jlptLevel, example, exampleMeaning
              </Text>
              <View style={styles.quizModeRow}>
                <Pressable style={styles.smallPill} onPress={() => void handlePickImportFile()}>
                  <UploadIcon size={13} color={nihongoTheme.colors.accentHover} />
                  <Text style={styles.smallPillText}>Chọn file .csv / .txt</Text>
                </Pressable>
                <Pressable style={styles.smallPill} onPress={() => setImportText(SAMPLE_CSV)}>
                  <FileTextIcon size={13} color={nihongoTheme.colors.accentHover} />
                  <Text style={styles.smallPillText}>Điền mẫu CSV</Text>
                </Pressable>
                <Pressable style={styles.smallPill} onPress={handleDownloadSampleCsv}>
                  <Text style={styles.smallPillText}>Tải file mẫu (.csv)</Text>
                </Pressable>
              </View>
              <TextInput
                value={importText}
                onChangeText={setImportText}
                multiline
                placeholder={SAMPLE_CSV}
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={[styles.input, { minHeight: 120, textAlignVertical: 'top' }]}
              />
              <Pressable style={styles.primaryBtn} onPress={handleBulkImport}>
                <Text style={styles.primaryBtnText}>Nhập danh sách vào thư mục</Text>
              </Pressable>
            </View>
          ) : null}

          {addWordOpen ? (
            <View style={styles.card}>
              <Text style={styles.optionLabel}>{editingWordId ? 'Sửa từ vựng' : 'Thêm từ mới'}</Text>
              <TextInput
                value={newWord}
                onChangeText={setNewWord}
                placeholder="Từ tiếng Nhật (Kanji/Kana)"
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.input}
              />
              <TextInput
                value={newReading}
                onChangeText={setNewReading}
                placeholder="Cách đọc (Hiragana)"
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.input}
              />
              <TextInput
                value={newMeaning}
                onChangeText={setNewMeaning}
                placeholder="Nghĩa tiếng Việt"
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.input}
              />
              <TextInput
                value={newHanViet}
                onChangeText={setNewHanViet}
                placeholder="Âm Hán Việt (không bắt buộc)"
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.input}
              />
              <Pressable style={styles.primaryBtn} onPress={() => void handleAddWord()}>
                <Text style={styles.primaryBtnText}>{editingWordId ? 'Cập nhật từ' : 'Lưu từ mới'}</Text>
              </Pressable>
            </View>
          ) : null}

          {(() => {
            const q = libQuery.trim().toLowerCase();
            const filtered = q
              ? activeWords.filter(
                  (w) =>
                    w.word.toLowerCase().includes(q) ||
                    (w.reading ?? '').toLowerCase().includes(q) ||
                    w.meaning.toLowerCase().includes(q),
                )
              : activeWords;
            const visible = filtered.slice(0, libLimit);
            const remaining = filtered.length - visible.length;
            return (
              <>
                {visible.map((item) => (
                  <View key={item.id} style={styles.wordCard}>
                    <View style={styles.wordLeft}>
                      <Text style={styles.wordKanji}>{item.word}</Text>
                      <Text style={styles.wordReading}>{item.reading}</Text>
                    </View>
                    <View style={styles.wordMid}>
                      <Text style={styles.wordMeaning}>{item.meaning}</Text>
                      {item.sinoVietnamese ? <Text style={styles.wordHanViet}>{item.sinoVietnamese}</Text> : null}
                    </View>
                    <View style={styles.rowActions}>
                      <Pressable style={styles.ttsBtn} onPress={() => speak(item.reading || item.word)}>
                        <VolumeIcon size={15} color={nihongoTheme.colors.accentHover} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setEditingWordId(item.id);
                          setNewWord(item.word);
                          setNewReading(item.reading ?? '');
                          setNewMeaning(item.meaning);
                          setNewHanViet(item.sinoVietnamese ?? '');
                          setImportOpen(false);
                          setAddWordOpen(true);
                        }}
                      >
                        <Text style={styles.actionText}>Sửa</Text>
                      </Pressable>
                      <Pressable onPress={() => handleDeleteWord(item)}>
                        <Text style={[styles.actionText, styles.deleteText]}>Xóa</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
                {remaining > 0 ? (
                  <Pressable style={styles.outlineBtn} onPress={() => setLibLimit((n) => n + 40)}>
                    <Text style={styles.outlineBtnText}>Xem thêm 40 từ (còn {remaining} từ)</Text>
                  </Pressable>
                ) : null}
              </>
            );
          })()}
        </View>
      ) : null}
        </>
      )}
      <Modal
        visible={folderModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFolderModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Quản lý thư mục ({folders.length})</Text>
              <Pressable onPress={() => setFolderModalOpen(false)}>
                <Text style={styles.modalClose}>Đóng</Text>
              </Pressable>
            </View>

            {/* Quick create folder */}
            <View style={styles.createRow}>
              <TextInput
                value={newFolderName}
                onChangeText={setNewFolderName}
                placeholder="Tên thư mục mới..."
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.modalSearch}
              />
              <Pressable style={styles.createBtn} onPress={() => void handleCreateFolder()}>
                <Text style={styles.createBtnText}>+ Thêm</Text>
              </Pressable>
            </View>

            <TextInput
              value={folderQuery}
              onChangeText={setFolderQuery}
              placeholder="Tìm tên thư mục..."
              placeholderTextColor={nihongoTheme.colors.textMuted}
              style={styles.modalSearch}
            />

            {folderError ? <Text style={styles.errorText}>{folderError}</Text> : null}

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator>
              <Pressable
                style={[styles.treeRow, folderId === null && styles.treeRowActive]}
                onPress={() => {
                  selectFolder(null);
                  setShowLobby(false);
                }}
              >
                <Text style={[styles.treeName, folderId === null && styles.treeNameActive]}>Tất cả thư mục</Text>
                <Text style={styles.treeCount}>{words.length} từ</Text>
              </Pressable>

              {folderTreeRows.map(({ folder, count }) => {
                const active = folderId === folder.id;
                const isEditing = editingFolderId === folder.id;
                return (
                  <View
                    key={folder.id}
                    style={[styles.treeRow, active && styles.treeRowActive]}
                  >
                    {isEditing ? (
                      <View style={styles.editRow}>
                        <TextInput
                          value={editingFolderName}
                          onChangeText={setEditingFolderName}
                          style={styles.inlineInput}
                          autoFocus
                        />
                        <Pressable style={styles.smallPill} onPress={() => void handleRenameFolder(folder.id)}>
                          <Text style={styles.smallPillText}>Lưu</Text>
                        </Pressable>
                        <Pressable onPress={() => setEditingFolderId(null)}>
                          <Text style={styles.actionText}>Hủy</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <>
                        <Pressable
                          style={styles.treeSelectArea}
                          onPress={() => {
                            selectFolder(folder.id);
                            setShowLobby(false);
                          }}
                        >
                          <FolderIcon
                            size={15}
                            color={active ? nihongoTheme.colors.accentHover : nihongoTheme.colors.textSecondary}
                          />
                          <Text style={[styles.treeName, active && styles.treeNameActive]} numberOfLines={1}>
                            {folder.name}
                          </Text>
                          <Text style={styles.treeCount}>{count}</Text>
                        </Pressable>
                        <View style={styles.rowActions}>
                          <Pressable
                            onPress={() => {
                              setEditingFolderId(folder.id);
                              setEditingFolderName(folder.name);
                            }}
                          >
                            <Text style={styles.actionText}>Sửa</Text>
                          </Pressable>
                          <Pressable onPress={() => void handleDeleteFolder(folder.id)}>
                            <Text style={[styles.actionText, styles.deleteText]}>Xóa</Text>
                          </Pressable>
                        </View>
                      </>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <AiFlashcardModal
        visible={aiModalOpen}
        folderName={
          folderId === null
            ? 'Tất cả thư mục'
            : folders.find((f) => f.id === folderId)?.name ?? 'Thư mục hiện tại'
        }
        onClose={() => setAiModalOpen(false)}
        onImportCards={handleImportAiCards}
      />
    </AppShell>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: nihongoTheme.colors.borderLight,
  },
  optionInfo: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  optionDesc: {
    fontSize: 12,
    color: nihongoTheme.colors.textSecondary,
  },
  numInput: {
    width: 72,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    color: nihongoTheme.colors.textPrimary,
  },
  optionFooter: {
    paddingTop: 8,
    alignItems: 'flex-end',
  },
  resetDangerText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.dangerText,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: nihongoTheme.radius.pill,
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
  },
  tabPillActive: {
    backgroundColor: nihongoTheme.colors.accent,
    borderColor: nihongoTheme.colors.accent,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  folderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginBottom: 12,
    ...nihongoTheme.shadow.card,
  },
  folderBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  folderBarIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderBarLabel: {
    fontSize: 11,
    color: nihongoTheme.colors.textMuted,
    fontWeight: '600',
  },
  folderBarValue: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  folderBarBtn: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  folderBarBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '85%',
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    padding: 18,
    gap: 10,
    ...nihongoTheme.shadow.dock,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  modalClose: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
  },
  createBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  createBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  modalSearch: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: nihongoTheme.colors.textPrimary,
  },
  moveBanner: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  moveBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.warningText,
  },
  moveBannerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  errorText: {
    fontSize: 12,
    color: nihongoTheme.colors.dangerText,
    fontWeight: '600',
  },
  modalList: {
    maxHeight: 360,
  },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingRight: 10,
    borderRadius: 12,
    marginBottom: 4,
    gap: 8,
  },
  treeRowActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
  },
  treeSelectArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  treeIndent: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textMuted,
    marginRight: 2,
  },
  treeName: {
    fontSize: 14,
    fontWeight: '600',
    color: nihongoTheme.colors.textPrimary,
    flexShrink: 1,
  },
  treeNameActive: {
    color: nihongoTheme.colors.accentHover,
    fontWeight: '800',
  },
  treeCount: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textMuted,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  deleteText: {
    color: nihongoTheme.colors.dangerText,
  },
  editRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.accent,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
  },
  section: {
    gap: 14,
  },
  planCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
    gap: 10,
    ...nihongoTheme.shadow.card,
  },
  planTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  planRow: {
    flexDirection: 'row',
    gap: 8,
  },
  planBox: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  planNumReview: {
    fontSize: 18,
    fontWeight: '800',
    color: nihongoTheme.colors.info,
  },
  planNumNew: {
    fontSize: 18,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  planNumDone: {
    fontSize: 18,
    fontWeight: '800',
    color: nihongoTheme.colors.successText,
  },
  planLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
    marginTop: 2,
  },
  reviewPill: {
    backgroundColor: nihongoTheme.colors.infoBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  reviewPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.infoText,
  },
  srsProgressWrap: {
    gap: 8,
  },
  progressFraction: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  segmentedTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: nihongoTheme.colors.trackNeutral,
    overflow: 'hidden',
    position: 'relative',
  },
  segmentedReviewed: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: nihongoTheme.colors.warning,
    borderRadius: 5,
  },
  segmentedCompleted: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: 5,
  },
  feedbackCaption: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  newPill: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  newPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  srsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  quizletPills: {
    flexDirection: 'row',
    gap: 8,
  },
  learningBadge: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  learningBadgeText: {
    color: nihongoTheme.colors.warningText,
    fontWeight: '700',
    fontSize: 12,
  },
  knownBadge: {
    backgroundColor: nihongoTheme.colors.successBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  knownBadgeText: {
    color: nihongoTheme.colors.successText,
    fontWeight: '700',
    fontSize: 12,
  },
  modeToggle: {
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  modeToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  flashcard: {
    minHeight: 360,
    backgroundColor: nihongoTheme.colors.surfaceAccent,
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: nihongoTheme.colors.accentBorder,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
    ...nihongoTheme.shadow.card,
  },
  catFrameOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.55,
  },
  cardTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flipTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: nihongoTheme.colors.textMuted,
  },
  cardCenter: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    zIndex: 2,
  },
  cardSpacer: {
    height: 32,
  },
  readingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  meaningLarge: {
    fontSize: 30,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    textAlign: 'center',
  },
  exampleBox: {
    marginTop: 10,
    width: '100%',
    maxWidth: 480,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  exampleLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: nihongoTheme.colors.textMuted,
  },
  exampleJp: {
    fontSize: 14,
    fontWeight: '600',
    color: nihongoTheme.colors.textPrimary,
  },
  exampleVi: {
    fontSize: 13,
    fontStyle: 'italic',
    color: nihongoTheme.colors.textSecondary,
  },
  card: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 22,
    gap: 14,
    ...nihongoTheme.shadow.card,
  },
  summaryTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    textAlign: 'center',
  },
  summaryDesc: {
    fontSize: 14,
    color: nihongoTheme.colors.textSecondary,
    textAlign: 'center',
  },
  cardTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  ttsBtn: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  iconPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  ttsText: {
    color: nihongoTheme.colors.accentHover,
    fontWeight: '700',
    fontSize: 12,
  },
  kanjiLarge: {
    fontSize: 52,
    lineHeight: 64,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    textAlign: 'center',
    marginVertical: 8,
  },
  backBox: {
    alignItems: 'center',
    gap: 6,
  },
  readingText: {
    fontSize: 20,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  meaningText: {
    fontSize: 16,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  hanVietText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textMuted,
    letterSpacing: 0.6,
  },
  flipHint: {
    fontSize: 13,
    color: nihongoTheme.colors.textMuted,
  },
  quizletActions: {
    flexDirection: 'row',
    gap: 12,
  },
  stillLearningBtn: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 15,
    alignItems: 'center',
  },
  stillLearningText: {
    color: nihongoTheme.colors.warningText,
    fontWeight: '800',
    fontSize: 15,
  },
  knowBtn: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.successBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.successBorder,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 15,
    alignItems: 'center',
  },
  knowText: {
    color: nihongoTheme.colors.successText,
    fontWeight: '800',
    fontSize: 15,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ratingBtn: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
    ...nihongoTheme.shadow.card,
  },
  ratingLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  ratingHint: {
    fontSize: 11,
    fontWeight: '600',
    color: nihongoTheme.colors.accentHover,
  },
  quizCatCard: {
    minHeight: 350,
    backgroundColor: nihongoTheme.colors.surfaceAccent,
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: nihongoTheme.colors.accentBorder,
    padding: 22,
    gap: 12,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
    ...nihongoTheme.shadow.card,
  },
  quizCatCardCompact: {
    minHeight: 235,
    padding: 14,
    gap: 8,
  },
  quizTopBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  quizToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderStrong,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconBtnActive: {
    backgroundColor: nihongoTheme.colors.accentPill,
    borderColor: nihongoTheme.colors.accent,
  },
  toolIconText: {
    fontSize: 16,
    color: nihongoTheme.colors.textPrimary,
  },
  toolIconTextActive: {
    color: nihongoTheme.colors.accentHover,
  },
  timerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderStrong,
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
  timerIcon: {
    fontSize: 13,
  },
  timerInput: {
    width: 30,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderStrong,
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
    paddingVertical: 0,
  },
  timerUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  quizModeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quizModeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: nihongoTheme.radius.pill,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  quizModeChipActive: {
    backgroundColor: nihongoTheme.colors.accent,
  },
  quizModeText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  quizModeTextActive: {
    color: '#FFFFFF',
  },
  hintSlot: {
    height: 42,
    justifyContent: 'center',
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  hintText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  quizPromptLabel: {
    fontSize: 13,
    color: nihongoTheme.colors.textSecondary,
    textAlign: 'center',
  },
  quizInputOutside: {
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.accentBorder,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    textAlign: 'center',
    color: nihongoTheme.colors.textPrimary,
  },
  input: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: nihongoTheme.colors.textPrimary,
  },
  feedbackSlot: {
    height: 48,
    justifyContent: 'center',
  },
  feedbackBox: {
    borderRadius: nihongoTheme.radius.md,
    padding: 12,
  },
  feedbackOk: {
    backgroundColor: nihongoTheme.colors.successBg,
  },
  feedbackWrong: {
    backgroundColor: nihongoTheme.colors.warningBg,
  },
  feedbackOkText: {
    color: nihongoTheme.colors.successText,
    fontWeight: '700',
    fontSize: 13,
  },
  feedbackWrongText: {
    color: nihongoTheme.colors.warningText,
    fontWeight: '700',
    fontSize: 13,
  },
  quizActions: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    alignItems: 'center',
  },
  outlineBtnText: {
    color: nihongoTheme.colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  addWordTrigger: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 12,
    alignItems: 'center',
  },
  addWordTriggerText: {
    color: nihongoTheme.colors.accentHover,
    fontWeight: '700',
    fontSize: 13,
  },
  list: {
    gap: 10,
  },
  wordCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    ...nihongoTheme.shadow.card,
  },
  wordLeft: {
    minWidth: 96,
  },
  wordKanji: {
    fontSize: 18,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  wordReading: {
    fontSize: 12,
    color: nihongoTheme.colors.accentHover,
    fontWeight: '600',
  },
  wordMid: {
    flex: 1,
    gap: 2,
  },
  wordMeaning: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  wordHanViet: {
    fontSize: 11,
    color: nihongoTheme.colors.textMuted,
    fontWeight: '700',
  },
  lobbyRoot: {
    gap: 22,
    paddingBottom: 24,
  },
  lobbySection: {
    gap: 12,
  },
  lobbySectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lobbySectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  recentRow: {
    gap: 10,
    paddingVertical: 2,
  },
  recentCard: {
    width: 190,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
    gap: 8,
    ...nihongoTheme.shadow.card,
  },
  deckGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  deckCard: {
    width: '100%',
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 15,
    gap: 8,
    ...nihongoTheme.shadow.card,
  },
  deckCardWide: {
    width: '48.5%',
    minWidth: 240,
  },
  deckCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  deckSourceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: nihongoTheme.radius.pill,
  },
  deckSourceAdmin: {
    backgroundColor: nihongoTheme.colors.infoBg,
  },
  deckSourceMine: {
    backgroundColor: nihongoTheme.colors.accentSoft,
  },
  deckSourceText: {
    fontSize: 11,
    fontWeight: '800',
  },
  deckSourceAdminText: {
    color: nihongoTheme.colors.infoText,
  },
  deckSourceMineText: {
    color: nihongoTheme.colors.accentHover,
  },
  folderIconChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckCountPill: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  deckCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  deckCardDesc: {
    fontSize: 12,
    color: nihongoTheme.colors.textSecondary,
    lineHeight: 17,
  },
  lobbyEmptyCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.md,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 20,
    alignItems: 'center',
  },
  lobbySwitcherRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  lobbySwitchPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lobbyPillBtn: {
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  lobbyPillBtnActive: {
    backgroundColor: nihongoTheme.colors.accent,
    borderColor: nihongoTheme.colors.accent,
  },
  lobbyPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  lobbyPillTextActive: {
    color: '#FFFFFF',
  },
  manageFolderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  manageFolderText: {
    fontSize: 12,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  lobbyNoticeBanner: {
    backgroundColor: nihongoTheme.colors.successBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  lobbyNoticeText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.successText,
  },
  deckActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: nihongoTheme.colors.borderLight,
    gap: 8,
  },
  studyHintText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textMuted,
  },
  saveDeckBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  saveDeckBtnSaved: {
    backgroundColor: nihongoTheme.colors.successBg,
  },
  saveDeckBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  saveDeckBtnSavedText: {
    color: nihongoTheme.colors.successText,
  },
});
