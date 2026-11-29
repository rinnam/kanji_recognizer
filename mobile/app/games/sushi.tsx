import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { VocabularyDto } from '../../../packages/contracts/src/study';
import { AppShell } from '../../src/components/AppShell';
import { SmoothProgressBar } from '../../src/components/SmoothProgressBar';
import { TopHeader } from '../../src/components/TopHeader';
import { ShibaAvatar } from '../../src/components/ShibaAvatar';
import {
  ClockIcon,
  CoinKsIcon,
  HeartIcon,
  LightningBoltIcon,
  SushiPlateIcon,
  VolumeIcon,
} from '../../src/components/AppIcons';
import {
  GameDeckSelector,
  loadSavedGameDeckSelection,
  saveGameDeckSelection,
} from '../../src/components/GameDeckSelector';
import { nihongoTheme } from '../../src/theme/nihongo-theme';
import { getUserScopedKey } from '../../src/features/auth/auth-store';
import {
  countDeckMatches,
  DEFAULT_GAME_DECK_SELECTION,
  selectGameDeck,
  shuffleItems,
  useGameVocabulary,
  type GameDeckSelection,
} from '../../src/features/games/use-game-vocab';
import { claimDailyGameReward } from '../../src/features/membership/membership-store';
import { recordMeaningfulStudyAction } from '../../src/features/study-tracker/use-study-tracker';
import { useIsMobilePhone } from '../../src/utils/device';
import { hapticCrit, hapticError, hapticSuccess } from '../../src/utils/haptics';
import { speakJapanese } from '../../src/utils/speak-japanese';

type BeltSpeed = 'Chậm' | 'Vừa' | 'Nhanh';
type FloatTone = 'good' | 'fever' | 'speed' | 'miss';

interface SushiPlate {
  uid: string;
  word: VocabularyDto;
  lane: 0 | 1;
  spawnX: number;
  spawnTs: number;
  speedPx: number;
  widthPx: number;
  animX: Animated.Value;
  accent: string;
}

const SUSHI_BEST_KEY = 'kanji_smart_sushi_best_v1';
const PLATE_COLORS = [
  nihongoTheme.colors.accent,
  nihongoTheme.colors.danger,
  nihongoTheme.colors.teal,
  nihongoTheme.colors.warning,
];
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const MIN_PLATE_GAP_PX = 195;
const EXIT_X = -170;
const WEB_GPU_LAYER: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ willChange: 'transform' } as ViewStyle) : undefined;

function getNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function getOrderLimitSec(sp: BeltSpeed): number {
  if (sp === 'Chậm') return 14;
  if (sp === 'Nhanh') return 7.5;
  return 10;
}

function getBaseSpeedPx(sp: BeltSpeed): number {
  if (sp === 'Chậm') return 90;
  if (sp === 'Nhanh') return 205;
  return 140;
}

function computeBeltSpeedPx(sp: BeltSpeed, bw: number, phone: boolean): number {
  const scale = phone ? Math.max(0.58, bw / 760) : Math.max(0.65, bw / 760);
  return getBaseSpeedPx(sp) * scale;
}

function getPlateCurrentX(p: SushiPlate, now: number): number {
  return p.spawnX - p.speedPx * Math.max(0, (now - p.spawnTs) / 1000);
}

function extractLaneTapX(e: GestureResponderEvent): number | null {
  const ne = e.nativeEvent as unknown as {
    locationX?: number;
    offsetX?: number;
    clientX?: number;
    touches?: Array<{ clientX?: number }>;
    changedTouches?: Array<{ clientX?: number }>;
  };
  if (typeof ne?.locationX === 'number' && Number.isFinite(ne.locationX)) {
    return ne.locationX;
  }
  if (Platform.OS === 'web') {
    const clientX =
      typeof ne?.clientX === 'number'
        ? ne.clientX
        : typeof ne?.touches?.[0]?.clientX === 'number'
          ? ne.touches[0].clientX
          : typeof ne?.changedTouches?.[0]?.clientX === 'number'
            ? ne.changedTouches[0].clientX
            : null;
    const ct = e.currentTarget as unknown as { getBoundingClientRect?: () => DOMRect } | null;
    if (clientX !== null && ct && typeof ct.getBoundingClientRect === 'function') {
      return clientX - ct.getBoundingClientRect().left;
    }
    if (typeof ne?.offsetX === 'number' && Number.isFinite(ne.offsetX)) {
      return ne.offsetX;
    }
  }
  return null;
}

function hasValidSino(s: string | null | undefined): s is string {
  const trimmed = s?.trim() ?? '';
  return trimmed.length > 0 && !['-', '—', '–', 'n/a'].includes(trimmed.toLowerCase());
}

const ShiftClock = memo(function ShiftClock({
  running,
  runId,
  initialSec,
  onExpire,
}: {
  running: boolean;
  runId: number;
  initialSec: number;
  onExpire: () => void;
}) {
  const [clockState, setClockState] = useState({ runId, sec: initialSec });
  const sec = clockState.runId === runId ? clockState.sec : initialSec;
  const onExpireRef = useRef(onExpire);
  const expiredForRunRef = useRef(-1);
  onExpireRef.current = onExpire;

  useEffect(() => {
    setClockState({ runId, sec: initialSec });
  }, [runId, initialSec]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setClockState((prev) => {
        const currentSec = prev.runId === runId ? prev.sec : initialSec;
        if (currentSec <= 1) {
          clearInterval(timer);
          return { runId, sec: 0 };
        }
        return { runId, sec: currentSec - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, runId, initialSec]);

  useEffect(() => {
    if (running && clockState.runId === runId && clockState.sec === 0 && expiredForRunRef.current !== runId) {
      expiredForRunRef.current = runId;
      onExpireRef.current();
    }
  }, [running, runId, clockState]);

  return (
    <View style={styles.hudClockGroup}>
      <ClockIcon size={15} color={nihongoTheme.colors.textPrimary} />
      <Text style={styles.hudStat}>{sec}s</Text>
    </View>
  );
});

const OrderCountdownBadge = memo(function OrderCountdownBadge({
  running,
  orderRunId,
  limitSec,
}: {
  running: boolean;
  orderRunId: number;
  limitSec: number;
}) {
  const [badge, setBadge] = useState({ orderRunId, secLeft: limitSec });
  const secLeft = badge.orderRunId === orderRunId ? badge.secLeft : limitSec;

  useEffect(() => {
    const startedAt = getNowMs();
    setBadge({ orderRunId, secLeft: limitSec });
    if (!running) return;
    const timer = setInterval(() => {
      const elapsedSec = (getNowMs() - startedAt) / 1000;
      const remaining = Math.max(0, Number((limitSec - elapsedSec).toFixed(1)));
      setBadge((prev) =>
        prev.orderRunId === orderRunId && prev.secLeft === remaining
          ? prev
          : { orderRunId, secLeft: remaining },
      );
    }, 250);
    return () => clearInterval(timer);
  }, [running, orderRunId, limitSec]);

  const ratio = limitSec > 0 ? secLeft / limitSec : 0;
  const timerColor = ratio > 0.5 ? nihongoTheme.colors.success : ratio > 0.25 ? nihongoTheme.colors.warning : nihongoTheme.colors.danger;

  return (
    <View style={styles.orderTimerTextWrap}>
      <LightningBoltIcon size={12} color={timerColor} />
      <Text style={[styles.orderTimerText, { color: timerColor }]}>{secLeft.toFixed(1)}s</Text>
    </View>
  );
});

const OrderProgressBar = memo(function OrderProgressBar({
  running,
  orderRunId,
  limitSec,
  orderTimerAnim,
}: {
  running: boolean;
  orderRunId: number;
  limitSec: number;
  orderTimerAnim: Animated.Value;
}) {
  const [zone, setZone] = useState<'high' | 'mid' | 'low'>('high');

  useEffect(() => {
    setZone('high');
    orderTimerAnim.stopAnimation();
    orderTimerAnim.setValue(1);
    if (!running) return;

    const limitMs = Math.max(100, limitSec * 1000);
    const anim = Animated.timing(orderTimerAnim, {
      toValue: 0,
      duration: limitMs,
      easing: Easing.linear,
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start();

    const tMid = setTimeout(() => setZone('mid'), limitMs * 0.5);
    const tLow = setTimeout(() => setZone('low'), limitMs * 0.75);

    return () => {
      anim.stop();
      clearTimeout(tMid);
      clearTimeout(tLow);
    };
  }, [running, orderRunId, limitSec, orderTimerAnim]);

  const barColor = zone === 'high' ? nihongoTheme.colors.success : zone === 'mid' ? nihongoTheme.colors.warning : nihongoTheme.colors.danger;

  return (
    <SmoothProgressBar
      progress={orderTimerAnim}
      color={barColor}
      trackColor={nihongoTheme.colors.trackNeutral}
      height={6}
      borderRadius={4}
      style={{ marginTop: 3 }}
    />
  );
});

const BeltSlats = memo(function BeltSlats({
  beltSlatAnim,
  isPhone,
}: {
  beltSlatAnim: Animated.Value;
  isPhone: boolean;
}) {
  const slats = useMemo(
    () =>
      Array.from({ length: isPhone ? 16 : 24 }).map((_, sIdx) => (
        <View key={sIdx} style={styles.beltSlat} />
      )),
    [isPhone],
  );

  if (Platform.OS === 'web') {
    return (
      <Animated.View
        pointerEvents="none"
        style={[styles.slatTrackWeb, { transform: [{ translateX: beltSlatAnim }] }]}
      />
    );
  }

  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={[
        styles.slatTrack,
        isPhone && styles.slatTrackPhone,
        { transform: [{ translateX: beltSlatAnim }] },
      ]}
    >
      {slats}
    </Animated.View>
  );
});

const SushiPlateItem = memo(function SushiPlateItem({
  plate,
  isPhone,
  showKana,
}: {
  plate: SushiPlate;
  isPhone: boolean;
  showKana: boolean;
}) {
  useEffect(() => {
    const dist = Math.max(1, plate.spawnX - EXIT_X);
    const duration = Math.max(120, Math.round((dist / plate.speedPx) * 1000));
    plate.spawnTs = getNowMs();
    plate.animX.stopAnimation();
    plate.animX.setValue(plate.spawnX);
    const anim = Animated.timing(plate.animX, {
      toValue: EXIT_X,
      duration,
      easing: Easing.linear,
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [plate]);

  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 40) plate.widthPx = w;
      }}
      style={[
        styles.plateAnchor,
        isPhone && styles.plateAnchorPhone,
        WEB_GPU_LAYER,
        { transform: [{ translateX: plate.animX }] },
      ]}
    >
      <View
        style={[
          styles.plateOuter,
          isPhone && styles.plateOuterPhone,
          { borderColor: plate.accent },
        ]}
      >
        <View style={[styles.plateInnerRing, isPhone && styles.plateInnerPhone]}>
          <Text style={[styles.plateWord, isPhone && styles.plateWordPhone]} numberOfLines={1}>
            {plate.word.word}
          </Text>
          {showKana && plate.word.reading && plate.word.reading !== plate.word.word ? (
            <Text style={styles.plateReading} numberOfLines={1}>
              {plate.word.reading}
            </Text>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
});

export default function KaitenSushiScreen() {
  const { words, folders, loading } = useGameVocabulary();
  const isPhone = useIsMobilePhone();
  const { width: windowWidth } = useWindowDimensions();
  const [deckSelection, setDeckSelection] = useState<GameDeckSelection>(DEFAULT_GAME_DECK_SELECTION);
  const [speed, setSpeed] = useState<BeltSpeed>('Vừa');
  const [showKana, setShowKana] = useState(false);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');

  const [bestScore, setBestScore] = useState(0);
  const [activeDeckLabel, setActiveDeckLabel] = useState('Tất cả bộ từ');
  const [activeDeckCount, setActiveDeckCount] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [servedCount, setServedCount] = useState(0);
  const [speedBonusCount, setSpeedBonusCount] = useState(0);
  const [orderWord, setOrderWord] = useState<VocabularyDto | null>(null);
  const [plates, setPlates] = useState<SushiPlate[]>([]);
  const [feedback, setFeedback] = useState<string>('Chạm đúng đĩa Sushi mang chữ Nhật khớp nghĩa khách gọi!');
  const [missedWords, setMissedWords] = useState<VocabularyDto[]>([]);
  const [ksMsg, setKsMsg] = useState<string | null>(null);
  const [gameRunId, setGameRunId] = useState(0);
  const [orderRunId, setOrderRunId] = useState(0);

  const orderLimitSec = getOrderLimitSec(speed);

  const [floatText, setFloatText] = useState('');
  const [floatTone, setFloatTone] = useState<FloatTone>('good');

  // Synchronous game loop refs
  const targetsRef = useRef<VocabularyDto[]>([]);
  const distractorPoolRef = useRef<VocabularyDto[]>([]);
  const orderRef = useRef<VocabularyDto | null>(null);
  const platesRef = useRef<SushiPlate[]>([]);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const heartsRef = useRef(3);
  const phaseRef = useRef<'setup' | 'playing' | 'summary'>('setup');
  const speedRef = useRef<BeltSpeed>(speed);
  const isPhoneRef = useRef(isPhone);
  const beltMeasuredRef = useRef(false);
  const beltWidthRef = useRef(760);
  const orderStartTsRef = useRef(0);
  const logicIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Animations
  const beltSlatAnim = useRef(new Animated.Value(0)).current;
  const orderTimerAnim = useRef(new Animated.Value(1)).current;
  const orderShakeAnim = useRef(new Animated.Value(0)).current;
  const feverPulseAnim = useRef(new Animated.Value(1)).current;
  const floatOpacity = useRef(new Animated.Value(0)).current;
  const floatY = useRef(new Animated.Value(0)).current;

  phaseRef.current = phase;
  speedRef.current = speed;
  isPhoneRef.current = isPhone;
  if (!beltMeasuredRef.current) {
    beltWidthRef.current = isPhone
      ? Math.max(320, windowWidth - 40)
      : Math.min(760, Math.max(320, windowWidth - 80));
  }

  useEffect(() => {
    void getUserScopedKey(SUSHI_BEST_KEY)
      .then((k) => AsyncStorage.getItem(k))
      .then((raw) => {
        if (raw) {
          const n = Number(raw);
          if (Number.isFinite(n)) setBestScore(n);
        }
      });
    void loadSavedGameDeckSelection().then(setDeckSelection);
    return () => {
      if (logicIntervalRef.current !== null) {
        clearInterval(logicIntervalRef.current);
        logicIntervalRef.current = null;
      }
    };
  }, []);

  const handleDeckChange = (next: GameDeckSelection) => {
    setDeckSelection(next);
    void saveGameDeckSelection(next);
  };

  const previewCount = countDeckMatches(words, deckSelection, folders);

  // Gentle Fever pulse loop when combo >= 3
  useEffect(() => {
    if (phase !== 'playing' || combo < 3) {
      feverPulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(feverPulseAnim, { toValue: 1.07, duration: 380, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(feverPulseAnim, { toValue: 1, duration: 380, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, combo >= 3]);

  const triggerOrderShake = () => {
    orderShakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(orderShakeAnim, { toValue: 8, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(orderShakeAnim, { toValue: -8, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(orderShakeAnim, { toValue: 5, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(orderShakeAnim, { toValue: 0, duration: 48, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  };

  const triggerFloatPopup = (text: string, tone: FloatTone) => {
    setFloatText(text);
    setFloatTone(tone);
    floatY.setValue(0);
    floatOpacity.setValue(1);
    Animated.parallel([
      Animated.timing(floatY, { toValue: -32, duration: 640, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(floatOpacity, { toValue: 0, duration: 640, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  };

  const resetOrderTimer = () => {
    orderStartTsRef.current = getNowMs();
    setOrderRunId((n) => n + 1);
  };

  const pickNextOrder = (pool: readonly VocabularyDto[], avoidId?: string): VocabularyDto => {
    const candidates = pool.filter((w) => w.id !== avoidId);
    const source = candidates.length > 0 ? candidates : pool;
    return source[Math.floor(Math.random() * source.length)]!;
  };

  const makeInitialPlates = (
    targets: readonly VocabularyDto[],
    dPool: readonly VocabularyDto[],
    target: VocabularyDto,
    bw: number,
    sp: BeltSpeed,
    phone: boolean,
  ): SushiPlate[] => {
    const preferredOthers = targets.filter((w) => w.id !== target.id);
    const extraDecoys = dPool.filter(
      (w) => w.id !== target.id && !preferredOthers.some((p) => p.id === w.id),
    );
    const distractors = [...shuffleItems(preferredOthers), ...shuffleItems(extraDecoys)].slice(0, 3);
    const selected = shuffleItems([target, ...distractors]);
    const width = Math.max(340, bw);
    const fractions = [0.22, 0.44, 0.67, 0.89];
    const now = getNowMs();
    const speedPx = computeBeltSpeedPx(sp, width, phone);
    const widthPx = phone ? 112 : 146;
    return selected.map((w, i) => {
      const spawnX = Math.round(width * (fractions[i] ?? 0.9));
      return {
        uid: `p_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        word: w,
        lane: (i % 2) as 0 | 1,
        spawnX,
        spawnTs: now,
        speedPx,
        widthPx,
        animX: new Animated.Value(spawnX),
        accent: PLATE_COLORS[i % PLATE_COLORS.length]!,
      };
    });
  };

  const finishGame = (finalScore: number) => {
    if (phaseRef.current === 'summary') return;
    phaseRef.current = 'summary';
    if (logicIntervalRef.current !== null) {
      clearInterval(logicIntervalRef.current);
      logicIntervalRef.current = null;
    }
    setPhase('summary');
    if (finalScore > bestScore) {
      setBestScore(finalScore);
      void getUserScopedKey(SUSHI_BEST_KEY)
        .then((k) => AsyncStorage.setItem(k, String(finalScore)))
        .catch(() => undefined);
    }
    if (finalScore >= 30) {
      void claimDailyGameReward('sushi_match', finalScore)
        .then((res) => {
          if (res.applied) {
            setKsMsg(`Phần thưởng Quán Sushi lần đầu hôm nay: +${res.delta} Xu KS!`);
          } else if (res.dailyGameCapReached) {
            setKsMsg('Đã đạt trần thưởng 3 game/ngày hôm nay (quay lại ngày mai để nhận tiếp Xu KS).');
          } else {
            setKsMsg('Bạn đã nhận thưởng Xu KS Quán Sushi hôm nay rồi.');
          }
        })
        .catch(() => undefined);
    }
  };

  const startGame = () => {
    recordMeaningfulStudyAction('sushi_start');
    const { targets, distractorPool, deckLabel } = selectGameDeck(words, deckSelection, folders);
    if (targets.length === 0) return;

    targetsRef.current = targets;
    distractorPoolRef.current = distractorPool;
    setActiveDeckLabel(deckLabel);
    setActiveDeckCount(targets.length);

    const firstOrder = pickNextOrder(targets);
    orderRef.current = firstOrder;
    setOrderWord(firstOrder);
    resetOrderTimer();

    const initPlates = makeInitialPlates(
      targets,
      distractorPool,
      firstOrder,
      beltWidthRef.current,
      speed,
      isPhone,
    );
    platesRef.current = initPlates;
    setPlates(initPlates);

    scoreRef.current = 0;
    comboRef.current = 0;
    heartsRef.current = 3;
    setScore(0);
    setCombo(0);
    setHearts(3);
    setServedCount(0);
    setSpeedBonusCount(0);
    setMissedWords([]);
    setKsMsg(null);
    floatOpacity.stopAnimation();
    floatOpacity.setValue(0);
    floatY.stopAnimation();
    floatY.setValue(0);
    setFloatText('');
    setGameRunId((n) => n + 1);
    setFeedback(`Mở ca với ${targets.length} từ đang chọn! Chạm đúng đĩa khớp nghĩa khách gọi.`);
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  // UI-thread conveyor belt slat loop
  useEffect(() => {
    if (phase !== 'playing') {
      beltSlatAnim.stopAnimation();
      beltSlatAnim.setValue(0);
      return;
    }
    const speedPx = computeBeltSpeedPx(speed, Math.max(320, beltWidthRef.current), isPhone);
    const loopDuration = Math.max(120, Math.round((48 / speedPx) * 1000));
    beltSlatAnim.setValue(0);
    const anim = Animated.loop(
      Animated.timing(beltSlatAnim, {
        toValue: -48,
        duration: loopDuration,
        easing: Easing.linear,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    anim.start();
    return () => {
      anim.stop();
    };
  }, [phase, speed, isPhone, beltSlatAnim]);

  // Lightweight 200ms game logic loop (spawning, exit checks, order timeout; ZERO per-frame React re-renders)
  useEffect(() => {
    if (phase !== 'playing') return;
    const limitMs = getOrderLimitSec(speedRef.current) * 1000;

    const runLogicTick = () => {
      if (phaseRef.current !== 'playing') return;
      const curOrder = orderRef.current;
      const targets = targetsRef.current;
      const dPool = distractorPoolRef.current;
      if (!curOrder || targets.length === 0 || dPool.length === 0) return;

      const now = getNowMs();
      const bw = Math.max(320, beltWidthRef.current);
      const minGap = isPhoneRef.current ? 138 : MIN_PLATE_GAP_PX;
      const speedPx = computeBeltSpeedPx(speedRef.current, bw, isPhoneRef.current);
      const widthPx = isPhoneRef.current ? 112 : 146;

      let structuralChange = false;
      const exited: SushiPlate[] = [];
      const remaining: SushiPlate[] = [];

      for (const p of platesRef.current) {
        if (getPlateCurrentX(p, now) <= EXIT_X + 6) {
          exited.push(p);
          structuralChange = true;
        } else {
          remaining.push(p);
        }
      }

      const orderElapsed = now - orderStartTsRef.current;
      const orderTimedOut = orderElapsed >= limitMs;
      const targetExited = exited.some((p) => p.word.id === curOrder.id);
      const targetStillOnBelt = remaining.some((p) => p.word.id === curOrder.id);

      if (orderTimedOut || (targetExited && !targetStillOnBelt)) {
        hapticError();
        const nextHearts = Math.max(0, heartsRef.current - 1);
        heartsRef.current = nextHearts;
        comboRef.current = 0;
        setHearts(nextHearts);
        setCombo(0);
        triggerOrderShake();
        triggerFloatPopup(orderTimedOut ? '-1 TIM · HẾT GIỜ!' : '-1 TIM · TRÔI MẤT!', 'miss');
        setMissedWords((prev) =>
          prev.some((m) => m.id === curOrder.id) ? prev : [...prev, curOrder],
        );
        setFeedback(
          orderTimedOut
            ? `Khách hết kiên nhẫn cho món "${curOrder.word}" (${curOrder.meaning})! -1 tim`
            : `Đĩa "${curOrder.word}" (${curOrder.meaning}) trôi mất rồi! -1 tim`,
        );

        if (nextHearts <= 0) {
          platesRef.current = remaining;
          setPlates(remaining);
          finishGame(scoreRef.current);
          return;
        }

        const nextOrd = pickNextOrder(targets, curOrder.id);
        orderRef.current = nextOrd;
        setOrderWord(nextOrd);
        resetOrderTimer();
      }

      // Ensure 4–5 plates on belt and ensure active order dish is always reachable
      const activeOrder = orderRef.current!;
      const hasActivePlateOnScreen = remaining.some(
        (p) => p.word.id === activeOrder.id && getPlateCurrentX(p, now) > 20,
      );

      if (remaining.length < 5) {
        const lane0MaxX = remaining
          .filter((p) => p.lane === 0)
          .reduce((m, p) => Math.max(m, getPlateCurrentX(p, now)), 0);
        const lane1MaxX = remaining
          .filter((p) => p.lane === 1)
          .reduce((m, p) => Math.max(m, getPlateCurrentX(p, now)), 0);

        const lane: 0 | 1 = lane0MaxX <= lane1MaxX ? 0 : 1;
        const maxLaneX = lane === 0 ? lane0MaxX : lane1MaxX;

        if (maxLaneX < bw - minGap || !hasActivePlateOnScreen) {
          const spawnX = Math.max(bw + 10, maxLaneX + minGap);
          if (spawnX <= bw + 260) {
            const wordToSpawn = !hasActivePlateOnScreen
              ? activeOrder
              : dPool[Math.floor(Math.random() * dPool.length)]!;
            remaining.push({
              uid: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              word: wordToSpawn,
              lane,
              spawnX,
              spawnTs: now,
              speedPx,
              widthPx,
              animX: new Animated.Value(spawnX),
              accent: PLATE_COLORS[Math.floor(Math.random() * PLATE_COLORS.length)]!,
            });
            structuralChange = true;
          }
        }
      }

      platesRef.current = remaining;
      if (structuralChange) {
        setPlates([...remaining]);
      }
    };

    logicIntervalRef.current = setInterval(runLogicTick, 200);
    return () => {
      if (logicIntervalRef.current !== null) {
        clearInterval(logicIntervalRef.current);
        logicIntervalRef.current = null;
      }
    };
  }, [phase]);

  const handleTapPlate = (plate: SushiPlate) => {
    if (phaseRef.current !== 'playing' || !orderRef.current) return;
    recordMeaningfulStudyAction('sushi_serve');
    const curOrder = orderRef.current;

    const remaining = platesRef.current.filter((p) => p.uid !== plate.uid);

    if (plate.word.id === curOrder.id) {
      void speakJapanese(plate.word.reading || plate.word.word);
      const now = getNowMs();
      const limitMs = getOrderLimitSec(speedRef.current) * 1000;
      const liveRatio = Math.max(0, Math.min(1, 1 - (now - orderStartTsRef.current) / limitMs));
      const nextCombo = comboRef.current + 1;
      const fever = nextCombo >= 3;
      const isFast = liveRatio >= 0.55;
      if (fever || isFast) hapticCrit();
      else hapticSuccess();
      const pts = (fever ? 20 : 10) + (isFast ? 5 : 0);
      const nextScore = scoreRef.current + pts;
      comboRef.current = nextCombo;
      scoreRef.current = nextScore;
      setCombo(nextCombo);
      setScore(nextScore);
      setServedCount((c) => c + 1);
      if (isFast) setSpeedBonusCount((s) => s + 1);

      triggerFloatPopup(
        fever
          ? `+${pts} FEVER!${isFast ? ' · SIÊU TỐC' : ''}`
          : isFast
            ? `+${pts} SIÊU TỐC!`
            : `+${pts}đ`,
        fever ? 'fever' : isFast ? 'speed' : 'good',
      );
      setFeedback(
        `${fever ? 'FEVER ×2! ' : ''}${isFast ? 'Siêu tốc! ' : ''}Phục vụ chuẩn "${plate.word.word}" (+${pts}đ)`,
      );

      const nextOrd = pickNextOrder(targetsRef.current, curOrder.id);
      orderRef.current = nextOrd;
      setOrderWord(nextOrd);
      resetOrderTimer();

      // Ensure new order immediately exists on belt if not already present
      const hasNextOrd = remaining.some(
        (p) => p.word.id === nextOrd.id && getPlateCurrentX(p, now) > 40,
      );
      if (!hasNextOrd) {
        const bw = Math.max(320, beltWidthRef.current);
        const minGap = isPhoneRef.current ? 138 : MIN_PLATE_GAP_PX;
        const speedPx = computeBeltSpeedPx(speedRef.current, bw, isPhoneRef.current);
        const widthPx = isPhoneRef.current ? 112 : 146;
        const lane0Max = remaining
          .filter((p) => p.lane === 0)
          .reduce((m, p) => Math.max(m, getPlateCurrentX(p, now)), 0);
        const lane1Max = remaining
          .filter((p) => p.lane === 1)
          .reduce((m, p) => Math.max(m, getPlateCurrentX(p, now)), 0);
        const lane: 0 | 1 = lane0Max <= lane1Max ? 0 : 1;
        const spawnX = Math.max(bw - 10, (lane === 0 ? lane0Max : lane1Max) + minGap);
        remaining.push({
          uid: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          word: nextOrd,
          lane,
          spawnX,
          spawnTs: now,
          speedPx,
          widthPx,
          animX: new Animated.Value(spawnX),
          accent: PLATE_COLORS[Math.floor(Math.random() * PLATE_COLORS.length)]!,
        });
      }

      platesRef.current = remaining;
      setPlates([...remaining]);
    } else {
      hapticError();
      platesRef.current = remaining;
      setPlates([...remaining]);

      const nextHearts = Math.max(0, heartsRef.current - 1);
      heartsRef.current = nextHearts;
      comboRef.current = 0;
      setHearts(nextHearts);
      setCombo(0);
      triggerOrderShake();
      triggerFloatPopup('-1 TIM · NHẦM MÓN!', 'miss');
      setMissedWords((prev) =>
        prev.some((m) => m.id === curOrder.id) ? prev : [...prev, curOrder],
      );
      setFeedback(`Nhầm món "${plate.word.word}" (${plate.word.meaning})! Khách gọi "${curOrder.meaning}". -1 tim`);
      if (nextHearts <= 0) {
        finishGame(scoreRef.current);
      }
    }
  };

  const handleLanePress = (laneIdx: 0 | 1, tapX: number) => {
    if (phaseRef.current !== 'playing' || !orderRef.current || !Number.isFinite(tapX)) return;
    const now = getNowMs();
    const hitPad = isPhoneRef.current ? 16 : 12;
    let bestPlate: SushiPlate | null = null;
    let bestDist = Infinity;

    for (const p of platesRef.current) {
      if (p.lane !== laneIdx) continue;
      const curX = getPlateCurrentX(p, now);
      if (tapX >= curX - hitPad && tapX <= curX + p.widthPx + hitPad) {
        const center = curX + p.widthPx / 2;
        const dist = Math.abs(tapX - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestPlate = p;
        }
      }
    }

    if (bestPlate) {
      handleTapPlate(bestPlate);
    }
  };

  const finishShiftRef = useRef<() => void>(() => {});
  finishShiftRef.current = () => finishGame(scoreRef.current);
  const onShiftExpire = useRef(() => finishShiftRef.current()).current;

  const isFever = combo >= 3;

  return (
    <AppShell scroll={!isPhone || phase !== 'playing'}>
      <TopHeader
        mode="subpage"
        title="Quán Sushi Băng Chuyền"
        subtitle={
          isPhone && phase === 'playing'
            ? undefined
            : `Nhận diện nhanh Kanji (${words.length} từ) · Kỷ lục: ${bestScore}đ`
        }
        rightSlot={
          <View style={styles.headerBadge}>
            <SushiPlateIcon size={15} color={nihongoTheme.colors.teal} />
            <Text style={styles.headerBadgeText}>{orderLimitSec}s/đơn</Text>
          </View>
        }
      />

      {phase === 'setup' ? (
        <View style={styles.card}>
          <GameDeckSelector
            words={words}
            folders={folders}
            value={deckSelection}
            onChange={handleDeckChange}
            accentColor={nihongoTheme.colors.teal}
          />

          <Text style={styles.label}>Tốc độ băng chuyền &amp; Thời gian mỗi đơn</Text>
          <View style={styles.row}>
            {(
              [
                ['Chậm', '14s/đơn'],
                ['Vừa', '10s/đơn'],
                ['Nhanh', '7.5s/đơn'],
              ] as const
            ).map(([sp, limitText]) => (
              <Pressable
                key={sp}
                style={[styles.chip, speed === sp && styles.chipActive]}
                onPress={() => setSpeed(sp)}
              >
                <Text style={[styles.chipText, speed === sp && styles.chipTextActive]}>
                  {sp} ({limitText})
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Hiện cách đọc Kana phụ dưới chữ Kanji</Text>
            <Switch
              value={showKana}
              onValueChange={setShowKana}
              trackColor={{ false: nihongoTheme.colors.trackNeutral, true: nihongoTheme.colors.teal }}
            />
          </View>

          <View style={styles.rulesCard}>
            <Text style={styles.rulesText}>
              Chạm đúng đĩa khớp nghĩa khách gọi trước khi hết giờ. Giữ chuỗi 3 đĩa để nhân đôi điểm.
            </Text>
          </View>

          <Pressable
            style={[styles.primaryBtn, (loading || previewCount === 0) && styles.btnDisabled]}
            disabled={loading || previewCount === 0}
            onPress={startGame}
          >
            <Text style={styles.primaryBtnText}>
              {loading
                ? 'Đang mở quán...'
                : previewCount === 0
                  ? 'Chưa có từ khớp bộ lọc'
                  : `Mở cửa Quán Sushi (${deckSelection.limitCount > 0 ? Math.min(deckSelection.limitCount, previewCount) : previewCount} từ)`}
            </Text>
          </Pressable>
        </View>
      ) : phase === 'playing' && orderWord ? (
        <View style={[styles.sectionGap, isPhone && styles.sectionGapPhone]}>
          {!isPhone ? (
            <View style={styles.broadNotice}>
              <Text style={styles.broadNoticeText}>
                Bộ từ: {activeDeckLabel} ({activeDeckCount} từ đang phục vụ)
              </Text>
            </View>
          ) : null}

          {/* HUD & Customer Order with shake, floating score, and patience timer */}
          <Animated.View
            style={[
              styles.card,
              isPhone && styles.cardPhone,
              isFever && styles.cardFever,
              { transform: [{ translateX: orderShakeAnim }] },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.floatPopup,
                floatTone === 'fever' && styles.floatFever,
                floatTone === 'speed' && styles.floatSpeed,
                floatTone === 'miss' && styles.floatMiss,
                { opacity: floatOpacity, transform: [{ translateY: floatY }] },
              ]}
            >
              <Text style={styles.floatPopupText}>{floatText}</Text>
            </Animated.View>

            <View style={styles.hudRow}>
              <ShiftClock
                running={phase === 'playing'}
                runId={gameRunId}
                initialSec={90}
                onExpire={onShiftExpire}
              />
              <View style={styles.heartsRow}>
                {[0, 1, 2].map((i) => (
                  <HeartIcon
                    key={i}
                    size={16}
                    color={i < hearts ? nihongoTheme.colors.danger : nihongoTheme.colors.trackNeutral}
                    filled={i < hearts}
                  />
                ))}
              </View>
              <Text style={styles.hudStat}>Điểm: {score}</Text>
              {isFever ? (
                <Animated.View style={[styles.feverPill, { transform: [{ scale: feverPulseAnim }] }]}>
                  <Text style={styles.feverText}>FEVER ×2 ({combo})</Text>
                </Animated.View>
              ) : combo >= 2 ? (
                <View style={styles.comboPill}>
                  <Text style={styles.comboText}>Chuỗi {combo}/3</Text>
                </View>
              ) : null}
              <Pressable onPress={() => finishGame(scoreRef.current)}>
                <Text style={styles.stopText}>Dừng</Text>
              </Pressable>
            </View>

            <View style={[styles.orderBubble, isPhone && styles.orderBubblePhone]}>
              <ShibaAvatar size={isPhone ? 36 : 48} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.orderHeaderRow}>
                  <Text style={styles.orderEyebrow}>KHÁCH HÀNG SHIBA GỌI MÓN:</Text>
                  <OrderCountdownBadge
                    running={phase === 'playing'}
                    orderRunId={orderRunId}
                    limitSec={orderLimitSec}
                  />
                </View>
                <Text style={[styles.orderMeaning, isPhone && styles.orderMeaningPhone]}>
                  {orderWord.meaning}
                </Text>
                {hasValidSino(orderWord.sinoVietnamese) ? (
                  <Text style={styles.orderHint}>Âm Hán Việt: {orderWord.sinoVietnamese}</Text>
                ) : null}
                <OrderProgressBar
                  running={phase === 'playing'}
                  orderRunId={orderRunId}
                  limitSec={orderLimitSec}
                  orderTimerAnim={orderTimerAnim}
                />
              </View>
            </View>
          </Animated.View>

          {/* True UI-Thread Two-Lane Conveyor Belt */}
          <View
            style={[styles.beltShell, isPhone && styles.beltShellPhone, isFever && styles.beltShellFever]}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 120) {
                beltWidthRef.current = w;
                beltMeasuredRef.current = true;
              }
            }}
          >
            {([0, 1] as const).map((laneIdx) => (
              <Pressable
                key={laneIdx}
                style={[styles.laneTrack, isPhone && styles.laneTrackPhone, styles.lanePressable]}
                onPressIn={(e) => {
                  const tapX = extractLaneTapX(e);
                  if (tapX !== null) handleLanePress(laneIdx, tapX);
                }}
              >
                <View pointerEvents="none" style={styles.beltLine}>
                  <BeltSlats beltSlatAnim={beltSlatAnim} isPhone={isPhone} />
                </View>
                {plates
                  .filter((p) => p.lane === laneIdx)
                  .map((p) => (
                    <SushiPlateItem key={p.uid} plate={p} isPhone={isPhone} showKana={showKana} />
                  ))}
              </Pressable>
            ))}
          </View>

          <Text
            style={[styles.feedbackBar, isPhone && styles.feedbackBarPhone]}
            numberOfLines={isPhone ? 2 : undefined}
          >
            {feedback}
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.summaryTitle}>Hết ca phục vụ! Tổng điểm: {score}</Text>
          <Text style={styles.summarySub}>
            Phục vụ chuẩn {servedCount} đĩa ({speedBonusCount} lần Siêu tốc) · Kỷ lục: {bestScore}đ
          </Text>

          {ksMsg ? (
            <View style={styles.ksBanner}>
              <CoinKsIcon size={15} color={nihongoTheme.colors.warningText} />
              <Text style={styles.ksBannerText}>{ksMsg}</Text>
            </View>
          ) : null}

          {missedWords.length > 0 ? (
            <View style={styles.missedBox}>
              <Text style={styles.label}>Từ vừa bỏ lỡ / phục vụ nhầm ({missedWords.length})</Text>
              {missedWords.map((w) => (
                <Pressable
                  key={w.id}
                  style={styles.missedRow}
                  onPress={() => void speakJapanese(w.reading || w.word)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.missedWord}>
                      {w.word} {w.reading && w.reading !== w.word ? `(${w.reading})` : ''}
                    </Text>
                    <Text style={styles.missedMean}>{w.meaning}</Text>
                  </View>
                  <VolumeIcon size={16} color={nihongoTheme.colors.accentHover} />
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.rulesText}>Hoàn hảo! Không để khách chờ trượt món nào.</Text>
          )}

          <View style={styles.row}>
            <Pressable style={styles.outlineBtn} onPress={() => setPhase('setup')}>
              <Text style={styles.outlineBtnText}>Chỉnh tốc độ</Text>
            </Pressable>
            <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={startGame}>
              <Text style={styles.primaryBtnText}>Mở ca mới</Text>
            </Pressable>
          </View>
        </View>
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  sectionGap: {
    gap: 12,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: nihongoTheme.colors.tealBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.tealBorder,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  headerBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: nihongoTheme.colors.teal,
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
  cardFever: {
    borderColor: nihongoTheme.colors.warning,
    borderWidth: 1.5,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    color: nihongoTheme.colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: nihongoTheme.radius.pill,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  chipActive: {
    backgroundColor: nihongoTheme.colors.teal,
  },
  chipText: {
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
    fontSize: 13,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  rulesCard: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 13,
    gap: 5,
  },
  rulesText: {
    fontSize: 12.5,
    lineHeight: 19,
    color: nihongoTheme.colors.textSecondary,
  },
  primaryBtn: {
    backgroundColor: nihongoTheme.colors.teal,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    backgroundColor: '#FFFFFF',
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  outlineBtnText: {
    fontWeight: '700',
    fontSize: 13,
    color: nihongoTheme.colors.textPrimary,
  },
  broadNotice: {
    backgroundColor: nihongoTheme.colors.tealBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.tealBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  broadNoticeText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: nihongoTheme.colors.teal,
  },
  floatPopup: {
    position: 'absolute',
    alignSelf: 'center',
    top: 10,
    zIndex: 20,
    backgroundColor: nihongoTheme.colors.teal,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  floatFever: {
    backgroundColor: nihongoTheme.colors.warning,
  },
  floatSpeed: {
    backgroundColor: nihongoTheme.colors.indigo,
  },
  floatMiss: {
    backgroundColor: nihongoTheme.colors.danger,
  },
  floatPopupText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12.5,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  hudClockGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heartsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hudStat: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  feverPill: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warning,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  feverText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: nihongoTheme.colors.warningText,
  },
  comboPill: {
    backgroundColor: nihongoTheme.colors.tealBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.tealBorder,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  comboText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: nihongoTheme.colors.teal,
  },
  stopText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: nihongoTheme.colors.dangerText,
  },
  orderBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.accentBorder,
    padding: 13,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: nihongoTheme.colors.accentHover,
  },
  orderTimerTextWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  orderTimerText: {
    fontSize: 12,
    fontWeight: '800',
  },
  orderMeaning: {
    fontSize: 20,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  orderHint: {
    fontSize: 12,
    color: nihongoTheme.colors.textSecondary,
    fontWeight: '600',
  },
  orderTimerTrack: {
    height: 6,
    backgroundColor: nihongoTheme.colors.trackNeutral,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 3,
  },
  orderTimerFill: {
    height: '100%',
    borderRadius: 4,
  },
  beltShell: {
    backgroundColor: '#F3EAE0',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#D6C2AE',
    paddingVertical: 16,
    gap: 16,
    overflow: 'hidden',
  },
  beltShellFever: {
    borderColor: nihongoTheme.colors.warning,
    backgroundColor: nihongoTheme.colors.warningBg,
  },
  laneTrack: {
    height: 86,
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  lanePressable: Platform.OS === 'web'
    ? ({ cursor: 'pointer', userSelect: 'none' } as ViewStyle)
    : {},
  beltLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: '#E4D4C3',
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#CBB69F',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  slatTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 1440,
    height: '100%',
  },
  slatTrackWeb: Platform.OS === 'web'
    ? ({
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: -48,
        backgroundImage:
          'repeating-linear-gradient(90deg, transparent 0px, transparent 46px, rgba(160, 130, 100, 0.28) 46px, rgba(160, 130, 100, 0.28) 48px)',
        willChange: 'transform',
      } as ViewStyle)
    : { display: 'none' },
  beltSlat: {
    width: 48,
    height: '100%',
    borderRightWidth: 2,
    borderRightColor: 'rgba(160, 130, 100, 0.28)',
  },
  plateAnchor: {
    position: 'absolute',
    left: 0,
    top: 7,
  },
  plateOuter: {
    minWidth: 118,
    maxWidth: 174,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderBottomWidth: 5,
    backgroundColor: '#FFFFFF',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platePressed: {
    transform: [{ scale: 0.92 }],
  },
  plateInnerRing: {
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderLight,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 102,
    height: '100%',
  },
  plateWord: {
    fontSize: 17,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  plateReading: {
    fontSize: 11,
    fontWeight: '600',
    color: nihongoTheme.colors.accentHover,
  },
  feedbackBar: {
    fontSize: 13,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
    backgroundColor: nihongoTheme.colors.surface,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'center',
  },
  summaryTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  summarySub: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.teal,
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
  missedBox: {
    gap: 8,
  },
  missedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: nihongoTheme.colors.dangerBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  missedWord: {
    fontSize: 14,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  missedMean: {
    fontSize: 12.5,
    color: nihongoTheme.colors.dangerText,
  },
  sectionGapPhone: {
    gap: 8,
  },
  cardPhone: {
    padding: 12,
    gap: 8,
    borderRadius: 18,
  },
  orderBubblePhone: {
    padding: 9,
    gap: 10,
    borderRadius: 14,
  },
  orderMeaningPhone: {
    fontSize: 17,
  },
  beltShellPhone: {
    paddingVertical: 10,
    gap: 10,
    borderRadius: 18,
  },
  laneTrackPhone: {
    height: 68,
  },
  slatTrackPhone: {
    width: 768,
  },
  plateAnchorPhone: {
    top: 5,
  },
  plateOuterPhone: {
    minWidth: 92,
    maxWidth: 126,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    borderBottomWidth: 3,
    padding: 3,
  },
  plateInnerPhone: {
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 80,
  },
  plateWordPhone: {
    fontSize: 15,
  },
  feedbackBarPhone: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    fontSize: 12,
  },
});
