import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppShell } from '../../../src/components/AppShell';
import { SmoothProgressBar } from '../../../src/components/SmoothProgressBar';
import { TopHeader } from '../../../src/components/TopHeader';
import {
  ClockIcon,
  CoinKsIcon,
  FilterIcon,
  HeartIcon,
  LightningBoltIcon,
  ResetIcon,
  StarPuzzleIcon,
  VolumeIcon,
} from '../../../src/components/AppIcons';
import { nihongoTheme } from '../../../src/theme/nihongo-theme';
import {
  fetchPublicGrammarCatalog,
  getCachedGrammarCatalogSync,
  GRAMMAR_CATEGORIES,
  type GrammarBlitzQuestion,
  type GrammarCategory,
  type GrammarPoint,
  type JlptLevelFilter,
  type StarSentenceQuestion,
} from '../../../src/features/grammar/grammar-api';
import { getUserScopedKey, getUserScopedKeySync } from '../../../src/features/auth/auth-store';
import { claimDailyGameReward } from '../../../src/features/membership/membership-store';
import { recordMeaningfulStudyAction } from '../../../src/features/study-tracker/use-study-tracker';
import { useIsMobilePhone } from '../../../src/utils/device';
import { hapticCrit, hapticError, hapticSuccess, hapticTap } from '../../../src/utils/haptics';
import { speakJapanese } from '../../../src/utils/speak-japanese';

type GrammarTab = 'library' | 'star' | 'blitz';
type ProgressMark = 'new' | 'learning' | 'mastered';
type ProgressFilter = 'all' | ProgressMark;

const PROGRESS_KEY = 'kanji_smart_grammar_progress_v1';
const BLITZ_BEST_KEY = 'kanji_smart_grammar_blitz_best_v1';
const LEVELS: JlptLevelFilter[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
const STAR_LIMIT_SEC = 25;
const BLITZ_Q_LIMIT_SEC = 8;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const LEVEL_COLORS: Record<'N5' | 'N4' | 'N3' | 'N2' | 'N1', { bg: string; text: string }> = {
  N5: { bg: nihongoTheme.colors.successBg, text: nihongoTheme.colors.successText },
  N4: { bg: nihongoTheme.colors.infoBg, text: nihongoTheme.colors.infoText },
  N3: { bg: nihongoTheme.colors.warningBg, text: nihongoTheme.colors.warningText },
  N2: { bg: nihongoTheme.colors.indigoBg, text: nihongoTheme.colors.indigoText },
  N1: { bg: nihongoTheme.colors.dangerBg, text: nihongoTheme.colors.dangerText },
};

const CATEGORY_LABEL_MAP: Record<GrammarCategory, string> = Object.fromEntries(
  GRAMMAR_CATEGORIES.map((c) => [c.key, c.label]),
) as Record<GrammarCategory, string>;

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

const cachedGrammarProgressByKey = new Map<string, Record<string, ProgressMark>>();
const cachedGrammarBlitzBestByKey = new Map<string, number>();

function readInitialGrammarProgressSync(): Record<string, ProgressMark> {
  const scopedKey = getUserScopedKeySync(PROGRESS_KEY);
  const inMem = cachedGrammarProgressByKey.get(scopedKey);
  if (inMem) return inMem;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(scopedKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, ProgressMark>;
        if (parsed && typeof parsed === 'object') {
          cachedGrammarProgressByKey.set(scopedKey, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return {};
}

function readInitialBlitzBestSync(): number {
  const scopedKey = getUserScopedKeySync(BLITZ_BEST_KEY);
  const inMem = cachedGrammarBlitzBestByKey.get(scopedKey);
  if (inMem !== undefined) return inMem;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(scopedKey);
      if (raw) {
        const n = Number(raw);
        if (Number.isFinite(n)) {
          cachedGrammarBlitzBestByKey.set(scopedKey, n);
          return n;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return 0;
}

function grammarCatalogSig(
  points: readonly GrammarPoint[],
  stars: readonly StarSentenceQuestion[],
  particles: readonly GrammarBlitzQuestion[],
  conjs: readonly GrammarBlitzQuestion[],
): string {
  return [
    points.length,
    points[0]?.id ?? '',
    points[points.length - 1]?.id ?? '',
    stars.length,
    particles.length,
    conjs.length,
  ].join(':');
}

export default function GrammarPracticeScreen() {
  const router = useRouter();
  const isPhone = useIsMobilePhone();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<GrammarTab>(
    params.tab === 'star' ? 'star' : params.tab === 'blitz' ? 'blitz' : 'library',
  );
  const [levelFilter, setLevelFilter] = useState<JlptLevelFilter>('ALL');

  const initialCatalogRef = useRef<ReturnType<typeof getCachedGrammarCatalogSync> | undefined>(undefined);
  if (initialCatalogRef.current === undefined) {
    initialCatalogRef.current = getCachedGrammarCatalogSync();
  }
  const initialCatalog = initialCatalogRef.current;

  // Dynamic Catalog fetched from PostgreSQL via backend API
  const [grammarPoints, setGrammarPoints] = useState<GrammarPoint[]>(() => initialCatalog?.points ?? []);
  const [starSentences, setStarSentences] = useState<StarSentenceQuestion[]>(
    () => initialCatalog?.starSentences ?? [],
  );
  const [particleBlitzQuestions, setParticleBlitzQuestions] = useState<GrammarBlitzQuestion[]>(
    () => initialCatalog?.particleBlitz ?? [],
  );
  const [conjugationBlitzQuestions, setConjugationBlitzQuestions] = useState<GrammarBlitzQuestion[]>(
    () => initialCatalog?.conjugationBlitz ?? [],
  );
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(() => !initialCatalog);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogSigRef = useRef<string>(
    initialCatalog
      ? grammarCatalogSig(
          initialCatalog.points,
          initialCatalog.starSentences,
          initialCatalog.particleBlitz,
          initialCatalog.conjugationBlitz,
        )
      : '',
  );

  const loadGrammarCatalog = useCallback(async () => {
    setCatalogError((prev) => (prev === null ? prev : null));
    try {
      const data = await fetchPublicGrammarCatalog('ALL');
      const nextSig = grammarCatalogSig(
        data.points,
        data.starSentences,
        data.particleBlitz,
        data.conjugationBlitz,
      );
      if (nextSig !== catalogSigRef.current) {
        catalogSigRef.current = nextSig;
        setGrammarPoints(data.points);
        setStarSentences(data.starSentences);
        setParticleBlitzQuestions(data.particleBlitz);
        setConjugationBlitzQuestions(data.conjugationBlitz);
      }
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không tải được dữ liệu ngữ pháp.');
    } finally {
      setLoadingCatalog((prev) => (prev ? false : prev));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadGrammarCatalog();
    }, [loadGrammarCatalog]),
  );

  // Tab 1: Library + per-user progress + category/progress filtering + incremental pagination
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GrammarCategory>('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, ProgressMark>>(() =>
    readInitialGrammarProgressSync(),
  );
  const [visibleCount, setVisibleCount] = useState(18);
  const activeFilterCount = (categoryFilter !== 'all' ? 1 : 0) + (progressFilter !== 'all' ? 1 : 0);

  // Tab 2: Star Sentence Builder + 25s reflex timer
  const [starRoundSize, setStarRoundSize] = useState<5 | 10 | 15>(5);
  const [starReflexMode, setStarReflexMode] = useState(true);
  const [starRoundQuestions, setStarRoundQuestions] = useState<StarSentenceQuestion[]>([]);
  const [starIdx, setStarIdx] = useState(0);
  const [starOptions, setStarOptions] = useState<Array<{ id: number; keyNum: number; text: string }>>([]);
  const [starSlots, setStarSlots] = useState<Array<{ id: number; keyNum: number; text: string } | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [starChecked, setStarChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [starScore, setStarScore] = useState(0);
  const [starCombo, setStarCombo] = useState(0);
  const [starCorrectCount, setStarCorrectCount] = useState(0);
  const [starRoundDone, setStarRoundDone] = useState(false);
  const [starTimedOut, setStarTimedOut] = useState(false);
  const [starKsMsg, setStarKsMsg] = useState<string | null>(null);
  const [starTimeLeftSec, setStarTimeLeftSec] = useState(STAR_LIMIT_SEC);
  const [starTimeRatio, setStarTimeRatio] = useState(1);
  const [starFloatText, setStarFloatText] = useState('');
  const [starFloatOk, setStarFloatOk] = useState(true);

  const starStartTsRef = useRef(0);
  const starRatioRef = useRef(1);
  const starTimeoutFiredRef = useRef(false);
  const starRafRef = useRef<number | null>(null);
  const starTimerAnim = useRef(new Animated.Value(1)).current;
  const starCardEnterAnim = useRef(new Animated.Value(1)).current;
  const starShakeAnim = useRef(new Animated.Value(0)).current;
  const starFloatOpacity = useRef(new Animated.Value(0)).current;
  const starFloatY = useRef(new Animated.Value(0)).current;

  // Tab 3: Grammar Blitz 60s + 8s per-question reflex timer
  const [blitzMode, setBlitzMode] = useState<'mixed' | 'particle' | 'conjugation'>('mixed');
  const [blitzPhase, setBlitzPhase] = useState<'setup' | 'playing' | 'summary'>('setup');
  const [blitzEndReason, setBlitzEndReason] = useState<'timeout' | 'hearts' | 'manual'>('timeout');
  const [blitzDeck, setBlitzDeck] = useState<GrammarBlitzQuestion[]>([]);
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzChoices, setBlitzChoices] = useState<string[]>([]);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(60);
  const [blitzHearts, setBlitzHearts] = useState(3);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzBest, setBlitzBest] = useState<number>(() => readInitialBlitzBestSync());
  const [blitzPicked, setBlitzPicked] = useState<string | null>(null);
  const [blitzTip, setBlitzTip] = useState<string | null>(null);
  const [blitzMissed, setBlitzMissed] = useState<GrammarBlitzQuestion[]>([]);
  const [blitzKsMsg, setBlitzKsMsg] = useState<string | null>(null);
  const [blitzQTimeLeftSec, setBlitzQTimeLeftSec] = useState(BLITZ_Q_LIMIT_SEC);
  const [blitzQTimeRatio, setBlitzQTimeRatio] = useState(1);
  const [blitzFloatText, setBlitzFloatText] = useState('');
  const [blitzFloatTone, setBlitzFloatTone] = useState<'good' | 'fast' | 'miss'>('good');

  const blitzFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blitzStartTsRef = useRef(0);
  const blitzRatioRef = useRef(1);
  const blitzTimeoutFiredRef = useRef(false);
  const blitzRafRef = useRef<number | null>(null);
  const blitzQTimerAnim = useRef(new Animated.Value(1)).current;
  const blitzCardEnterAnim = useRef(new Animated.Value(1)).current;
  const blitzShakeAnim = useRef(new Animated.Value(0)).current;
  const blitzFloatOpacity = useRef(new Animated.Value(0)).current;
  const blitzFloatY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (params.tab === 'star' || params.tab === 'blitz' || params.tab === 'library') {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  useEffect(() => {
    let active = true;
    void Promise.all([getUserScopedKey(PROGRESS_KEY), getUserScopedKey(BLITZ_BEST_KEY)]).then(
      async ([progKey, bestKey]) => {
        const [progRaw, bestRaw] = await Promise.all([
          AsyncStorage.getItem(progKey),
          AsyncStorage.getItem(bestKey),
        ]);
        if (!active) return;
        if (progRaw) {
          try {
            const parsed = JSON.parse(progRaw) as Record<string, ProgressMark>;
            cachedGrammarProgressByKey.set(progKey, parsed);
            const nextJson = JSON.stringify(parsed);
            setProgressMap((prev) => (JSON.stringify(prev) === nextJson ? prev : parsed));
          } catch {
            // ignore
          }
        }
        if (bestRaw) {
          const n = Number(bestRaw);
          if (Number.isFinite(n)) {
            cachedGrammarBlitzBestByKey.set(bestKey, n);
            setBlitzBest((prev) => (prev === n ? prev : n));
          }
        }
      },
    );
    return () => {
      active = false;
      if (blitzFeedbackTimer.current) clearTimeout(blitzFeedbackTimer.current);
      if (starRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(starRafRef.current);
      }
      if (blitzRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(blitzRafRef.current);
      }
    };
  }, []);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleCount(18);
  }, [levelFilter, categoryFilter, progressFilter, search]);

  const levelCounts = useMemo(() => {
    const counts: Record<JlptLevelFilter, number> = {
      ALL: grammarPoints.length,
      N5: 0,
      N4: 0,
      N3: 0,
      N2: 0,
      N1: 0,
    };
    for (const g of grammarPoints) {
      counts[g.level] += 1;
    }
    return counts;
  }, [grammarPoints]);

  const filteredPoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grammarPoints.filter((g) => {
      if (levelFilter !== 'ALL' && g.level !== levelFilter) return false;
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      const mark = progressMap[g.id] ?? 'new';
      if (progressFilter !== 'all' && mark !== progressFilter) return false;
      if (!q) return true;
      return (
        g.pattern.toLowerCase().includes(q) ||
        g.meaningVi.toLowerCase().includes(q) ||
        g.structure.toLowerCase().includes(q) ||
        g.nuanceVi.toLowerCase().includes(q)
      );
    });
  }, [grammarPoints, levelFilter, categoryFilter, progressFilter, progressMap, search]);

  const displayedPoints = useMemo(
    () => filteredPoints.slice(0, visibleCount),
    [filteredPoints, visibleCount],
  );

  const filteredMasteredCount = useMemo(
    () => filteredPoints.filter((g) => (progressMap[g.id] ?? 'new') === 'mastered').length,
    [filteredPoints, progressMap],
  );

  const totalMasteredCount = useMemo(
    () => grammarPoints.filter((g) => progressMap[g.id] === 'mastered').length,
    [grammarPoints, progressMap],
  );

  const setPointProgress = (id: string, status: ProgressMark) => {
    recordMeaningfulStudyAction('grammar_mark');
    setProgressMap((prev) => {
      const next = { ...prev, [id]: status };
      void getUserScopedKey(PROGRESS_KEY)
        .then((k) => {
          cachedGrammarProgressByKey.set(k, next);
          return AsyncStorage.setItem(k, JSON.stringify(next));
        })
        .catch(() => undefined);
      return next;
    });
  };

  // Animation Helpers
  const triggerShake = (anim: Animated.Value) => {
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, { toValue: 8, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(anim, { toValue: -8, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(anim, { toValue: 5, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(anim, { toValue: 0, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  };

  const triggerCardEnter = (anim: Animated.Value) => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 210,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const triggerFloat = (
    yAnim: Animated.Value,
    opAnim: Animated.Value,
  ) => {
    yAnim.setValue(0);
    opAnim.setValue(1);
    Animated.parallel([
      Animated.timing(yAnim, { toValue: -30, duration: 640, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(opAnim, { toValue: 0, duration: 640, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  };

  // ── Star Sentence Builder Helpers ──
  const resetStarTimer = () => {
    starStartTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    starRatioRef.current = 1;
    starTimeoutFiredRef.current = false;
    starTimerAnim.setValue(1);
    setStarTimeRatio(1);
    setStarTimeLeftSec(STAR_LIMIT_SEC);
  };

  const prepareStarQuestion = (q: StarSentenceQuestion) => {
    const tokens = shuffleArray(q.parts.map((text, idx) => ({ id: idx, text }))).map((item, idx) => ({
      ...item,
      keyNum: idx + 1,
    }));
    setStarOptions(tokens);
    setStarSlots([null, null, null, null]);
    setStarChecked('idle');
    setStarTimedOut(false);
    resetStarTimer();
    triggerCardEnter(starCardEnterAnim);
  };

  const startStarRound = (
    lv: JlptLevelFilter = levelFilter,
    count: 5 | 10 | 15 = starRoundSize,
  ) => {
    if (starSentences.length === 0) return;
    recordMeaningfulStudyAction('grammar_star_start');
    const pool = lv === 'ALL' ? starSentences : starSentences.filter((s) => s.level === lv);
    const chosen = shuffleArray(pool.length > 0 ? pool : starSentences).slice(0, count);
    setStarRoundQuestions(chosen);
    setStarIdx(0);
    setStarScore(0);
    setStarCombo(0);
    setStarCorrectCount(0);
    setStarRoundDone(false);
    setStarKsMsg(null);
    if (chosen[0]) prepareStarQuestion(chosen[0]);
  };

  useEffect(() => {
    if (activeTab === 'star' && starRoundQuestions.length === 0 && starSentences.length > 0) {
      startStarRound(levelFilter);
    }
  }, [activeTab, starSentences.length]);

  const currentStar = starRoundQuestions[starIdx] ?? null;

  // Star 25s reflex rAF loop
  const handleStarTimeout = () => {
    if (!currentStar || starChecked !== 'idle') return;
    hapticError();
    setStarTimedOut(true);
    setStarChecked('wrong');
    setStarCombo(0);
    setStarFloatText('Hết giờ!');
    setStarFloatOk(false);
    triggerShake(starShakeAnim);
    triggerFloat(starFloatY, starFloatOpacity);
    const fullJa = `${currentStar.prefixJa}${currentStar.parts.join('')}${currentStar.suffixJa}`;
    void speakJapanese(fullJa);
  };

  const starTimeoutRef = useRef(handleStarTimeout);
  starTimeoutRef.current = handleStarTimeout;

  useEffect(() => {
    if (activeTab !== 'star' || !starReflexMode || starRoundDone || !currentStar || starChecked !== 'idle') {
      if (starRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(starRafRef.current);
        starRafRef.current = null;
      }
      return;
    }
    if (typeof requestAnimationFrame === 'undefined') return;

    const limitMs = STAR_LIMIT_SEC * 1000;
    let lastHud = 0;

    const tick = (now: number) => {
      const elapsed = now - starStartTsRef.current;
      const ratio = Math.max(0, Math.min(1, 1 - elapsed / limitMs));
      starRatioRef.current = ratio;
      starTimerAnim.setValue(ratio);

      if (now - lastHud >= 220 || ratio === 0) {
        lastHud = now;
        setStarTimeRatio(ratio);
        setStarTimeLeftSec(Math.max(0, Math.ceil((limitMs - elapsed) / 1000)));
      }

      if (ratio <= 0) {
        if (!starTimeoutFiredRef.current) {
          starTimeoutFiredRef.current = true;
          starTimeoutRef.current();
        }
        return;
      }
      starRafRef.current = requestAnimationFrame(tick);
    };

    starRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (starRafRef.current !== null) {
        cancelAnimationFrame(starRafRef.current);
        starRafRef.current = null;
      }
    };
  }, [activeTab, starReflexMode, starRoundDone, starIdx, starChecked, currentStar]);

  const handlePickStarChip = (chip: { id: number; keyNum: number; text: string }) => {
    if (!currentStar || starChecked !== 'idle') return;
    recordMeaningfulStudyAction('grammar_star_pick');
    const emptySlotIdx = starSlots.findIndex((s) => s === null);
    if (emptySlotIdx < 0) return;
    hapticTap();
    const nextSlots = [...starSlots];
    nextSlots[emptySlotIdx] = chip;
    setStarSlots(nextSlots);
    setStarOptions((prev) => prev.filter((o) => o.id !== chip.id));
  };

  const handleRemoveStarSlot = (slotIdx: number) => {
    if (starChecked !== 'idle') return;
    const item = starSlots[slotIdx];
    if (!item) return;
    hapticTap();
    const nextSlots = [...starSlots];
    nextSlots[slotIdx] = null;
    setStarSlots(nextSlots);
    setStarOptions((prev) => [...prev, item].sort((a, b) => a.keyNum - b.keyNum));
  };

  const handleCheckStar = () => {
    if (!currentStar || starChecked !== 'idle') return;
    if (starSlots.some((s) => s === null)) return;
    recordMeaningfulStudyAction('grammar_star_check');
    const userBuilt = starSlots.map((s) => s!.text).join('');
    const expected = currentStar.parts.join('');
    const ok = userBuilt === expected;
    setStarChecked(ok ? 'correct' : 'wrong');
    setStarTimedOut(false);

    if (ok) {
      const fastBonus = starReflexMode && starRatioRef.current > 0.5 ? 10 : 0;
      if (fastBonus > 0) hapticCrit();
      else hapticSuccess();
      const pts = 20 + fastBonus;
      setStarScore((s) => s + pts);
      setStarCombo((c) => c + 1);
      setStarCorrectCount((c) => c + 1);
      setStarFloatText(fastBonus > 0 ? `+${pts}đ · PHẢN XẠ!` : `+${pts}đ`);
      setStarFloatOk(true);
      triggerFloat(starFloatY, starFloatOpacity);
    } else {
      hapticError();
      setStarCombo(0);
      setStarFloatText('✗ Chưa đúng');
      setStarFloatOk(false);
      triggerShake(starShakeAnim);
      triggerFloat(starFloatY, starFloatOpacity);
    }

    const fullJa = `${currentStar.prefixJa}${expected}${currentStar.suffixJa}`;
    void speakJapanese(fullJa);
  };

  const handleNextStar = () => {
    if (starIdx + 1 >= starRoundQuestions.length) {
      setStarRoundDone(true);
      if (starScore >= 20) {
        void claimDailyGameReward('grammar_star', starScore)
          .then((res) => {
            if (res.applied) {
              setStarKsMsg(`Nhận thưởng lần đầu hôm nay: +${res.delta} Xu KS!`);
            } else if (res.dailyGameCapReached) {
              setStarKsMsg('Đã đạt trần thưởng 3 game/ngày hôm nay (quay lại ngày mai để nhận tiếp Xu KS).');
            } else {
              setStarKsMsg('Đã nhận thưởng Xu KS cho Game Xếp câu ★ hôm nay rồi.');
            }
          })
          .catch(() => undefined);
      }
      return;
    }
    const nextIdx = starIdx + 1;
    setStarIdx(nextIdx);
    const nextQ = starRoundQuestions[nextIdx];
    if (nextQ) prepareStarQuestion(nextQ);
  };

  // ── Grammar Blitz 60s + 8s/question Helpers ──
  const resetBlitzQTimer = () => {
    blitzStartTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    blitzRatioRef.current = 1;
    blitzTimeoutFiredRef.current = false;
    blitzQTimerAnim.setValue(1);
    setBlitzQTimeRatio(1);
    setBlitzQTimeLeftSec(BLITZ_Q_LIMIT_SEC);
  };

  const buildBlitzQuestion = (q: GrammarBlitzQuestion) => {
    setBlitzChoices(shuffleArray(q.choices));
    setBlitzPicked(null);
    setBlitzTip(null);
    resetBlitzQTimer();
    triggerCardEnter(blitzCardEnterAnim);
  };

  const startBlitz = () => {
    const basePool =
      blitzMode === 'particle'
        ? particleBlitzQuestions
        : blitzMode === 'conjugation'
          ? conjugationBlitzQuestions
          : [...particleBlitzQuestions, ...conjugationBlitzQuestions];
    if (basePool.length === 0) return;
    recordMeaningfulStudyAction('grammar_blitz_start');
    const filtered =
      levelFilter === 'ALL' ? basePool : basePool.filter((q) => q.level === levelFilter);
    const deck = shuffleArray(filtered.length >= 4 ? filtered : basePool);
    setBlitzDeck(deck);
    setBlitzIdx(0);
    setBlitzTimeLeft(60);
    setBlitzHearts(3);
    setBlitzScore(0);
    setBlitzCombo(0);
    setBlitzMissed([]);
    setBlitzKsMsg(null);
    setBlitzPhase('playing');
    if (deck[0]) buildBlitzQuestion(deck[0]);
  };

  const finishBlitz = (
    finalScore: number,
    reason: 'timeout' | 'hearts' | 'manual' = 'timeout',
  ) => {
    setBlitzEndReason(reason);
    if (blitzFeedbackTimer.current) {
      clearTimeout(blitzFeedbackTimer.current);
      blitzFeedbackTimer.current = null;
    }
    if (blitzRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(blitzRafRef.current);
      blitzRafRef.current = null;
    }
    setBlitzPhase('summary');
    if (finalScore > blitzBest) {
      setBlitzBest(finalScore);
      void getUserScopedKey(BLITZ_BEST_KEY)
        .then((k) => AsyncStorage.setItem(k, String(finalScore)))
        .catch(() => undefined);
    }
    if (finalScore >= 30) {
      void claimDailyGameReward('grammar_blitz', finalScore)
        .then((res) => {
          if (res.applied) {
            setBlitzKsMsg(`Nhận thưởng lần đầu hôm nay: +${res.delta} Xu KS!`);
          } else if (res.dailyGameCapReached) {
            setBlitzKsMsg('Đã đạt trần thưởng 3 game/ngày hôm nay (quay lại ngày mai để nhận tiếp Xu KS).');
          } else {
            setBlitzKsMsg('Đã nhận thưởng Xu KS cho Game Trợ từ & Chia thể hôm nay rồi.');
          }
        })
        .catch(() => undefined);
    }
  };

  useEffect(() => {
    if (blitzPhase !== 'playing' || activeTab !== 'blitz') return;
    const timer = setInterval(() => {
      setBlitzTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [blitzPhase, activeTab]);

  useEffect(() => {
    if (blitzPhase === 'playing' && activeTab === 'blitz' && blitzTimeLeft === 0) {
      finishBlitz(blitzScore, 'timeout');
    }
  }, [blitzPhase, activeTab, blitzTimeLeft]);

  const currentBlitz = blitzDeck[blitzIdx] ?? null;

  const advanceBlitzAfterFeedback = (nextHearts: number, nextScore: number, delayMs: number) => {
    if (blitzFeedbackTimer.current) clearTimeout(blitzFeedbackTimer.current);
    blitzFeedbackTimer.current = setTimeout(() => {
      if (nextHearts <= 0) {
        finishBlitz(nextScore, 'hearts');
        return;
      }
      const nextIdx = (blitzIdx + 1) % Math.max(1, blitzDeck.length);
      setBlitzIdx(nextIdx);
      const nextQ = blitzDeck[nextIdx];
      if (nextQ) buildBlitzQuestion(nextQ);
    }, delayMs);
  };

  const handleBlitzAnswer = (choice: string) => {
    if (blitzPhase !== 'playing' || !currentBlitz || blitzPicked !== null) return;
    recordMeaningfulStudyAction('grammar_blitz_answer');
    setBlitzPicked(choice);
    const ok = choice === currentBlitz.correct;

    let nextScore = blitzScore;
    let nextHearts = blitzHearts;
    if (ok) {
      const nextCombo = blitzCombo + 1;
      const mult = nextCombo >= 6 ? 3 : nextCombo >= 3 ? 2 : 1;
      const fastBonus = blitzRatioRef.current > 0.56 ? 5 : 0;
      if (fastBonus > 0 || nextCombo >= 3) hapticCrit();
      else hapticSuccess();
      const pts = 10 * mult + fastBonus;
      nextScore = blitzScore + pts;
      setBlitzScore(nextScore);
      setBlitzCombo(nextCombo);
      setBlitzFloatText(fastBonus > 0 ? `+${pts}đ · SIÊU TỐC` : `+${pts}đ`);
      setBlitzFloatTone(fastBonus > 0 ? 'fast' : 'good');
      triggerFloat(blitzFloatY, blitzFloatOpacity);
      setBlitzTip(
        `${fastBonus > 0 ? 'Phản xạ nhanh (+5đ)! ' : ''}Chính xác! ${currentBlitz.tipVi}`,
      );
    } else {
      hapticError();
      nextHearts = blitzHearts - 1;
      setBlitzHearts(nextHearts);
      setBlitzCombo(0);
      setBlitzFloatText('-1 TIM');
      setBlitzFloatTone('miss');
      triggerShake(blitzShakeAnim);
      triggerFloat(blitzFloatY, blitzFloatOpacity);
      setBlitzMissed((prev) =>
        prev.some((m) => m.id === currentBlitz.id) ? prev : [...prev, currentBlitz],
      );
      setBlitzTip(`Đáp án đúng: "${currentBlitz.correct}" — ${currentBlitz.tipVi}`);
    }

    advanceBlitzAfterFeedback(nextHearts, nextScore, ok ? 720 : 1250);
  };

  const handleBlitzTimeout = () => {
    if (blitzPhase !== 'playing' || !currentBlitz || blitzPicked !== null) return;
    hapticError();
    setBlitzPicked('__TIMEOUT__');
    const nextHearts = blitzHearts - 1;
    setBlitzHearts(nextHearts);
    setBlitzCombo(0);
    setBlitzFloatText('-1 TIM · HẾT GIỜ!');
    setBlitzFloatTone('miss');
    triggerShake(blitzShakeAnim);
    triggerFloat(blitzFloatY, blitzFloatOpacity);
    setBlitzMissed((prev) =>
      prev.some((m) => m.id === currentBlitz.id) ? prev : [...prev, currentBlitz],
    );
    setBlitzTip(`Hết ${BLITZ_Q_LIMIT_SEC}s! Đáp án đúng: "${currentBlitz.correct}" — ${currentBlitz.tipVi}`);
    advanceBlitzAfterFeedback(nextHearts, blitzScore, 1250);
  };

  const blitzTimeoutRef = useRef(handleBlitzTimeout);
  blitzTimeoutRef.current = handleBlitzTimeout;

  // Blitz 8s per-question reflex loop
  useEffect(() => {
    if (activeTab !== 'blitz' || blitzPhase !== 'playing' || !currentBlitz || blitzPicked !== null) {
      if (blitzRafRef.current !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(blitzRafRef.current);
        blitzRafRef.current = null;
      }
      return;
    }
    if (typeof requestAnimationFrame === 'undefined') return;

    const limitMs = BLITZ_Q_LIMIT_SEC * 1000;
    let lastHud = 0;

    const tick = (now: number) => {
      const elapsed = now - blitzStartTsRef.current;
      const ratio = Math.max(0, Math.min(1, 1 - elapsed / limitMs));
      blitzRatioRef.current = ratio;
      blitzQTimerAnim.setValue(ratio);

      if (now - lastHud >= 220 || ratio === 0) {
        lastHud = now;
        setBlitzQTimeRatio(ratio);
        setBlitzQTimeLeftSec(Math.max(0, Number(((limitMs - elapsed) / 1000).toFixed(1))));
      }

      if (ratio <= 0) {
        if (!blitzTimeoutFiredRef.current) {
          blitzTimeoutFiredRef.current = true;
          blitzTimeoutRef.current();
        }
        return;
      }
      blitzRafRef.current = requestAnimationFrame(tick);
    };

    blitzRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (blitzRafRef.current !== null) {
        cancelAnimationFrame(blitzRafRef.current);
        blitzRafRef.current = null;
      }
    };
  }, [activeTab, blitzPhase, blitzIdx, blitzPicked, currentBlitz]);

  // Web keyboard shortcuts for Star (1-4, Backspace, Enter) & Blitz (1-4)
  const keyboardStateRef = useRef({
    activeTab,
    starRoundDone,
    currentStar,
    starOptions,
    starSlots,
    starChecked,
    blitzPhase,
    currentBlitz,
    blitzChoices,
    blitzPicked,
    handlePickStarChip,
    handleRemoveStarSlot,
    handleCheckStar,
    handleNextStar,
    handleBlitzAnswer,
  });
  keyboardStateRef.current = {
    activeTab,
    starRoundDone,
    currentStar,
    starOptions,
    starSlots,
    starChecked,
    blitzPhase,
    currentBlitz,
    blitzChoices,
    blitzPicked,
    handlePickStarChip,
    handleRemoveStarSlot,
    handleCheckStar,
    handleNextStar,
    handleBlitzAnswer,
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const s = keyboardStateRef.current;
      if (s.activeTab === 'star' && !s.starRoundDone && s.currentStar) {
        if (ev.key >= '1' && ev.key <= '4' && s.starChecked === 'idle') {
          const chip = s.starOptions.find((o) => o.keyNum === Number(ev.key));
          if (chip) {
            ev.preventDefault();
            s.handlePickStarChip(chip);
          }
        } else if (ev.key === 'Backspace' && s.starChecked === 'idle') {
          let lastFilled = -1;
          for (let i = s.starSlots.length - 1; i >= 0; i -= 1) {
            if (s.starSlots[i] !== null) {
              lastFilled = i;
              break;
            }
          }
          if (lastFilled >= 0) {
            ev.preventDefault();
            s.handleRemoveStarSlot(lastFilled);
          }
        } else if (ev.key === 'Enter') {
          if (s.starChecked === 'idle' && s.starSlots.every((slot) => slot !== null)) {
            ev.preventDefault();
            s.handleCheckStar();
          } else if (s.starChecked !== 'idle') {
            ev.preventDefault();
            s.handleNextStar();
          }
        }
      } else if (
        s.activeTab === 'blitz' &&
        s.blitzPhase === 'playing' &&
        s.currentBlitz &&
        s.blitzPicked === null
      ) {
        if (ev.key >= '1' && ev.key <= '4') {
          const ch = s.blitzChoices[Number(ev.key) - 1];
          if (ch) {
            ev.preventDefault();
            s.handleBlitzAnswer(ch);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const starTimerColor = starTimeRatio > 0.5 ? nihongoTheme.colors.success : starTimeRatio > 0.25 ? nihongoTheme.colors.warning : nihongoTheme.colors.danger;

  const blitzTimerColor = blitzQTimeRatio > 0.5 ? nihongoTheme.colors.success : blitzQTimeRatio > 0.25 ? nihongoTheme.colors.warning : nihongoTheme.colors.danger;

  const filterProgressPct =
    filteredPoints.length > 0
      ? Math.round((filteredMasteredCount / filteredPoints.length) * 100)
      : 0;

  return (
    <AppShell>
      <TopHeader
        mode="subpage"
        title="Ngữ pháp JLPT"
        onBack={() => router.replace('/practice')}
      />

      {/* Mode Tabs — Single Compact Segmented Row */}
      <View style={styles.tabsRow}>
        {(
          [
            ['library', 'Kho mẫu'],
            ['star', 'Xếp câu ★'],
            ['blitz', 'Blitz 60s'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            style={[styles.tabPill, activeTab === key && styles.tabPillActive]}
            onPress={() => {
              recordMeaningfulStudyAction(`grammar_tab_${key}`);
              setActiveTab(key);
            }}
          >
            {key === 'star' ? (
              <StarPuzzleIcon size={14} color={activeTab === key ? '#FFFFFF' : nihongoTheme.colors.warning} />
            ) : key === 'blitz' ? (
              <LightningBoltIcon size={14} color={activeTab === key ? '#FFFFFF' : nihongoTheme.colors.indigo} />
            ) : null}
            <Text style={[styles.tabText, activeTab === key && styles.tabTextActive]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Level Filter Strip — Single Horizontal Scroll Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.levelScroll}
        contentContainerStyle={styles.levelRow}
      >
        {LEVELS.map((lv) => {
          const active = levelFilter === lv;
          return (
            <Pressable
              key={lv}
              style={[styles.lvChip, active && styles.lvChipActive]}
              onPress={() => {
                setLevelFilter(lv);
                if (activeTab === 'star') startStarRound(lv);
              }}
            >
              <Text style={[styles.lvText, active && styles.lvTextActive]}>
                {lv === 'ALL' ? `Tất cả (${levelCounts.ALL})` : `${lv} (${levelCounts[lv]})`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loadingCatalog && grammarPoints.length === 0 ? (
        <View style={styles.card}>
          <ActivityIndicator color={nihongoTheme.colors.accent} />
          <Text style={styles.summarySub}>Đang tải thư viện ngữ pháp JLPT từ máy chủ...</Text>
        </View>
      ) : catalogError && grammarPoints.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.summaryTitle}>Không tải được dữ liệu ngữ pháp</Text>
          <Text style={styles.summarySub}>{catalogError}</Text>
          <Pressable style={styles.outlineBtn} onPress={() => void loadGrammarCatalog()}>
            <Text style={styles.outlineBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : activeTab === 'library' ? (
        <View style={styles.sectionGap}>
          <View style={styles.summaryCard}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={styles.summaryTitle}>
                  Đã thuộc {totalMasteredCount} / {grammarPoints.length} mẫu
                  {activeFilterCount > 0 ? ` · Đang lọc: ${filteredPoints.length}` : ''}
                </Text>
                <View style={styles.libProgressTrack}>
                  <View style={[styles.libProgressFill, { width: `${filterProgressPct}%` }]} />
                </View>
              </View>
              <Pressable style={styles.quickGameBtn} onPress={() => setActiveTab('star')}>
                <Text style={styles.quickGameText}>Xếp câu ★ →</Text>
              </Pressable>
            </View>

            <View style={styles.searchFilterRow}>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm mẫu ngữ pháp (vd: うちに, ために)..."
                placeholderTextColor={nihongoTheme.colors.textMuted}
                style={styles.searchInputFlex}
              />
              <Pressable
                style={[styles.filterTriggerBtn, activeFilterCount > 0 && styles.filterTriggerBtnActive]}
                onPress={() => setFilterModalOpen(true)}
                accessibilityLabel="Mở bộ lọc ngữ pháp"
              >
                <FilterIcon
                  size={15}
                  color={activeFilterCount > 0 ? nihongoTheme.colors.accentHover : nihongoTheme.colors.textPrimary}
                />
                <Text
                  style={[
                    styles.filterTriggerText,
                    activeFilterCount > 0 && styles.filterTriggerTextActive,
                  ]}
                >
                  Lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Text>
              </Pressable>
            </View>

            {activeFilterCount > 0 ? (
              <View style={styles.activeFiltersRow}>
                {categoryFilter !== 'all' ? (
                  <View style={styles.activeFilterPill}>
                    <Text style={styles.activeFilterText}>{CATEGORY_LABEL_MAP[categoryFilter]}</Text>
                  </View>
                ) : null}
                {progressFilter !== 'all' ? (
                  <View style={styles.activeFilterPill}>
                    <Text style={styles.activeFilterText}>
                      {progressFilter === 'new' ? 'Mới' : progressFilter === 'learning' ? 'Đang ôn' : 'Đã thuộc'}
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => {
                    setCategoryFilter('all');
                    setProgressFilter('all');
                  }}
                >
                  <Text style={styles.clearFiltersLink}>Xóa lọc</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <Modal
            visible={filterModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setFilterModalOpen(false)}
          >
            <Pressable style={styles.filterModalOverlay} onPress={() => setFilterModalOpen(false)}>
              <Pressable style={styles.filterModalCard} onPress={(e) => e.stopPropagation()}>
                <View style={styles.filterModalHeader}>
                  <Text style={styles.filterModalTitle}>Bộ lọc ngữ pháp</Text>
                  <Pressable onPress={() => setFilterModalOpen(false)}>
                    <Text style={styles.filterModalClose}>Đóng</Text>
                  </Pressable>
                </View>

                <Text style={styles.filterModalLabel}>Nhóm ý nghĩa</Text>
                <View style={styles.subFilterRow}>
                  <Pressable
                    style={[styles.subChip, categoryFilter === 'all' && styles.subChipActive]}
                    onPress={() => setCategoryFilter('all')}
                  >
                    <Text style={[styles.subChipText, categoryFilter === 'all' && styles.subChipTextActive]}>
                      Tất cả nhóm
                    </Text>
                  </Pressable>
                  {GRAMMAR_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat.key}
                      style={[styles.subChip, categoryFilter === cat.key && styles.subChipActive]}
                      onPress={() => setCategoryFilter(cat.key)}
                    >
                      <Text
                        style={[styles.subChipText, categoryFilter === cat.key && styles.subChipTextActive]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.filterModalLabel}>Trạng thái học</Text>
                <View style={styles.subFilterRow}>
                  {(
                    [
                      ['all', 'Tất cả trạng thái'],
                      ['new', 'Mới'],
                      ['learning', 'Đang ôn'],
                      ['mastered', 'Đã thuộc'],
                    ] as const
                  ).map(([pKey, pLabel]) => (
                    <Pressable
                      key={pKey}
                      style={[styles.progChip, progressFilter === pKey && styles.progChipActive]}
                      onPress={() => setProgressFilter(pKey)}
                    >
                      <Text
                        style={[
                          styles.progChipText,
                          progressFilter === pKey && styles.progChipTextActive,
                        ]}
                      >
                        {pLabel}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.filterModalActions}>
                  <Pressable
                    style={styles.filterResetBtn}
                    onPress={() => {
                      setCategoryFilter('all');
                      setProgressFilter('all');
                    }}
                  >
                    <Text style={styles.filterResetText}>Đặt lại</Text>
                  </Pressable>
                  <Pressable
                    style={styles.filterApplyBtn}
                    onPress={() => setFilterModalOpen(false)}
                  >
                    <Text style={styles.filterApplyText}>Xem {filteredPoints.length} mẫu</Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

          {filteredPoints.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.summaryTitle}>Không tìm thấy mẫu ngữ pháp phù hợp</Text>
              <Text style={styles.summarySub}>
                Thử xóa bớt từ khóa tìm kiếm hoặc chọn lại &ldquo;Tất cả nhóm&rdquo;.
              </Text>
              <Pressable
                style={styles.outlineBtn}
                onPress={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setProgressFilter('all');
                }}
              >
                <Text style={styles.outlineBtnText}>Đặt lại bộ lọc</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {displayedPoints.map((g) => {
                const mark = progressMap[g.id] ?? 'new';
                const lvTheme = LEVEL_COLORS[g.level];
                return (
                  <View key={g.id} style={styles.grammarCard}>
                    <View style={styles.rowBetween}>
                      <View style={styles.badgePairRow}>
                        <View style={[styles.levelTag, { backgroundColor: lvTheme.bg }]}>
                          <Text style={[styles.levelTagText, { color: lvTheme.text }]}>{g.level}</Text>
                        </View>
                        <View style={styles.catTag}>
                          <Text style={styles.catTagText}>{CATEGORY_LABEL_MAP[g.category]}</Text>
                        </View>
                      </View>

                      <View style={styles.markRow}>
                        {(
                          [
                            ['new', 'Mới'],
                            ['learning', 'Đang ôn'],
                            ['mastered', 'Đã thuộc'],
                          ] as const
                        ).map(([mKey, mLabel]) => (
                          <Pressable
                            key={mKey}
                            style={[
                              styles.markBtn,
                              mark === mKey &&
                                (mKey === 'mastered' ? styles.markBtnMastered : styles.markBtnActive),
                            ]}
                            onPress={() => setPointProgress(g.id, mKey)}
                          >
                            <Text
                              style={[
                                styles.markBtnText,
                                mark === mKey &&
                                  (mKey === 'mastered'
                                    ? styles.markTextMastered
                                    : styles.markTextActive),
                              ]}
                            >
                              {mLabel}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>

                    <Text style={styles.patternTitle}>{g.pattern}</Text>
                    <View style={styles.structureBox}>
                      <Text style={styles.structureBadge}>Công thức: {g.structure}</Text>
                    </View>
                    <Text style={styles.meaningVi}>{g.meaningVi}</Text>
                    <Text style={styles.nuanceVi}>Lưu ý: {g.nuanceVi}</Text>

                    <View style={styles.examplesBox}>
                      {g.examples.map((ex, idx) => (
                        <View key={idx} style={styles.exRow}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.exJa}>{ex.ja}</Text>
                            <Text style={styles.exReading}>{ex.reading}</Text>
                            <Text style={styles.exVi}>{ex.vi}</Text>
                          </View>
                          <Pressable
                            style={styles.ttsBtn}
                            onPress={() => {
                              recordMeaningfulStudyAction('grammar_listen');
                              void speakJapanese(ex.ja);
                            }}
                          >
                            <VolumeIcon size={15} color={nihongoTheme.colors.accentHover} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })}

              {visibleCount < filteredPoints.length ? (
                <Pressable
                  style={styles.loadMoreBtn}
                  onPress={() => setVisibleCount((c) => c + 20)}
                >
                  <Text style={styles.loadMoreText}>
                    Xem thêm +20 mẫu (còn {filteredPoints.length - visibleCount} mẫu)
                  </Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : activeTab === 'star' ? (
        <View style={styles.sectionGap}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Số câu mỗi lượt:</Text>
            <View style={styles.subFilterRow}>
              {([5, 10, 15] as const).map((sz) => {
                const active = starRoundSize === sz;
                return (
                  <Pressable
                    key={sz}
                    style={[styles.subChip, active && styles.subChipActive]}
                    onPress={() => {
                      setStarRoundSize(sz);
                      startStarRound(levelFilter, sz);
                    }}
                  >
                    <Text style={[styles.subChipText, active && styles.subChipTextActive]}>
                      {sz} câu
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {starRoundDone ? (
            <View style={styles.card}>
              <Text style={styles.doneTitle}>Hoàn thành vòng Xếp Câu Dấu Sao!</Text>
              <Text style={styles.doneScore}>
                Đúng {starCorrectCount} / {starRoundQuestions.length} câu · {starScore} điểm
              </Text>
              {starKsMsg ? (
                <View style={styles.ksBanner}>
                  <CoinKsIcon size={15} color={nihongoTheme.colors.accentHover} />
                  <Text style={styles.ksBannerText}>{starKsMsg}</Text>
                </View>
              ) : null}
              <Pressable
                style={styles.primaryBtn}
                onPress={() => startStarRound(levelFilter, starRoundSize)}
              >
                <Text style={styles.primaryBtnText}>
                  Chơi vòng mới ({starRoundSize} câu khác) →
                </Text>
              </Pressable>
            </View>
          ) : currentStar ? (
            <Animated.View
              style={[
                styles.card,
                isPhone && styles.cardPhone,
                {
                  opacity: starCardEnterAnim,
                  transform: [
                    { translateX: starShakeAnim },
                    {
                      translateY: starCardEnterAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [10, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {/* Floating score popup */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.floatPopup,
                  starFloatOk ? styles.floatOk : styles.floatMiss,
                  { opacity: starFloatOpacity, transform: [{ translateY: starFloatY }] },
                ]}
              >
                <Text style={styles.floatPopupText}>{starFloatText}</Text>
              </Animated.View>

              <View style={styles.rowBetween}>
                <View style={styles.badgePairRow}>
                  <View style={styles.levelTag}>
                    <Text style={styles.levelTagText}>
                      {currentStar.level} · Câu {starIdx + 1}/{starRoundQuestions.length}
                    </Text>
                  </View>
                  {starCombo >= 2 ? (
                    <View style={styles.comboPill}>
                      <Text style={styles.comboText}>Chuỗi ×{starCombo}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.starRightHud}>
                  <View style={styles.switchMiniRow}>
                    <Text style={styles.switchMiniText}>Phản xạ {STAR_LIMIT_SEC}s</Text>
                    <Switch
                      value={starReflexMode}
                      onValueChange={(v) => {
                        setStarReflexMode(v);
                        if (v) resetStarTimer();
                      }}
                      trackColor={{ false: nihongoTheme.colors.trackNeutral, true: nihongoTheme.colors.warning }}
                    />
                  </View>
                  <Text style={styles.scoreLabel}>Điểm: {starScore}</Text>
                </View>
              </View>

              {starReflexMode ? (
                <View style={styles.qTimerWrap}>
                  <View style={styles.rowBetween}>
                    <View style={styles.timerLabelRow}>
                      <ClockIcon size={13} color={starTimerColor} />
                      <Text style={[styles.qTimerLabel, { color: starTimerColor }]}>
                        Thời gian câu này: {starTimeLeftSec}s
                      </Text>
                    </View>
                    {starTimeRatio > 0.5 && starChecked === 'idle' ? (
                      <Text style={styles.fastBonusHint}>Cửa sổ +10đ phản xạ nhanh</Text>
                    ) : null}
                  </View>
                  <SmoothProgressBar
                    progress={starTimerAnim}
                    color={starTimerColor}
                    trackColor={nihongoTheme.colors.trackNeutral}
                    height={7}
                    borderRadius={5}
                  />
                </View>
              ) : null}

              <Text style={styles.starMeaning}>{currentStar.meaningVi}</Text>
              <Text style={styles.starInstruction}>
                {isPhone
                  ? 'Chạm 4 mảnh bên dưới để xếp thành câu đúng:'
                  : 'Chạm 4 mảnh bên dưới để xếp thành câu đúng (phím 1–4 chọn nhanh, Backspace hoàn tác, Enter kiểm tra):'}
              </Text>

              <View style={styles.sentenceFrame}>
                <Text style={styles.frameEdge}>{currentStar.prefixJa}</Text>
                {starSlots.map((slot, sIdx) => {
                  const isStarSlot = sIdx === currentStar.starIndex;
                  return (
                    <Pressable
                      key={sIdx}
                      hitSlop={4}
                      style={[
                        styles.slotBox,
                        isPhone && styles.slotBoxPhone,
                        isStarSlot && styles.slotBoxStar,
                        slot && styles.slotBoxFilled,
                        starChecked === 'correct' && styles.slotCorrect,
                        starChecked === 'wrong' && styles.slotWrong,
                      ]}
                      onPress={() => handleRemoveStarSlot(sIdx)}
                    >
                      <Text style={styles.slotText}>
                        {slot ? slot.text : isStarSlot ? '★' : `(${sIdx + 1})`}
                      </Text>
                    </Pressable>
                  );
                })}
                <Text style={styles.frameEdge}>{currentStar.suffixJa}</Text>
              </View>

              <View style={styles.bankWrap}>
                {starOptions.map((chip) => (
                  <Pressable
                    key={chip.id}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.bankChip,
                      isPhone && styles.bankChipPhone,
                      pressed && styles.chipPressed,
                    ]}
                    onPress={() => handlePickStarChip(chip)}
                  >
                    {!isPhone ? <Text style={styles.bankKeyHint}>{chip.keyNum}</Text> : null}
                    <Text style={styles.bankChipText}>{chip.text}</Text>
                  </Pressable>
                ))}
              </View>

              {starChecked !== 'idle' ? (
                <View
                  style={[
                    styles.feedbackCard,
                    starChecked === 'correct' ? styles.feedbackOk : styles.feedbackBad,
                  ]}
                >
                  <Text style={styles.feedbackTitle}>
                    {starChecked === 'correct'
                      ? '✓ Chính xác! Vị trí ★ là: ' + currentStar.parts[currentStar.starIndex]
                      : starTimedOut
                        ? `Hết giờ! Thứ tự đúng: ${currentStar.prefixJa} ${currentStar.parts.join(' | ')} ${currentStar.suffixJa}`
                        : `✗ Thứ tự đúng: ${currentStar.prefixJa} ${currentStar.parts.join(' | ')} ${currentStar.suffixJa}`}
                  </Text>
                  <Text style={styles.feedbackBody}>{currentStar.explanationVi}</Text>
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                {starChecked === 'idle' ? (
                  <>
                    <Pressable
                      style={styles.outlineBtn}
                      onPress={() => prepareStarQuestion(currentStar)}
                    >
                      <ResetIcon size={14} color={nihongoTheme.colors.textPrimary} />
                      <Text style={styles.outlineBtnText}>Xếp lại</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.primaryBtn,
                        { flex: 1 },
                        starSlots.some((s) => s === null) && styles.btnDisabled,
                      ]}
                      disabled={starSlots.some((s) => s === null)}
                      onPress={handleCheckStar}
                    >
                      <Text
                        style={[
                          styles.primaryBtnText,
                          starSlots.some((s) => s === null) && styles.primaryBtnTextDisabled,
                        ]}
                      >
                        Kiểm tra đáp án
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={handleNextStar}>
                    <Text style={styles.primaryBtnText}>
                      {starIdx + 1 >= starRoundQuestions.length
                        ? 'Xem tổng kết & Nhận Xu KS →'
                        : 'Câu tiếp theo →'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </Animated.View>
          ) : null}
        </View>
      ) : (
        <View style={styles.sectionGap}>
          {blitzPhase === 'setup' ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Bắn Trợ Từ &amp; Chia Thể 60s</Text>
                <View style={styles.levelTag}>
                  <Text style={styles.levelTagText}>Kỷ lục: {blitzBest}đ</Text>
                </View>
              </View>
              <Text style={styles.summarySub}>
                60 giây · 3 tim · {BLITZ_Q_LIMIT_SEC}s mỗi câu.
              </Text>

              <Text style={styles.label}>Chọn nội dung luyện</Text>
              <View style={styles.tabsRow}>
                {(
                  [
                    ['mixed', 'Trộn cả 2'],
                    ['particle', 'Trợ từ (は/が/で/に...)'],
                    ['conjugation', 'Chia thể động từ/tính từ'],
                  ] as const
                ).map(([mKey, mLabel]) => (
                  <Pressable
                    key={mKey}
                    style={[styles.lvChip, blitzMode === mKey && styles.lvChipActive]}
                    onPress={() => setBlitzMode(mKey)}
                  >
                    <Text style={[styles.lvText, blitzMode === mKey && styles.lvTextActive]}>
                      {mLabel}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Pressable style={[styles.primaryBtn, { backgroundColor: nihongoTheme.colors.indigo }]} onPress={startBlitz}>
                <Text style={styles.primaryBtnText}>Bắt đầu 60 giây</Text>
              </Pressable>
            </View>
          ) : blitzPhase === 'playing' && currentBlitz ? (
            <Animated.View
              style={[
                styles.card,
                isPhone && styles.cardPhone,
                {
                  opacity: blitzCardEnterAnim,
                  transform: [
                    { translateX: blitzShakeAnim },
                    {
                      translateY: blitzCardEnterAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [10, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {/* Floating score popup */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.floatPopup,
                  blitzFloatTone === 'fast'
                    ? styles.floatFast
                    : blitzFloatTone === 'miss'
                      ? styles.floatMiss
                      : styles.floatOk,
                  { opacity: blitzFloatOpacity, transform: [{ translateY: blitzFloatY }] },
                ]}
              >
                <Text style={styles.floatPopupText}>{blitzFloatText}</Text>
              </Animated.View>

              <View style={styles.hudRow}>
                <View style={styles.hudPill}>
                  <ClockIcon size={13} color={nihongoTheme.colors.textPrimary} />
                  <Text style={styles.hudText}>{blitzTimeLeft}s</Text>
                </View>
                <View style={styles.hudPill}>
                  <View style={styles.heartsRow}>
                    {[0, 1, 2].map((i) => (
                      <HeartIcon
                        key={i}
                        size={14}
                        color={i < blitzHearts ? nihongoTheme.colors.danger : nihongoTheme.colors.trackNeutral}
                        filled={i < blitzHearts}
                      />
                    ))}
                  </View>
                </View>
                <View style={[styles.hudPill, blitzCombo >= 3 && styles.hudFever]}>
                  <Text style={styles.hudText}>
                    {blitzScore}đ {blitzCombo >= 2 ? `· Combo ×${blitzCombo}` : ''}
                  </Text>
                </View>
                <Pressable onPress={() => finishBlitz(blitzScore, 'manual')}>
                  <Text style={styles.stopText}>Kết thúc</Text>
                </Pressable>
              </View>

              {/* 8s Per-Question Reflex Bar */}
              <View style={styles.qTimerWrap}>
                <View style={styles.rowBetween}>
                  <View style={styles.timerLabelRow}>
                    <LightningBoltIcon size={13} color={blitzTimerColor} />
                    <Text style={[styles.qTimerLabel, { color: blitzTimerColor }]}>
                      Phản xạ câu: {blitzQTimeLeftSec.toFixed(1)}s / {BLITZ_Q_LIMIT_SEC}s
                    </Text>
                  </View>
                  {blitzQTimeRatio > 0.56 && blitzPicked === null ? (
                    <Text style={styles.fastBonusHint}>Cửa sổ +5đ Siêu tốc</Text>
                  ) : null}
                </View>
                <SmoothProgressBar
                  progress={blitzQTimerAnim}
                  color={blitzTimerColor}
                  trackColor={nihongoTheme.colors.trackNeutral}
                  height={7}
                  borderRadius={5}
                />
              </View>

              <View style={styles.levelTag}>
                <Text style={styles.levelTagText}>
                  {currentBlitz.level} · {currentBlitz.kind === 'particle' ? 'Trợ từ' : 'Chia thể'}
                </Text>
              </View>
              <Text style={styles.blitzPrompt}>{currentBlitz.promptMain}</Text>
              <Text style={styles.blitzSub}>{currentBlitz.promptSub}</Text>
              <Text style={styles.blitzMeaning}>Nghĩa: {currentBlitz.meaningVi}</Text>

              <View style={styles.choicesGrid}>
                {blitzChoices.map((ch, idx) => {
                  const picked = blitzPicked === ch;
                  const isCorrect = ch === currentBlitz.correct;
                  const showOk = blitzPicked !== null && isCorrect;
                  const showWrong = blitzPicked !== null && picked && !isCorrect;
                  return (
                    <Pressable
                      key={ch}
                      hitSlop={4}
                      style={({ pressed }) => [
                        styles.blitzChoiceBtn,
                        isPhone && styles.blitzChoiceBtnPhone,
                        showOk && styles.blitzChoiceOk,
                        showWrong && styles.blitzChoiceBad,
                        pressed && blitzPicked === null && styles.chipPressed,
                      ]}
                      disabled={blitzPicked !== null}
                      onPress={() => handleBlitzAnswer(ch)}
                    >
                      {!isPhone ? <Text style={styles.choiceNumHint}>{idx + 1}</Text> : null}
                      <Text style={styles.blitzChoiceText}>{ch}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {blitzTip ? (
                <View style={styles.tipBox}>
                  <Text style={styles.tipText}>{blitzTip}</Text>
                </View>
              ) : null}
            </Animated.View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.doneTitle}>
                {blitzEndReason === 'hearts'
                  ? 'Hết 3 tim!'
                  : blitzEndReason === 'manual'
                    ? 'Đã kết thúc lượt chơi!'
                    : 'Hết 60 giây!'}{' '}
                Tổng điểm: {blitzScore}
              </Text>
              <Text style={styles.doneScore}>Kỷ lục cá nhân: {blitzBest} điểm</Text>
              {blitzKsMsg ? (
                <View style={styles.ksBanner}>
                  <CoinKsIcon size={15} color={nihongoTheme.colors.warningText} />
                  <Text style={styles.ksBannerText}>{blitzKsMsg}</Text>
                </View>
              ) : null}

              {blitzMissed.length > 0 ? (
                <View style={styles.missedSection}>
                  <Text style={styles.label}>Ôn lại các câu vừa sai / quá giờ ({blitzMissed.length})</Text>
                  {blitzMissed.map((m) => (
                    <View key={m.id} style={styles.missedRow}>
                      <Text style={styles.missedPrompt}>{m.promptMain}</Text>
                      <Text style={styles.missedAns}>
                        Đúng: {m.correct} — {m.tipVi}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.summarySub}>Tuyệt vời! Bạn không sai câu nào trong lượt vừa rồi.</Text>
              )}

              <View style={styles.actionsRow}>
                <Pressable style={styles.outlineBtn} onPress={() => setBlitzPhase('setup')}>
                  <Text style={styles.outlineBtnText}>Đổi chế độ</Text>
                </Pressable>
                <Pressable
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: nihongoTheme.colors.indigo }]}
                  onPress={startBlitz}
                >
                  <Text style={styles.primaryBtnText}>Chơi lại 60s</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  tabPill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  tabPillActive: {
    backgroundColor: nihongoTheme.colors.accent,
    borderColor: nihongoTheme.colors.accent,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  levelScroll: {
    flexGrow: 0,
    marginBottom: 12,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 4,
  },
  lvChip: {
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  lvChipActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderColor: nihongoTheme.colors.accent,
  },
  lvText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  lvTextActive: {
    color: nihongoTheme.colors.accentHover,
  },
  sectionGap: {
    gap: 12,
  },
  summaryCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
    gap: 10,
    ...nihongoTheme.shadow.card,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  summarySub: {
    fontSize: 13,
    lineHeight: 19,
    color: nihongoTheme.colors.textSecondary,
  },
  libProgressTrack: {
    height: 7,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 4,
  },
  libProgressFill: {
    height: '100%',
    backgroundColor: nihongoTheme.colors.success,
    borderRadius: 4,
  },
  quickGameBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  quickGameText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInputFlex: {
    flex: 1,
    minWidth: 0,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: nihongoTheme.colors.textPrimary,
  },
  filterTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterTriggerBtnActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderColor: nihongoTheme.colors.accent,
  },
  filterTriggerText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  filterTriggerTextActive: {
    color: nihongoTheme.colors.accentHover,
  },
  activeFiltersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  activeFilterPill: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activeFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  clearFiltersLink: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
    paddingHorizontal: 4,
  },
  filterModalOverlay: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  filterModalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 18,
    gap: 12,
    ...nihongoTheme.shadow.dock,
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  filterModalClose: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  filterModalLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textSecondary,
  },
  filterModalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  filterResetBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: nihongoTheme.radius.button,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
  },
  filterResetText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  filterApplyBtn: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterApplyText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subChip: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  subChipActive: {
    backgroundColor: nihongoTheme.colors.accent,
    borderColor: nihongoTheme.colors.accent,
  },
  subChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  subChipTextActive: {
    color: '#FFFFFF',
  },
  progChip: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  progChipActive: {
    backgroundColor: nihongoTheme.colors.textPrimary,
  },
  progChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  progChipTextActive: {
    color: '#FFFFFF',
  },
  grammarCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 16,
    gap: 8,
    ...nihongoTheme.shadow.card,
  },
  badgePairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  levelTag: {
    alignSelf: 'flex-start',
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  levelTagText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  catTag: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  catTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  markRow: {
    flexDirection: 'row',
    gap: 5,
  },
  markBtn: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  markBtnActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
  },
  markBtnMastered: {
    backgroundColor: nihongoTheme.colors.successBg,
  },
  markBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  markTextActive: {
    color: nihongoTheme.colors.accentHover,
  },
  markTextMastered: {
    color: nihongoTheme.colors.successText,
  },
  patternTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  structureBox: {
    alignSelf: 'flex-start',
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  structureBadge: {
    fontSize: 12.5,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  meaningVi: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  nuanceVi: {
    fontSize: 12.5,
    lineHeight: 18,
    color: nihongoTheme.colors.textSecondary,
  },
  examplesBox: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginTop: 4,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  exJa: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  exReading: {
    fontSize: 11.5,
    color: nihongoTheme.colors.accentHover,
  },
  exVi: {
    fontSize: 12.5,
    color: nihongoTheme.colors.textSecondary,
  },
  ttsBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreBtn: {
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    alignItems: 'center',
  },
  loadMoreText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  card: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 18,
    gap: 12,
    position: 'relative',
    ...nihongoTheme.shadow.card,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  floatPopup: {
    position: 'absolute',
    right: 18,
    top: 10,
    zIndex: 20,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  floatOk: {
    backgroundColor: nihongoTheme.colors.success,
  },
  floatFast: {
    backgroundColor: nihongoTheme.colors.indigo,
  },
  floatMiss: {
    backgroundColor: nihongoTheme.colors.danger,
  },
  floatPopupText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  comboPill: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  comboText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: nihongoTheme.colors.warningText,
  },
  starRightHud: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  switchMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  switchMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  scoreLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  qTimerWrap: {
    gap: 5,
  },
  timerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  qTimerLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  fastBonusHint: {
    fontSize: 11,
    fontWeight: '800',
    color: nihongoTheme.colors.indigoText,
    backgroundColor: nihongoTheme.colors.indigoBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: nihongoTheme.radius.pill,
  },
  qTimerTrack: {
    height: 6,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: 4,
    overflow: 'hidden',
  },
  qTimerFill: {
    height: '100%',
    borderRadius: 4,
  },
  starMeaning: {
    fontSize: 16.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  starInstruction: {
    fontSize: 12.5,
    color: nihongoTheme.colors.textSecondary,
  },
  sentenceFrame: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
  },
  frameEdge: {
    fontSize: 16,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  slotBox: {
    minWidth: 74,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: nihongoTheme.colors.borderWarm,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  slotBoxStar: {
    borderColor: nihongoTheme.colors.accent,
    backgroundColor: nihongoTheme.colors.accentSoft,
  },
  slotBoxFilled: {
    borderStyle: 'solid',
    borderColor: nihongoTheme.colors.textPrimary,
  },
  slotCorrect: {
    borderColor: nihongoTheme.colors.successText,
    backgroundColor: nihongoTheme.colors.successBg,
  },
  slotWrong: {
    borderColor: nihongoTheme.colors.danger,
    backgroundColor: nihongoTheme.colors.dangerBg,
  },
  slotText: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  bankWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bankChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.accent,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipPressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.9,
  },
  bankKeyHint: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 18,
    fontSize: 10.5,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  bankChipText: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.accentHover,
  },
  feedbackCard: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  feedbackOk: {
    backgroundColor: nihongoTheme.colors.successBg,
  },
  feedbackBad: {
    backgroundColor: nihongoTheme.colors.dangerBg,
  },
  feedbackTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  feedbackBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: nihongoTheme.colors.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  primaryBtnTextDisabled: {
    color: nihongoTheme.colors.textMuted,
  },
  btnDisabled: {
    backgroundColor: nihongoTheme.colors.trackNeutral,
    opacity: 1,
  },
  outlineBtn: {
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    backgroundColor: '#FFFFFF',
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  doneTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  doneScore: {
    fontSize: 15,
    fontWeight: '700',
    color: nihongoTheme.colors.accentHover,
  },
  ksBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  ksBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: nihongoTheme.colors.warningText,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textSecondary,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  hudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  heartsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hudFever: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderColor: nihongoTheme.colors.warning,
  },
  hudText: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  stopText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: nihongoTheme.colors.dangerText,
  },
  blitzPrompt: {
    fontSize: 22,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    marginTop: 4,
  },
  blitzSub: {
    fontSize: 13,
    color: nihongoTheme.colors.accentHover,
    fontWeight: '700',
  },
  blitzMeaning: {
    fontSize: 14,
    color: nihongoTheme.colors.textSecondary,
  },
  choicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 4,
  },
  blitzChoiceBtn: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  choiceNumHint: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    textAlign: 'center',
    lineHeight: 20,
    fontSize: 11.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textSecondary,
  },
  blitzChoiceOk: {
    backgroundColor: nihongoTheme.colors.successBg,
    borderColor: nihongoTheme.colors.successText,
  },
  blitzChoiceBad: {
    backgroundColor: nihongoTheme.colors.dangerBg,
    borderColor: nihongoTheme.colors.danger,
  },
  blitzChoiceText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  tipBox: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: 12,
    padding: 11,
  },
  tipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
    lineHeight: 18,
  },
  missedSection: {
    gap: 8,
  },
  missedRow: {
    backgroundColor: nihongoTheme.colors.dangerBg,
    borderRadius: 12,
    padding: 10,
    gap: 3,
  },
  missedPrompt: {
    fontSize: 13.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  missedAns: {
    fontSize: 12,
    color: nihongoTheme.colors.dangerText,
    fontWeight: '600',
  },
  cardPhone: {
    padding: 13,
    gap: 10,
    borderRadius: 18,
  },
  slotBoxPhone: {
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bankChipPhone: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  blitzChoiceBtnPhone: {
    minHeight: 52,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
});
