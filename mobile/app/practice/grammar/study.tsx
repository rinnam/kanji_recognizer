import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppShell } from '../../../src/components/AppShell';
import { setBottomDockHidden } from '../../../src/components/bottom-dock-visibility';
import { CatFrame } from '../../../src/CatFrame';
import { TopHeader } from '../../../src/components/TopHeader';
import {
  HeartIcon,
  ResetIcon,
  VolumeIcon,
} from '../../../src/components/AppIcons';
import { nihongoTheme } from '../../../src/theme/nihongo-theme';
import {
  fetchAndMergeGrammarProgress,
  fetchPublicGrammarCatalog,
  getCachedGrammarCatalogSync,
  GRAMMAR_CATEGORIES,
  saveAndSyncGrammarProgress,
  type GrammarBlitzQuestion,
  type GrammarCategory,
  type GrammarPoint,
  type JlptLevelFilter,
  type StarSentenceQuestion,
} from '../../../src/features/grammar/grammar-api';
import { getUserScopedKey, getUserScopedKeySync } from '../../../src/features/auth/auth-store';
import { claimDailyGameReward } from '../../../src/features/membership/membership-store';
import { recordMeaningfulStudyAction } from '../../../src/features/study-tracker/use-study-tracker';
import { hapticError, hapticSuccess, hapticTap } from '../../../src/utils/haptics';
import { useIsOnline } from '../../../src/utils/network-status';
import { speakJapanese } from '../../../src/utils/speak-japanese';

type StudyMode = 'flashcard' | 'star' | 'blitz';
type ProgressMark = 'new' | 'learning' | 'mastered';
type FcStatusFilter = 'all' | 'unmastered' | 'mastered';
type BlitzContentFilter = 'all' | 'particle' | 'conjugation';

const PROGRESS_KEY = 'kanji_smart_grammar_progress_v1';
const BLITZ_BEST_KEY = 'kanji_smart_grammar_blitz_best_v1';
const LEVELS: JlptLevelFilter[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
const STAR_COUNTS = [5, 10, 15, 20] as const;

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

function readInitialProgressSync(): Record<string, ProgressMark> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(getUserScopedKeySync(PROGRESS_KEY));
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, ProgressMark>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

export default function GrammarStudyScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;
  const { isOnline } = useIsOnline();
  const params = useLocalSearchParams<{ mode?: string }>();

  const [mode, setMode] = useState<StudyMode>(
    params.mode === 'star' ? 'star' : params.mode === 'blitz' ? 'blitz' : 'flashcard',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  const initialCatalog = useRef(getCachedGrammarCatalogSync()).current;
  const [points, setPoints] = useState<GrammarPoint[]>(() => initialCatalog?.points ?? []);
  const [starSentences, setStarSentences] = useState<StarSentenceQuestion[]>(
    () => initialCatalog?.starSentences ?? [],
  );
  const [particleBlitz, setParticleBlitz] = useState<GrammarBlitzQuestion[]>(
    () => initialCatalog?.particleBlitz ?? [],
  );
  const [conjugationBlitz, setConjugationBlitz] = useState<GrammarBlitzQuestion[]>(
    () => initialCatalog?.conjugationBlitz ?? [],
  );
  const [loading, setLoading] = useState(!initialCatalog);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ── Mode 1: Flashcard State & Settings ──
  const [progressMap, setProgressMap] = useState<Record<string, ProgressMark>>(
    () => readInitialProgressSync(),
  );
  const [fcLevel, setFcLevel] = useState<JlptLevelFilter>('ALL');
  const [fcCategory, setFcCategory] = useState<'all' | GrammarCategory>('all');
  const [fcStatus, setFcStatus] = useState<FcStatusFilter>('all');
  const [fcIndex, setFcIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const flipAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(flipAnim, {
      toValue: flipped ? 1 : 0,
      friction: 8,
      tension: 65,
      useNativeDriver: true,
    }).start();
  }, [flipped, flipAnim]);

  const frontRotateY = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRotateY = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  const frontOpacity = flipAnim.interpolate({
    inputRange: [0, 0.49, 0.5, 1],
    outputRange: [1, 1, 0, 0],
  });
  const backOpacity = flipAnim.interpolate({
    inputRange: [0, 0.49, 0.5, 1],
    outputRange: [0, 0, 1, 1],
  });

  // ── Mode 2: Star Sentence State & Settings ──
  const [starLevel, setStarLevel] = useState<JlptLevelFilter>('ALL');
  const [starRoundSize, setStarRoundSize] = useState<5 | 10 | 15 | 20>(10);
  const [starRoundQuestions, setStarRoundQuestions] = useState<StarSentenceQuestion[]>([]);
  const [starIdx, setStarIdx] = useState(0);
  const [starOptions, setStarOptions] = useState<Array<{ id: number; text: string }>>([]);
  const [starSlots, setStarSlots] = useState<Array<{ id: number; text: string } | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [starChecked, setStarChecked] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [starScore, setStarScore] = useState(0);
  const [starCorrectCount, setStarCorrectCount] = useState(0);
  const [starRoundDone, setStarRoundDone] = useState(false);

  // ── Mode 3: Blitz State & Settings ──
  const [blitzLevel, setBlitzLevel] = useState<JlptLevelFilter>('ALL');
  const [blitzContent, setBlitzContent] = useState<BlitzContentFilter>('all');
  const [blitzPhase, setBlitzPhase] = useState<'ready' | 'playing' | 'summary'>('ready');
  const [blitzDeck, setBlitzDeck] = useState<GrammarBlitzQuestion[]>([]);
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzChoices, setBlitzChoices] = useState<string[]>([]);
  const [blitzPicked, setBlitzPicked] = useState<string | null>(null);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzBest, setBlitzBest] = useState(0);
  const [blitzHearts, setBlitzHearts] = useState(3);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(60);
  const [blitzTip, setBlitzTip] = useState<string | null>(null);
  const [blitzKsMsg, setBlitzKsMsg] = useState<string | null>(null);
  const blitzFeedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(
    useCallback(() => {
      setBottomDockHidden(true);
      return () => {
        setBottomDockHidden(false);
      };
    }, []),
  );

  const loadCatalogAndProgress = useCallback(async () => {
    setLoading((prev) => (points.length === 0 ? true : prev));
    setLoadError(null);
    try {
      const data = await fetchPublicGrammarCatalog('ALL');
      setPoints(data.points);
      setStarSentences(data.starSentences);
      setParticleBlitz(data.particleBlitz);
      setConjugationBlitz(data.conjugationBlitz);
    } catch (err) {
      if (points.length === 0) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Chưa có dữ liệu ngữ pháp ngoại tuyến. Hãy kết nối mạng lần đầu để tải kho mẫu.',
        );
      }
    } finally {
      setLoading(false);
    }

    try {
      const [progKey, bestKey] = await Promise.all([
        getUserScopedKey(PROGRESS_KEY),
        getUserScopedKey(BLITZ_BEST_KEY),
      ]);
      const [progRaw, bestRaw] = await Promise.all([
        AsyncStorage.getItem(progKey),
        AsyncStorage.getItem(bestKey),
      ]);
      if (progRaw) {
        const parsed = JSON.parse(progRaw) as Record<string, ProgressMark>;
        if (parsed && typeof parsed === 'object') setProgressMap(parsed);
      }
      if (bestRaw) {
        const n = Number(bestRaw);
        if (Number.isFinite(n)) setBlitzBest(n);
      }
      const mergedProg = await fetchAndMergeGrammarProgress();
      if (mergedProg) {
        setProgressMap(mergedProg);
      }
    } catch {
      // ignore storage errors
    }
  }, [points.length]);

  useFocusEffect(
    useCallback(() => {
      void loadCatalogAndProgress();
      return () => {
        if (blitzFeedbackTimer.current) clearTimeout(blitzFeedbackTimer.current);
      };
    }, [loadCatalogAndProgress]),
  );

  // ── Mode 1: Flashcard Logic ──
  const fcDeck = useMemo(() => {
    return points.filter((g) => {
      if (fcLevel !== 'ALL' && g.level !== fcLevel) return false;
      if (fcCategory !== 'all' && g.category !== fcCategory) return false;
      const mastered = progressMap[g.id] === 'mastered';
      if (fcStatus === 'mastered' && !mastered) return false;
      if (fcStatus === 'unmastered' && mastered) return false;
      return true;
    });
  }, [points, fcLevel, fcCategory, fcStatus, progressMap]);

  useEffect(() => {
    setFcIndex(0);
    setFlipped(false);
  }, [fcLevel, fcCategory, fcStatus]);

  const safeFcIndex = fcDeck.length > 0 ? fcIndex % fcDeck.length : 0;
  const currentFc = fcDeck[safeFcIndex] ?? null;

  const fcMasteredCount = useMemo(
    () => fcDeck.filter((g) => progressMap[g.id] === 'mastered').length,
    [fcDeck, progressMap],
  );
  const fcUnmasteredCount = fcDeck.length - fcMasteredCount;

  const handleMarkFlashcard = (status: 'mastered' | 'learning') => {
    if (!currentFc) return;
    hapticTap();
    recordMeaningfulStudyAction('grammar_flashcard_mark');
    const targetId = currentFc.id;
    setProgressMap((prev) => {
      const next: Record<string, ProgressMark> = { ...prev, [targetId]: status };
      void saveAndSyncGrammarProgress(next);
      return next;
    });
    setFlipped(false);
    setTimeout(() => {
      setFcIndex((prev) => (fcDeck.length > 1 ? (prev + 1) % fcDeck.length : 0));
    }, 180);
  };

  // ── Mode 2: Star Sentence Logic ──
  const prepareStarQuestion = useCallback((q: StarSentenceQuestion) => {
    const tokens = shuffleArray(q.parts.map((text, idx) => ({ id: idx, text })));
    setStarOptions(tokens);
    setStarSlots([null, null, null, null]);
    setStarChecked('idle');
  }, []);

  const startStarRound = useCallback(
    (lv: JlptLevelFilter = starLevel, count: 5 | 10 | 15 | 20 = starRoundSize) => {
      if (starSentences.length === 0) return;
      recordMeaningfulStudyAction('grammar_star_start');
      const pool = lv === 'ALL' ? starSentences : starSentences.filter((s) => s.level === lv);
      const chosen = shuffleArray(pool.length > 0 ? pool : starSentences).slice(0, count);
      setStarRoundQuestions(chosen);
      setStarIdx(0);
      setStarScore(0);
      setStarCorrectCount(0);
      setStarRoundDone(false);
      if (chosen[0]) prepareStarQuestion(chosen[0]);
    },
    [starSentences, starLevel, starRoundSize, prepareStarQuestion],
  );

  useEffect(() => {
    if (mode === 'star' && starRoundQuestions.length === 0 && starSentences.length > 0) {
      startStarRound(starLevel, starRoundSize);
    }
  }, [mode, starRoundQuestions.length, starSentences.length, starLevel, starRoundSize, startStarRound]);

  const currentStar = starRoundQuestions[starIdx] ?? null;

  const handlePickStarChip = (chip: { id: number; text: string }) => {
    if (starChecked !== 'idle') return;
    if (starSlots.some((s) => s?.id === chip.id)) return;
    const emptyIdx = starSlots.findIndex((s) => s === null);
    if (emptyIdx < 0) return;
    hapticTap();
    const next = [...starSlots];
    next[emptyIdx] = chip;
    setStarSlots(next);
  };

  const handleRemoveStarSlot = (slotIdx: number) => {
    if (starChecked !== 'idle' || !starSlots[slotIdx]) return;
    hapticTap();
    const next = [...starSlots];
    next[slotIdx] = null;
    setStarSlots(next);
  };

  const handleCheckStar = () => {
    if (!currentStar || starChecked !== 'idle') return;
    if (starSlots.some((s) => s === null)) return;
    const isOk = starSlots.every((slot, i) => slot?.text === currentStar.parts[i]);
    if (isOk) {
      hapticSuccess();
      setStarScore((s) => s + 20);
      setStarCorrectCount((c) => c + 1);
      setStarChecked('correct');
    } else {
      hapticError();
      setStarChecked('wrong');
    }
  };

  const handleNextStar = () => {
    if (starIdx + 1 >= starRoundQuestions.length) {
      setStarRoundDone(true);
      return;
    }
    const nextIdx = starIdx + 1;
    setStarIdx(nextIdx);
    const nextQ = starRoundQuestions[nextIdx];
    if (nextQ) prepareStarQuestion(nextQ);
  };

  // ── Mode 3: Blitz Logic ──
  const buildBlitzQuestion = useCallback((q: GrammarBlitzQuestion) => {
    setBlitzChoices(shuffleArray(q.choices));
    setBlitzPicked(null);
    setBlitzTip(null);
  }, []);

  const startBlitz = useCallback(
    (lv: JlptLevelFilter = blitzLevel, content: BlitzContentFilter = blitzContent) => {
      const rawPool =
        content === 'particle'
          ? particleBlitz
          : content === 'conjugation'
            ? conjugationBlitz
            : [...particleBlitz, ...conjugationBlitz];
      const filtered = lv === 'ALL' ? rawPool : rawPool.filter((q) => q.level === lv);
      const deck = shuffleArray(filtered.length > 0 ? filtered : rawPool);
      if (deck.length === 0) return;
      recordMeaningfulStudyAction('grammar_blitz_start');
      setBlitzDeck(deck);
      setBlitzIdx(0);
      setBlitzScore(0);
      setBlitzHearts(3);
      setBlitzCombo(0);
      setBlitzTimeLeft(60);
      setBlitzKsMsg(null);
      setBlitzPhase('playing');
      buildBlitzQuestion(deck[0]!);
    },
    [blitzLevel, blitzContent, particleBlitz, conjugationBlitz, buildBlitzQuestion],
  );

  const finishBlitz = useCallback(
    (finalScore: number) => {
      if (blitzFeedbackTimer.current) clearTimeout(blitzFeedbackTimer.current);
      setBlitzPhase('summary');
      if (finalScore > blitzBest) {
        setBlitzBest(finalScore);
        void getUserScopedKey(BLITZ_BEST_KEY)
          .then((k) => AsyncStorage.setItem(k, String(finalScore)))
          .catch(() => undefined);
      }
      if (finalScore >= 30 && isOnline) {
        void claimDailyGameReward('grammar_blitz', finalScore)
          .then((res) => {
            if (res.applied) {
              setBlitzKsMsg(`Nhận thưởng lần đầu hôm nay: +${res.delta} Xu KS!`);
            } else if (res.dailyGameCapReached) {
              setBlitzKsMsg('Đã đạt trần thưởng 3 game/ngày hôm nay.');
            }
          })
          .catch(() => undefined);
      }
    },
    [blitzBest, isOnline],
  );

  useEffect(() => {
    if (blitzPhase !== 'playing' || mode !== 'blitz') return;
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
  }, [blitzPhase, mode]);

  useEffect(() => {
    if (blitzPhase === 'playing' && mode === 'blitz' && blitzTimeLeft === 0) {
      finishBlitz(blitzScore);
    }
  }, [blitzPhase, mode, blitzTimeLeft, blitzScore, finishBlitz]);

  const currentBlitz = blitzDeck[blitzIdx] ?? null;

  const handleBlitzAnswer = (choice: string) => {
    if (blitzPhase !== 'playing' || !currentBlitz || blitzPicked !== null) return;
    setBlitzPicked(choice);
    const ok = choice === currentBlitz.correct;
    let nextScore = blitzScore;
    let nextHearts = blitzHearts;
    if (ok) {
      hapticSuccess();
      const nextCombo = blitzCombo + 1;
      const mult = nextCombo >= 6 ? 3 : nextCombo >= 3 ? 2 : 1;
      nextScore = blitzScore + 10 * mult;
      setBlitzScore(nextScore);
      setBlitzCombo(nextCombo);
      setBlitzTip(`Chính xác! ${currentBlitz.tipVi}`);
    } else {
      hapticError();
      nextHearts = blitzHearts - 1;
      setBlitzHearts(nextHearts);
      setBlitzCombo(0);
      setBlitzTip(`Đáp án đúng: "${currentBlitz.correct}" — ${currentBlitz.tipVi}`);
    }
    if (blitzFeedbackTimer.current) clearTimeout(blitzFeedbackTimer.current);
    blitzFeedbackTimer.current = setTimeout(() => {
      if (nextHearts <= 0) {
        finishBlitz(nextScore);
        return;
      }
      const nextIdx = (blitzIdx + 1) % Math.max(1, blitzDeck.length);
      setBlitzIdx(nextIdx);
      const nextQ = blitzDeck[nextIdx];
      if (nextQ) buildBlitzQuestion(nextQ);
    }, ok ? 650 : 1200);
  };

  const handleHeaderReset = () => {
    if (mode === 'flashcard') {
      setFcIndex(0);
      setFlipped(false);
    } else if (mode === 'star') {
      startStarRound(starLevel, starRoundSize);
    } else {
      startBlitz(blitzLevel, blitzContent);
    }
  };

  const subtitleText =
    mode === 'flashcard'
      ? `${fcDeck.length} mẫu ngữ pháp${!isOnline ? ' · Ngoại tuyến' : ''}`
      : mode === 'star'
        ? `Xếp câu ★ · ${starRoundSize} câu${!isOnline ? ' · Ngoại tuyến' : ''}`
        : `Blitz 60s · Kỷ lục ${blitzBest}đ`;

  return (
    <AppShell>
      <TopHeader
        mode="subpage"
        title="Học Ngữ pháp JLPT"
        subtitle={subtitleText}
        onBack={() => router.replace('/practice/grammar')}
        rightSlot={
          <View style={styles.headerRight}>
            <Pressable
              style={styles.headerCircleBtn}
              onPress={handleHeaderReset}
              accessibilityLabel="Làm mới"
            >
              <ResetIcon size={16} color={nihongoTheme.colors.textPrimary} />
            </Pressable>
            <Pressable
              style={styles.headerCircleBtn}
              onPress={() => setSettingsOpen(true)}
              accessibilityLabel="Cài đặt"
            >
              <Text style={styles.headerCircleGear}>⚙</Text>
            </Pressable>
          </View>
        }
      />

      {/* Segmented Control: Flashcard | Xếp câu ★ | Blitz */}
      <View style={styles.tabsRow}>
        {(
          [
            ['flashcard', 'Flashcard'],
            ['star', 'Xếp câu ★'],
            ['blitz', 'Blitz'],
          ] as const
        ).map(([key, label]) => {
          const active = mode === key;
          return (
            <Pressable
              key={key}
              style={[styles.tabPill, active && styles.tabPillActive]}
              onPress={() => setMode(key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading && points.length === 0 ? (
        <View style={styles.centerCard}>
          <ActivityIndicator color="#1E7E58" />
          <Text style={styles.centerSub}>Đang tải dữ liệu ngữ pháp...</Text>
        </View>
      ) : loadError && points.length === 0 ? (
        <View style={styles.centerCard}>
          <Text style={styles.centerTitle}>Chưa có dữ liệu ngoại tuyến</Text>
          <Text style={styles.centerSub}>{loadError}</Text>
          <Pressable style={styles.primaryBtnFull} onPress={() => void loadCatalogAndProgress()}>
            <Text style={styles.primaryBtnText}>Thử tải lại</Text>
          </Pressable>
        </View>
      ) : mode === 'flashcard' ? (
        <View style={styles.sectionGap}>
          {/* 1-row Progress Bar */}
          <View style={styles.progressWrap}>
            <View style={styles.progressTopRow}>
              <Text style={styles.progressFraction}>
                {fcDeck.length > 0 ? `${safeFcIndex + 1} / ${fcDeck.length}` : '0 / 0'}
              </Text>
              <View style={styles.dotsRow}>
                <View style={styles.dotItem}>
                  <View style={[styles.dot, { backgroundColor: '#1E7E58' }]} />
                  <Text style={styles.dotLabel}>
                    Đã thuộc: <Text style={styles.dotVal}>{fcMasteredCount}</Text>
                  </Text>
                </View>
                <View style={styles.dotItem}>
                  <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.dotLabel}>
                    Chưa thuộc: <Text style={styles.dotVal}>{fcUnmasteredCount}</Text>
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${fcDeck.length > 0 ? (fcMasteredCount / fcDeck.length) * 100 : 0}%`,
                  },
                ]}
              />
            </View>
          </View>

          {!currentFc ? (
            <View style={styles.centerCard}>
              <Text style={styles.centerTitle}>Không có mẫu ngữ pháp phù hợp</Text>
              <Text style={styles.centerSub}>Hãy bấm ⚙ để đổi bộ lọc nhóm ý nghĩa, trạng thái hoặc cấp độ.</Text>
              <Pressable style={styles.primaryBtnFull} onPress={() => setSettingsOpen(true)}>
                <Text style={styles.primaryBtnText}>Mở cài đặt lọc</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={[styles.flashcardFlipWrap, isCompact && styles.flashcardCompact]}>
                {/* Front Face */}
                <Animated.View
                  pointerEvents={flipped ? 'none' : 'auto'}
                  style={[
                    styles.flashcardFace,
                    {
                      opacity: frontOpacity,
                      transform: [{ perspective: 1200 }, { rotateY: frontRotateY }],
                    },
                  ]}
                >
                  <Pressable style={styles.flashcardFacePressable} onPress={() => setFlipped(true)}>
                    <View pointerEvents="none" style={styles.catFrameOverlay}>
                      <CatFrame color="#1E7E58" />
                    </View>

                    <View style={styles.cardTopRow}>
                      <View style={styles.badgePairRow}>
                        <View
                          style={[
                            styles.levelBadge,
                            { backgroundColor: LEVEL_COLORS[currentFc.level].bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.levelBadgeText,
                              { color: LEVEL_COLORS[currentFc.level].text },
                            ]}
                          >
                            {currentFc.level}
                          </Text>
                        </View>
                        <View style={styles.catBadge}>
                          <Text style={styles.catBadgeText} numberOfLines={1}>
                            {CATEGORY_LABEL_MAP[currentFc.category]}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={
                          progressMap[currentFc.id] === 'mastered'
                            ? styles.masteredBadge
                            : styles.unmasteredBadge
                        }
                      >
                        <Text
                          style={
                            progressMap[currentFc.id] === 'mastered'
                              ? styles.masteredBadgeText
                              : styles.unmasteredBadgeText
                          }
                        >
                          {progressMap[currentFc.id] === 'mastered' ? 'Đã thuộc' : 'Chưa thuộc'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardCenter}>
                      <Text style={styles.patternFront}>{currentFc.pattern}</Text>
                      <View style={styles.structurePill}>
                        <Text style={styles.structureText}>{currentFc.structure}</Text>
                      </View>
                    </View>

                    <Text style={styles.cardBottomHint}>↕ Chạm thẻ để lật</Text>
                  </Pressable>
                </Animated.View>

                {/* Back Face */}
                <Animated.View
                  pointerEvents={flipped ? 'auto' : 'none'}
                  style={[
                    styles.flashcardFace,
                    styles.flashcardFaceBack,
                    {
                      opacity: backOpacity,
                      transform: [{ perspective: 1200 }, { rotateY: backRotateY }],
                    },
                  ]}
                >
                  <View style={styles.flashcardFacePressable}>
                    <Pressable style={styles.cardTopRow} onPress={() => setFlipped(false)}>
                      <View style={styles.masteredBadge}>
                        <Text style={styles.masteredBadgeText}>Mặt sau · Đáp án</Text>
                      </View>
                      <View
                        style={[
                          styles.levelBadge,
                          { backgroundColor: LEVEL_COLORS[currentFc.level].bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.levelBadgeText,
                            { color: LEVEL_COLORS[currentFc.level].text },
                          ]}
                        >
                          {currentFc.level}
                        </Text>
                      </View>
                    </Pressable>

                    <ScrollView
                      style={styles.backScroll}
                      contentContainerStyle={styles.backContent}
                      showsVerticalScrollIndicator
                      nestedScrollEnabled
                    >
                      <Pressable style={styles.backInnerPressable} onPress={() => setFlipped(false)}>
                        <Text style={styles.patternBack}>{currentFc.pattern}</Text>
                        <Text style={styles.structureBack}>{currentFc.structure}</Text>
                        <View style={styles.backDivider} />
                        <Text style={styles.meaningBack}>{currentFc.meaningVi}</Text>
                        {currentFc.nuanceVi ? (
                          <Text style={styles.nuanceBack}>{currentFc.nuanceVi}</Text>
                        ) : null}

                        {currentFc.examples.slice(0, 2).map((ex, idx) => (
                          <View key={idx} style={styles.exampleBox}>
                            <View style={styles.exampleTopRow}>
                              <Text style={styles.exampleLabel}>VÍ DỤ {idx + 1}</Text>
                              <Pressable
                                style={styles.audioSmallBtn}
                                onPress={(e) => {
                                  e.stopPropagation();
                                  speakJapanese(ex.ja);
                                }}
                              >
                                <VolumeIcon size={13} color="#1E7E58" />
                                <Text style={styles.audioSmallText}>Nghe</Text>
                              </Pressable>
                            </View>
                            <Text style={styles.exampleJp}>{ex.ja}</Text>
                            {ex.reading ? <Text style={styles.exampleReading}>{ex.reading}</Text> : null}
                            <Text style={styles.exampleVi}>{ex.vi}</Text>
                          </View>
                        ))}
                      </Pressable>
                    </ScrollView>

                    <Pressable onPress={() => setFlipped(false)}>
                      <Text style={styles.cardBottomHint}>Chọn trạng thái bên dưới</Text>
                    </Pressable>
                  </View>
                </Animated.View>
              </View>

              {!flipped ? (
                <Pressable style={styles.primaryBtnFull} onPress={() => setFlipped(true)}>
                  <Text style={styles.primaryBtnText}>Xem đáp án</Text>
                </Pressable>
              ) : (
                <View style={styles.twoActionRow}>
                  <Pressable
                    style={styles.unmasteredActionBtn}
                    onPress={() => handleMarkFlashcard('learning')}
                  >
                    <Text style={styles.unmasteredActionText}>Chưa thuộc</Text>
                  </Pressable>
                  <Pressable
                    style={styles.masteredActionBtn}
                    onPress={() => handleMarkFlashcard('mastered')}
                  >
                    <Text style={styles.masteredActionText}>Đã thuộc</Text>
                  </Pressable>
                </View>
              )}
            </>
          )}
        </View>
      ) : mode === 'star' ? (
        <View style={styles.sectionGap}>
          {starRoundDone ? (
            <View style={styles.centerCard}>
              <Text style={styles.centerTitle}>Hoàn thành lượt Xếp câu ★!</Text>
              <Text style={styles.centerSub}>
                Đúng {starCorrectCount} / {starRoundQuestions.length} câu · Tổng điểm: {starScore}đ
              </Text>
              <Pressable
                style={styles.primaryBtnFull}
                onPress={() => startStarRound(starLevel, starRoundSize)}
              >
                <Text style={styles.primaryBtnText}>Chơi lượt mới</Text>
              </Pressable>
            </View>
          ) : currentStar ? (
            <>
              <View style={styles.glassCard}>
                <View style={styles.cardTopRow}>
                  <Text style={styles.progressFraction}>
                    Câu {starIdx + 1} / {starRoundQuestions.length} · {starScore}đ
                  </Text>
                  <View
                    style={[
                      styles.levelBadge,
                      { backgroundColor: LEVEL_COLORS[currentStar.level].bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.levelBadgeText,
                        { color: LEVEL_COLORS[currentStar.level].text },
                      ]}
                    >
                      {currentStar.level}
                    </Text>
                  </View>
                </View>

                <View style={styles.starSentenceBox}>
                  {currentStar.prefixJa ? (
                    <Text style={styles.starFixedText}>{currentStar.prefixJa}</Text>
                  ) : null}
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const filled = starSlots[slotIdx];
                    const isStarSlot = slotIdx === currentStar.starIndex;
                    return (
                      <Pressable
                        key={slotIdx}
                        style={[
                          styles.starSlot,
                          isStarSlot && styles.starSlotGold,
                          filled && styles.starSlotFilled,
                          starChecked === 'correct' && styles.starSlotOk,
                          starChecked === 'wrong' && styles.starSlotWrong,
                        ]}
                        onPress={() => handleRemoveStarSlot(slotIdx)}
                      >
                        <Text style={styles.starSlotText}>
                          {filled ? filled.text : isStarSlot ? '★' : '___'}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {currentStar.suffixJa ? (
                    <Text style={styles.starFixedText}>{currentStar.suffixJa}</Text>
                  ) : null}
                </View>

                <View style={styles.starChipsRow}>
                  {starOptions.map((chip) => {
                    const used = starSlots.some((s) => s?.id === chip.id);
                    return (
                      <Pressable
                        key={chip.id}
                        disabled={used || starChecked !== 'idle'}
                        style={[styles.starChip, used && styles.starChipUsed]}
                        onPress={() => handlePickStarChip(chip)}
                      >
                        <Text style={[styles.starChipText, used && styles.starChipTextUsed]}>
                          {chip.text}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {starChecked !== 'idle' ? (
                  <View
                    style={[
                      styles.feedbackBox,
                      starChecked === 'correct' ? styles.feedbackOk : styles.feedbackWrong,
                    ]}
                  >
                    <Text
                      style={
                        starChecked === 'correct'
                          ? styles.feedbackOkText
                          : styles.feedbackWrongText
                      }
                    >
                      {starChecked === 'correct'
                        ? `✓ Chính xác! ${currentStar.parts.join(' ')}`
                        : `✕ Thứ tự đúng: ${currentStar.parts.join(' ')}`}
                    </Text>
                    <Text style={styles.starMeaningResult}>{currentStar.meaningVi}</Text>
                    <Text style={styles.feedbackExplain}>{currentStar.explanationVi}</Text>
                  </View>
                ) : null}
              </View>

              <Pressable
                style={[
                  styles.primaryBtnFull,
                  starChecked === 'idle' &&
                    starSlots.some((s) => s === null) &&
                    styles.btnDisabled,
                ]}
                disabled={starChecked === 'idle' && starSlots.some((s) => s === null)}
                onPress={starChecked === 'idle' ? handleCheckStar : handleNextStar}
              >
                <Text style={styles.primaryBtnText}>
                  {starChecked === 'idle'
                    ? 'Kiểm tra'
                    : starIdx + 1 >= starRoundQuestions.length
                      ? 'Xem kết quả'
                      : 'Câu tiếp theo →'}
                </Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.centerCard}>
              <Text style={styles.centerSub}>Chưa có câu hỏi Xếp câu ★.</Text>
            </View>
          )}
        </View>
      ) : (
        /* Mode 3: Blitz */
        <View style={styles.sectionGap}>
          {blitzPhase === 'ready' ? (
            <View style={styles.centerCard}>
              <Text style={styles.centerTitle}>Phản xạ Blitz 60 giây</Text>
              <Text style={styles.centerSub}>
                Cấp độ: {blitzLevel === 'ALL' ? 'Tất cả' : blitzLevel} · Nội dung:{' '}
                {blitzContent === 'all'
                  ? 'Tất cả (Trợ từ & Chia thể)'
                  : blitzContent === 'particle'
                    ? 'Trợ từ'
                    : 'Chia thể'}
              </Text>
              <Text style={styles.centerSub}>Kỷ lục hiện tại: {blitzBest} điểm</Text>
              <Pressable
                style={styles.primaryBtnFull}
                onPress={() => startBlitz(blitzLevel, blitzContent)}
              >
                <Text style={styles.primaryBtnText}>Bắt đầu Blitz</Text>
              </Pressable>
            </View>
          ) : blitzPhase === 'summary' ? (
            <View style={styles.centerCard}>
              <Text style={styles.centerTitle}>Kết thúc Blitz!</Text>
              <Text style={styles.centerSub}>
                Điểm lượt này: {blitzScore}đ · Kỷ lục: {blitzBest}đ
              </Text>
              {blitzKsMsg ? <Text style={styles.ksNoticeText}>{blitzKsMsg}</Text> : null}
              <Pressable
                style={styles.primaryBtnFull}
                onPress={() => startBlitz(blitzLevel, blitzContent)}
              >
                <Text style={styles.primaryBtnText}>Chơi lại</Text>
              </Pressable>
            </View>
          ) : currentBlitz ? (
            <View style={styles.glassCard}>
              <View style={styles.cardTopRow}>
                <View style={styles.heartsRow}>
                  {[0, 1, 2].map((i) => (
                    <HeartIcon
                      key={i}
                      size={16}
                      color={i < blitzHearts ? '#E11D48' : '#CBD5E1'}
                      filled={i < blitzHearts}
                    />
                  ))}
                </View>
                <Text style={styles.progressFraction}>
                  {blitzScore}đ{blitzCombo >= 2 ? ` · x${blitzCombo >= 6 ? 3 : blitzCombo >= 3 ? 2 : 1}` : ''}
                </Text>
                <View style={styles.timerBadge}>
                  <Text style={styles.timerBadgeText}>{blitzTimeLeft}s</Text>
                </View>
              </View>

              <View style={styles.blitzPromptBox}>
                <Text style={styles.blitzPromptMain}>{currentBlitz.promptMain}</Text>
                {currentBlitz.promptSub ? (
                  <Text style={styles.blitzPromptSub}>{currentBlitz.promptSub}</Text>
                ) : null}
                <Text style={styles.blitzMeaning}>{currentBlitz.meaningVi}</Text>
              </View>

              <View style={styles.blitzChoicesGrid}>
                {blitzChoices.map((choice) => {
                  const isPicked = blitzPicked === choice;
                  const isCorrect = choice === currentBlitz.correct;
                  const showOk = blitzPicked !== null && isCorrect;
                  const showWrong = blitzPicked !== null && isPicked && !isCorrect;
                  return (
                    <Pressable
                      key={choice}
                      disabled={blitzPicked !== null}
                      style={[
                        styles.blitzChoiceBtn,
                        showOk && styles.blitzChoiceOk,
                        showWrong && styles.blitzChoiceWrong,
                      ]}
                      onPress={() => handleBlitzAnswer(choice)}
                    >
                      <Text
                        style={[
                          styles.blitzChoiceText,
                          showOk && styles.blitzChoiceTextOk,
                          showWrong && styles.blitzChoiceTextWrong,
                        ]}
                      >
                        {choice}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {blitzTip ? (
                <View style={styles.feedbackBox}>
                  <Text style={styles.feedbackExplain}>{blitzTip}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      {/* Per-Tab Settings Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSettingsOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {mode === 'flashcard'
                  ? 'Cài đặt Flashcard ngữ pháp'
                  : mode === 'star'
                    ? 'Cài đặt Xếp câu ★'
                    : 'Cài đặt Blitz'}
              </Text>
              <Pressable onPress={() => setSettingsOpen(false)}>
                <Text style={styles.modalClose}>Đóng</Text>
              </Pressable>
            </View>

            {mode === 'flashcard' ? (
              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                <Text style={styles.settingLabel}>Cấp độ JLPT</Text>
                <View style={styles.chipWrap}>
                  {LEVELS.map((lv) => (
                    <Pressable
                      key={lv}
                      style={[styles.settingChip, fcLevel === lv && styles.settingChipActive]}
                      onPress={() => setFcLevel(lv)}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          fcLevel === lv && styles.settingChipTextActive,
                        ]}
                      >
                        {lv === 'ALL' ? 'Tất cả' : lv}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.settingLabel}>Trạng thái học</Text>
                <View style={styles.chipWrap}>
                  {(
                    [
                      ['all', 'Tất cả'],
                      ['unmastered', 'Chưa thuộc'],
                      ['mastered', 'Đã thuộc'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <Pressable
                      key={k}
                      style={[styles.settingChip, fcStatus === k && styles.settingChipActive]}
                      onPress={() => setFcStatus(k)}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          fcStatus === k && styles.settingChipTextActive,
                        ]}
                      >
                        {lbl}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.settingLabel}>Nhóm ý nghĩa</Text>
                <View style={styles.chipWrap}>
                  <Pressable
                    style={[styles.settingChip, fcCategory === 'all' && styles.settingChipActive]}
                    onPress={() => setFcCategory('all')}
                  >
                    <Text
                      style={[
                        styles.settingChipText,
                        fcCategory === 'all' && styles.settingChipTextActive,
                      ]}
                    >
                      Tất cả nhóm
                    </Text>
                  </Pressable>
                  {GRAMMAR_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat.key}
                      style={[
                        styles.settingChip,
                        fcCategory === cat.key && styles.settingChipActive,
                      ]}
                      onPress={() => setFcCategory(cat.key)}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          fcCategory === cat.key && styles.settingChipTextActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            ) : mode === 'star' ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.settingLabel}>Cấp độ JLPT</Text>
                <View style={styles.chipWrap}>
                  {LEVELS.map((lv) => (
                    <Pressable
                      key={lv}
                      style={[styles.settingChip, starLevel === lv && styles.settingChipActive]}
                      onPress={() => {
                        setStarLevel(lv);
                        startStarRound(lv, starRoundSize);
                      }}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          starLevel === lv && styles.settingChipTextActive,
                        ]}
                      >
                        {lv === 'ALL' ? 'Tất cả' : lv}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.settingLabel}>Số câu mỗi lượt</Text>
                <View style={styles.chipWrap}>
                  {STAR_COUNTS.map((cnt) => (
                    <Pressable
                      key={cnt}
                      style={[
                        styles.settingChip,
                        starRoundSize === cnt && styles.settingChipActive,
                      ]}
                      onPress={() => {
                        setStarRoundSize(cnt);
                        startStarRound(starLevel, cnt);
                      }}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          starRoundSize === cnt && styles.settingChipTextActive,
                        ]}
                      >
                        {cnt} câu
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <Text style={styles.settingLabel}>Cấp độ JLPT</Text>
                <View style={styles.chipWrap}>
                  {LEVELS.map((lv) => (
                    <Pressable
                      key={lv}
                      style={[styles.settingChip, blitzLevel === lv && styles.settingChipActive]}
                      onPress={() => {
                        setBlitzLevel(lv);
                        if (blitzPhase === 'playing') startBlitz(lv, blitzContent);
                      }}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          blitzLevel === lv && styles.settingChipTextActive,
                        ]}
                      >
                        {lv === 'ALL' ? 'Tất cả' : lv}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.settingLabel}>Nội dung luyện</Text>
                <View style={styles.chipWrap}>
                  {(
                    [
                      ['all', 'Tất cả'],
                      ['particle', 'Trợ từ'],
                      ['conjugation', 'Chia thể'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <Pressable
                      key={k}
                      style={[styles.settingChip, blitzContent === k && styles.settingChipActive]}
                      onPress={() => {
                        setBlitzContent(k);
                        if (blitzPhase === 'playing') startBlitz(blitzLevel, k);
                      }}
                    >
                      <Text
                        style={[
                          styles.settingChipText,
                          blitzContent === k && styles.settingChipTextActive,
                        ]}
                      >
                        {lbl}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <Pressable style={styles.primaryBtnFull} onPress={() => setSettingsOpen(false)}>
              <Text style={styles.primaryBtnText}>Xong</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    ...nihongoTheme.shadow.card,
  },
  headerCircleGear: {
    fontSize: 16,
    color: nihongoTheme.colors.textPrimary,
    lineHeight: 18,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 999,
    padding: 4,
    gap: 4,
    marginBottom: 12,
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 999,
  },
  tabPillActive: {
    backgroundColor: '#1E7E58',
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sectionGap: {
    gap: 12,
  },
  progressWrap: {
    gap: 6,
  },
  progressTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  progressFraction: {
    fontSize: 12.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    color: nihongoTheme.colors.textSecondary,
  },
  dotVal: {
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#1E7E58',
    borderRadius: 999,
  },
  flashcardFlipWrap: {
    minHeight: 390,
    position: 'relative',
  },
  flashcardCompact: {
    minHeight: 355,
  },
  flashcardFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    ...nihongoTheme.shadow.card,
  },
  flashcardFaceBack: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  flashcardFacePressable: {
    flex: 1,
    padding: 18,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catFrameOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.14,
  },
  cardTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgePairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  levelBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  levelBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  catBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 1,
  },
  catBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  masteredBadge: {
    backgroundColor: '#D1FAE5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  masteredBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E7E58',
  },
  unmasteredBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  unmasteredBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
  },
  cardCenter: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 8,
  },
  patternFront: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  structurePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  structureText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  cardBottomHint: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#94A3B8',
    textAlign: 'center',
  },
  backScroll: {
    width: '100%',
    flex: 1,
    minHeight: 0,
  },
  backContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 6,
  },
  backInnerPressable: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
  patternBack: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  structureBack: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E7E58',
    textAlign: 'center',
  },
  backDivider: {
    width: 64,
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 6,
  },
  meaningBack: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E293B',
    textAlign: 'center',
  },
  nuanceBack: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
  },
  exampleBox: {
    width: '100%',
    marginTop: 6,
    backgroundColor: 'rgba(248, 250, 252, 0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 3,
  },
  exampleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exampleLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  audioSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  audioSmallText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E7E58',
  },
  exampleJp: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  exampleReading: {
    fontSize: 11.5,
    color: '#1E7E58',
  },
  exampleVi: {
    fontSize: 12,
    color: '#475569',
  },
  primaryBtnFull: {
    width: '100%',
    backgroundColor: '#1E7E58',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...nihongoTheme.shadow.card,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  twoActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  unmasteredActionBtn: {
    flex: 1,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    ...nihongoTheme.shadow.card,
  },
  unmasteredActionText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#B45309',
  },
  masteredActionBtn: {
    flex: 1,
    backgroundColor: '#1E7E58',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    ...nihongoTheme.shadow.card,
  },
  masteredActionText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  glassCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    padding: 18,
    gap: 14,
    ...nihongoTheme.shadow.card,
  },
  centerCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    padding: 24,
    alignItems: 'center',
    gap: 12,
    ...nihongoTheme.shadow.card,
  },
  centerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  centerSub: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
  },
  starMeaning: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  starMeaningResult: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  starSentenceBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
  },
  starFixedText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  starSlot: {
    minWidth: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  starSlotGold: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  starSlotFilled: {
    borderColor: '#1E7E58',
    backgroundColor: '#ECFDF5',
  },
  starSlotOk: {
    borderColor: '#15803D',
    backgroundColor: '#DCFCE7',
  },
  starSlotWrong: {
    borderColor: '#E11D48',
    backgroundColor: '#FFF1F2',
  },
  starSlotText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  starChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  starChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  starChipUsed: {
    opacity: 0.35,
  },
  starChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  starChipTextUsed: {
    color: '#94A3B8',
  },
  feedbackBox: {
    borderRadius: 14,
    padding: 12,
    gap: 4,
    backgroundColor: '#F8FAFC',
  },
  feedbackOk: {
    backgroundColor: '#DCFCE7',
  },
  feedbackWrong: {
    backgroundColor: '#FFF1F2',
  },
  feedbackOkText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
  },
  feedbackWrongText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#BE123C',
  },
  feedbackExplain: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  heartsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerBadge: {
    backgroundColor: '#ECFDF5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  timerBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E7E58',
  },
  blitzPromptBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 6,
  },
  blitzPromptMain: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  blitzPromptSub: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  blitzMeaning: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E7E58',
    textAlign: 'center',
  },
  blitzChoicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  blitzChoiceBtn: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  blitzChoiceOk: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  blitzChoiceWrong: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  blitzChoiceText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  blitzChoiceTextOk: {
    color: '#166534',
  },
  blitzChoiceTextWrong: {
    color: '#BE123C',
  },
  ksNoticeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E7E58',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: nihongoTheme.colors.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    gap: 12,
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
    color: '#0F172A',
  },
  modalClose: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E7E58',
  },
  settingLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#475569',
    marginTop: 6,
    marginBottom: 6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  settingChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  settingChipActive: {
    backgroundColor: '#1E7E58',
  },
  settingChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  settingChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
