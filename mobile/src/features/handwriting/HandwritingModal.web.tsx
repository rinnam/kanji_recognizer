import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { nihongoTheme } from '../../theme/nihongo-theme';
import { AlertCircleIcon, TrashIcon, UndoIcon } from '../../components/AppIcons';
import { lookupKanji } from '../../domain/entities/kanji/model/kanji-dict';
import {
  mergeWebPredictions,
  recognizeKanjiApi,
  type KanjiPredictionItem,
  type KanjiSegmentResult,
} from './kanji-recognition-client';

declare global {
  interface Window {
    KanjiCanvas?: {
      init: (id: string) => void;
      recognize: (id: string) => string;
      erase: (id: string) => void;
      deleteLast: (id: string) => void;
      refPatterns: unknown[];
      [key: string]: any;
    };
  }
}

interface HandwritingModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectKanji: (kanji: string) => void;
}

/**
 * Draws the transparent KanjiCanvas element onto a solid #FFFFFF offscreen
 * canvas preserving the canvas aspect ratio so ONNX/PyTorch never gets black bg.
 */
function exportCanvasAsWhiteBgBase64(canvasEl: HTMLCanvasElement): string | null {
  const w = canvasEl.width || 280;
  const h = canvasEl.height || 200;
  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(canvasEl, 0, 0, w, h);
  return offscreen.toDataURL('image/png');
}

function redrawCanvas(
  canvasEl: HTMLCanvasElement | null,
  strokes: number[][][],
  activeStroke?: number[][] | null,
): void {
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  ctx.strokeStyle = '#15291E';
  ctx.fillStyle = '#15291E';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const all = activeStroke && activeStroke.length > 0 ? [...strokes, activeStroke] : strokes;
  for (const stroke of all) {
    if (!stroke || stroke.length === 0) continue;
    if (stroke.length === 1) {
      const pt = stroke[0]!;
      ctx.beginPath();
      ctx.arc(pt[0]!, pt[1]!, 2.25, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(stroke[0]![0]!, stroke[0]![1]!);
    for (let i = 1; i < stroke.length; i++) {
      ctx.lineTo(stroke[i]![0]!, stroke[i]![1]!);
    }
    ctx.stroke();
  }
}

function recognizeLocalStrokesSafely(strokes: number[][][]): string[] {
  const kc = window.KanjiCanvas;
  if (!kc || !kc.refPatterns?.length || strokes.length === 0) return [];
  const tempId = `__headless_${Math.random().toString(36).slice(2, 8)}`;
  kc[`canvas_${tempId}`] = { dataset: {} };
  kc[`ctx_${tempId}`] = {
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    closePath: () => {},
    fillRect: () => {},
    strokeText: () => {},
    fillText: () => {},
  };
  kc[`w_${tempId}`] = 280;
  kc[`h_${tempId}`] = 280;
  kc[`recordedPattern_${tempId}`] = strokes;
  try {
    const raw = kc.recognize(tempId);
    if (!raw || typeof raw !== 'string') return [];
    return raw.trim().split(/\s+/).filter(Boolean);
  } catch {
    return [];
  } finally {
    delete kc[`canvas_${tempId}`];
    delete kc[`ctx_${tempId}`];
    delete kc[`w_${tempId}`];
    delete kc[`h_${tempId}`];
    delete kc[`recordedPattern_${tempId}`];
  }
}

export function HandwritingModal({
  visible,
  onClose,
  onSelectKanji,
}: HandwritingModalProps) {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const isDesktop = winWidth >= 900;
  const isTablet = winWidth >= 640 && winWidth < 900;
  const cardMaxWidth = isDesktop ? 780 : isTablet ? 620 : 460;
  const canvasWidth = isDesktop
    ? Math.min(732, Math.floor(winWidth - 120))
    : isTablet
    ? Math.min(572, Math.floor(winWidth - 100))
    : Math.min(412, Math.max(280, Math.floor(winWidth - 72)));
  const canvasHeight = isDesktop
    ? Math.min(260, Math.max(210, Math.floor(winHeight * 0.34)))
    : isTablet
    ? 230
    : winWidth >= 460
    ? 200
    : 180;
  const verticalGuidesBg = isDesktop
    ? 'linear-gradient(to right, transparent 24.9%, #EAF1EC 24.9%, #EAF1EC 25.1%, transparent 25.1%, transparent 49.9%, #EAF1EC 49.9%, #EAF1EC 50.1%, transparent 50.1%, transparent 74.9%, #EAF1EC 74.9%, #EAF1EC 75.1%, transparent 75.1%)'
    : 'linear-gradient(to right, transparent 33.2%, #EAF1EC 33.2%, #EAF1EC 33.5%, transparent 33.5%, transparent 66.5%, #EAF1EC 66.5%, #EAF1EC 66.8%, transparent 66.8%)';

  const canvasId = useRef(`kanji-canvas-${Math.random().toString(36).slice(2, 8)}`).current;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const strokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const strokesRef = useRef<number[][][]>([]);
  const activeStrokeRef = useRef<number[][] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);

  const [predictions, setPredictions] = useState<KanjiPredictionItem[]>([]);
  const [segments, setSegments] = useState<KanjiSegmentResult[]>([]);
  const [selectedChars, setSelectedChars] = useState<string[]>([]);
  const [activeSegIdx, setActiveSegIdx] = useState(0);
  const [forceSingleChar, setForceSingleChar] = useState(false);

  const [recognizing, setRecognizing] = useState(false);
  const [recognizeError, setRecognizeError] = useState<string | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);

  const recognizeFromCanvasOrImage = useCallback(
    async (
      imageBase64: string,
      isUpload: boolean,
      strokes?: number[][][],
      autoSegmentOverride?: boolean,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const autoSegment =
        typeof autoSegmentOverride === 'boolean' ? autoSegmentOverride : !forceSingleChar;

      setRecognizing(true);
      setRecognizeError(null);
      try {
        const res = await recognizeKanjiApi(
          {
            imageBase64,
            mode: isUpload ? 'cnn' : 'hybrid',
            isUpload,
            canvasWidth,
            canvasHeight,
            autoSegment,
            ...(strokes && strokes.length > 0 ? { strokes, canvasSize: canvasWidth } : {}),
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        if (res.isCompound && res.segments && res.segments.length > 1) {
          setSegments(res.segments);
          setSelectedChars(res.segments.map((seg) => seg.predictions[0]?.kanji || ''));
          setActiveSegIdx((prev) => Math.min(prev, res.segments!.length - 1));
          setPredictions(res.segments[0]?.predictions ?? res.predictions);
          return;
        }

        setSegments([]);
        setSelectedChars([]);
        setActiveSegIdx(0);

        if (isUpload) {
          setPredictions(res.predictions);
          if (!res.cnnAvailable && res.fallbackReason) {
            setRecognizeError(res.fallbackReason);
          }
          return;
        }

        const localCandidates = recognizeLocalStrokesSafely(strokes ?? []);
        const cnnItems = res.predictions.filter((p) => p.source === 'efficientnet-b3');
        setPredictions(mergeWebPredictions(cnnItems, localCandidates, 'hybrid'));
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối AI nhận diện';
        if (!isUpload && strokes && strokes.length > 0) {
          const localCandidates = recognizeLocalStrokesSafely(strokes);
          setSegments([]);
          setSelectedChars([]);
          setActiveSegIdx(0);
          setPredictions(mergeWebPredictions([], localCandidates, 'strokes'));
        } else {
          setRecognizeError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setRecognizing(false);
        }
      }
    },
    [canvasHeight, canvasWidth, forceSingleChar],
  );

  const runRecognition = useCallback(
    (autoSegmentOverride?: boolean) => {
      if (uploadedPreview) {
        void recognizeFromCanvasOrImage(
          uploadedPreview,
          true,
          undefined,
          autoSegmentOverride,
        );
        return;
      }

      try {
        const strokes = strokesRef.current;
        const count = strokes.length;
        setStrokeCount(count);
        setRecognizeError(null);

        if (count === 0) {
          abortRef.current?.abort();
          setPredictions([]);
          setSegments([]);
          setSelectedChars([]);
          setActiveSegIdx(0);
          setRecognizing(false);
          return;
        }

        const effectiveAutoSegment =
          typeof autoSegmentOverride === 'boolean' ? autoSegmentOverride : !forceSingleChar;

        let ax0 = Infinity;
        let ay0 = Infinity;
        let ax1 = -Infinity;
        let ay1 = -Infinity;
        for (const stroke of strokes) {
          for (const pt of stroke) {
            if (pt.length < 2) continue;
            if (pt[0]! < ax0) ax0 = pt[0]!;
            if (pt[1]! < ay0) ay0 = pt[1]!;
            if (pt[0]! > ax1) ax1 = pt[0]!;
            if (pt[1]! > ay1) ay1 = pt[1]!;
          }
        }
        const looksCompound =
          count > 1 &&
          ay1 > ay0 &&
          (ax1 - ax0) / Math.max(ay1 - ay0, 1) >= 1.32 &&
          effectiveAutoSegment;

        if (looksCompound) {
          if (segments.length <= 1) {
            setPredictions([]);
          }
        } else {
          const localCandidates = recognizeLocalStrokesSafely(strokes);
          if (localCandidates.length > 0 && segments.length <= 1) {
            setPredictions(mergeWebPredictions([], localCandidates, 'strokes'));
          }
        }

        const canvasEl = document.getElementById(canvasId) as HTMLCanvasElement | null;
        if (!canvasEl) return;
        const imageBase64 = exportCanvasAsWhiteBgBase64(canvasEl);
        if (!imageBase64) return;

        void recognizeFromCanvasOrImage(imageBase64, false, strokes, autoSegmentOverride);
      } catch (err) {
        console.error('Recognition error:', err);
      }
    },
    [canvasId, forceSingleChar, recognizeFromCanvasOrImage, segments.length, uploadedPreview],
  );

  const runRecognitionRef = useRef(runRecognition);
  runRecognitionRef.current = runRecognition;

  useEffect(() => {
    if (!visible) {
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
        strokeTimerRef.current = null;
      }
      abortRef.current?.abort();
      strokesRef.current = [];
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      setUploadedPreview(null);
      setPredictions([]);
      setSegments([]);
      setSelectedChars([]);
      setActiveSegIdx(0);
      setForceSingleChar(false);
      setRecognizeError(null);
      setRecognizing(false);
      setStrokeCount(0);
      return;
    }
    return () => {
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
        strokeTimerRef.current = null;
      }
      abortRef.current?.abort();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;

    let isMounted = true;

    async function loadScript(src: string): Promise<void> {
      return new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[src="${src}"]`);
        if (existing) {
          resolve();
          return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error(`Không thể nạp file ${src}`));
        document.body.appendChild(s);
      });
    }

    async function initScripts() {
      setLoading(true);
      setLoadError(null);

      try {
        if (!window.KanjiCanvas) {
          await loadScript('/kanji-canvas.js');
        }
        if (!window.KanjiCanvas?.refPatterns?.length) {
          await loadScript('/ref-patterns.js');
        }

        if (isMounted) {
          setIsReady(true);
          setLoading(false);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : 'Lỗi tải mô hình chữ viết tay';
          setLoadError(msg);
          setLoading(false);
        }
      }
    }

    void initScripts();

    return () => {
      isMounted = false;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !isReady) return;

    const canvasEl = document.getElementById(canvasId) as HTMLCanvasElement | null;
    if (!canvasEl) return;

    redrawCanvas(canvasEl, strokesRef.current, activeStrokeRef.current);

    const getCanvasPoint = (e: PointerEvent): [number, number] => {
      const rect = canvasEl.getBoundingClientRect();
      const scaleX = rect.width > 0 ? canvasEl.width / rect.width : 1;
      const scaleY = rect.height > 0 ? canvasEl.height / rect.height : 1;
      const x = Math.max(0, Math.min(canvasEl.width, (e.clientX - rect.left) * scaleX));
      const y = Math.max(0, Math.min(canvasEl.height, (e.clientY - rect.top) * scaleY));
      return [x, y];
    };

    const finishActiveStroke = (pointerId: number) => {
      if (activePointerIdRef.current !== pointerId || !activeStrokeRef.current) return;
      try {
        if (canvasEl.hasPointerCapture(pointerId)) {
          canvasEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore release error
      }
      activePointerIdRef.current = null;
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (finished.length > 0) {
        strokesRef.current = [...strokesRef.current, finished];
        redrawCanvas(canvasEl, strokesRef.current);
        setStrokeCount(strokesRef.current.length);
      }
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
      }
      strokeTimerRef.current = setTimeout(() => {
        strokeTimerRef.current = null;
        runRecognitionRef.current();
      }, 400);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
        strokeTimerRef.current = null;
      }
      const pt = getCanvasPoint(e);
      activePointerIdRef.current = e.pointerId;
      activeStrokeRef.current = [pt];
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture error
      }
      const ctx = canvasEl.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#15291E';
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 2.25, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
      e.preventDefault();
      const pt = getCanvasPoint(e);
      const last = activeStrokeRef.current[activeStrokeRef.current.length - 1];
      if (last) {
        const dx = pt[0] - last[0]!;
        const dy = pt[1] - last[1]!;
        if (dx * dx + dy * dy < 2.25) return;
        const ctx = canvasEl.getContext('2d');
        if (ctx) {
          ctx.strokeStyle = '#15291E';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(last[0]!, last[1]!);
          ctx.lineTo(pt[0], pt[1]);
          ctx.stroke();
        }
      }
      activeStrokeRef.current.push(pt);
    };

    const handlePointerUp = (e: PointerEvent) => {
      finishActiveStroke(e.pointerId);
    };

    const handlePointerCancel = (e: PointerEvent) => {
      finishActiveStroke(e.pointerId);
    };

    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerup', handlePointerUp);
    canvasEl.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
        strokeTimerRef.current = null;
      }
      activePointerIdRef.current = null;
      activeStrokeRef.current = null;
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('pointerup', handlePointerUp);
      canvasEl.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [visible, isReady, canvasId, canvasWidth, canvasHeight]);

  const handleDeleteLast = () => {
    if (uploadedPreview) {
      setUploadedPreview(null);
      setPredictions([]);
      setSegments([]);
      setSelectedChars([]);
      setActiveSegIdx(0);
      setForceSingleChar(false);
      setRecognizeError(null);
      return;
    }
    if (strokeTimerRef.current) {
      clearTimeout(strokeTimerRef.current);
      strokeTimerRef.current = null;
    }
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    const canvasEl = document.getElementById(canvasId) as HTMLCanvasElement | null;
    redrawCanvas(canvasEl, strokesRef.current);
    runRecognition();
  };

  const handleClearAll = () => {
    if (strokeTimerRef.current) {
      clearTimeout(strokeTimerRef.current);
      strokeTimerRef.current = null;
    }
    abortRef.current?.abort();
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    const canvasEl = document.getElementById(canvasId) as HTMLCanvasElement | null;
    redrawCanvas(canvasEl, []);
    setUploadedPreview(null);
    setPredictions([]);
    setSegments([]);
    setSelectedChars([]);
    setActiveSegIdx(0);
    setForceSingleChar(false);
    setRecognizeError(null);
    setRecognizing(false);
    setStrokeCount(0);
  };

  const handlePickImage = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setForceSingleChar(false);
      setUploadedPreview(dataUrl);
      void recognizeFromCanvasOrImage(dataUrl, true, undefined, true);
    };
    reader.readAsDataURL(file);
  };

  const showCanvas = !loading && !loadError && !uploadedPreview;
  const isCompoundView = segments.length > 1;
  const safeActiveSegIdx = isCompoundView
    ? Math.min(activeSegIdx, segments.length - 1)
    : 0;
  const displayedPredictions = isCompoundView
    ? (segments[safeActiveSegIdx]?.predictions ?? [])
    : predictions;
  const composedText = isCompoundView
    ? selectedChars
        .map((ch, idx) => ch || segments[idx]?.predictions[0]?.kanji || '')
        .join('')
    : '';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.card, { maxWidth: cardMaxWidth, maxHeight: '94%' }]}>
          {/* Minimal 1-row header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.title}>Vẽ Kanji</Text>
              {recognizing ? (
                <ActivityIndicator size="small" color={nihongoTheme.colors.accent} />
              ) : null}
            </View>
            <View style={styles.headerActions}>
              <Pressable
                style={[
                  styles.iconBtn,
                  strokeCount === 0 && !uploadedPreview && styles.iconBtnDisabled,
                ]}
                onPress={handleDeleteLast}
                disabled={strokeCount === 0 && !uploadedPreview}
                accessibilityLabel="Lùi nét"
              >
                <UndoIcon size={16} color={nihongoTheme.colors.textPrimary} />
              </Pressable>
              <Pressable
                style={[
                  styles.iconBtn,
                  strokeCount === 0 && !uploadedPreview && styles.iconBtnDisabled,
                ]}
                onPress={handleClearAll}
                disabled={strokeCount === 0 && !uploadedPreview}
                accessibilityLabel="Xóa"
              >
                <TrashIcon size={16} color={nihongoTheme.colors.textPrimary} />
              </Pressable>
              <Pressable style={styles.photoBtn} onPress={handlePickImage}>
                <Text style={styles.photoBtnText}>Ảnh</Text>
              </Pressable>
              <Pressable style={styles.closeBtn} onPress={onClose} accessibilityLabel="Đóng">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
          </View>

          {/* Canvas or Uploaded Image Preview */}
          <View style={[styles.canvasContainer, { minHeight: canvasHeight }]}>
            {loading ? (
              <View style={[styles.loadingBox, { height: canvasHeight }]}>
                <ActivityIndicator size="large" color={nihongoTheme.colors.accent} />
                <Text style={styles.loadingText}>Đang nạp dữ liệu nhận diện Kanji...</Text>
              </View>
            ) : loadError ? (
              <View style={[styles.loadingBox, { height: canvasHeight }]}>
                <View style={styles.errorRow}>
                  <AlertCircleIcon size={16} color={nihongoTheme.colors.dangerText} />
                  <Text style={styles.errorText}>{loadError}</Text>
                </View>
              </View>
            ) : null}

            {uploadedPreview ? (
              <View style={styles.previewWrapper}>
                <img
                  src={uploadedPreview}
                  alt="Ảnh Kanji đã tải lên"
                  style={{
                    width: `${Math.min(canvasWidth, 480)}px`,
                    height: `${Math.min(canvasHeight, 260)}px`,
                    objectFit: 'contain',
                    borderRadius: '14px',
                    backgroundColor: '#FFFFFF',
                    border: `2px solid ${nihongoTheme.colors.borderWarm}`,
                  }}
                />
                <Pressable
                  style={styles.backToDrawBtn}
                  onPress={() => {
                    setUploadedPreview(null);
                    setPredictions([]);
                    setSegments([]);
                    setSelectedChars([]);
                    setActiveSegIdx(0);
                    setForceSingleChar(false);
                    setRecognizeError(null);
                  }}
                >
                  <Text style={styles.backToDrawText}>Quay lại vẽ tay</Text>
                </Pressable>
              </View>
            ) : null}

            <div
              style={{
                display: showCanvas ? 'flex' : 'none',
                justifyContent: 'center',
                alignItems: 'center',
                position: 'relative',
                width: `${canvasWidth}px`,
                height: `${canvasHeight}px`,
              }}
            >
              <canvas
                key={`${canvasWidth}x${canvasHeight}`}
                id={canvasId}
                data-stroke-numbers="false"
                width={canvasWidth}
                height={canvasHeight}
                style={{
                  width: `${canvasWidth}px`,
                  height: `${canvasHeight}px`,
                  backgroundColor: '#FFFFFF',
                  border: `1.5px solid ${nihongoTheme.colors.borderWarm}`,
                  borderRadius: '14px',
                  cursor: 'crosshair',
                  touchAction: 'none',
                  backgroundImage: `
                    ${verticalGuidesBg},
                    linear-gradient(to bottom, transparent 49.7%, #EAF1EC 49.7%, #EAF1EC 50.3%, transparent 50.3%)
                  `,
                }}
              />
              {strokeCount === 0 ? (
                <div
                  style={{
                    position: 'absolute',
                    pointerEvents: 'none',
                    color: 'rgba(83, 102, 88, 0.45)',
                    fontSize: '14px',
                    fontWeight: 500,
                    letterSpacing: '0.2px',
                  }}
                >
                  Vẽ vào đây
                </div>
              ) : null}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              style={{ display: 'none' }}
            />
          </View>

          {/* Candidate suggestions */}
          <View style={styles.candidatesSection}>
            {isCompoundView ? (
              <View style={styles.compoundBar}>
                <View style={styles.compoundSlotsRow}>
                  {segments.map((seg, idx) => {
                    const isActive = idx === safeActiveSegIdx;
                    const ch = selectedChars[idx] || seg.predictions[0]?.kanji || '?';
                    return (
                      <Pressable
                        key={`slot-${seg.index}`}
                        style={[
                          styles.compoundSlotTab,
                          isActive && styles.compoundSlotTabActive,
                        ]}
                        onPress={() => setActiveSegIdx(idx)}
                      >
                        <Text
                          style={[
                            styles.compoundSlotChar,
                            isActive && styles.compoundSlotCharActive,
                          ]}
                        >
                          {ch}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.compoundActionsRow}>
                  <Pressable
                    style={styles.compoundMergeBtn}
                    onPress={() => {
                      setForceSingleChar(true);
                      runRecognition(false);
                    }}
                  >
                    <Text style={styles.compoundMergeText}>1 chữ</Text>
                  </Pressable>
                  <Pressable
                    style={styles.compoundLookupBtn}
                    onPress={() => {
                      if (!composedText) return;
                      onSelectKanji(composedText);
                      onClose();
                    }}
                  >
                    <Text style={styles.compoundLookupText}>Tra {composedText}</Text>
                  </Pressable>
                </View>
              </View>
            ) : forceSingleChar && (strokeCount > 0 || Boolean(uploadedPreview)) ? (
              <View style={styles.singleForceRow}>
                <Pressable
                  style={styles.resegmentBtn}
                  onPress={() => {
                    setForceSingleChar(false);
                    runRecognition(true);
                  }}
                >
                  <Text style={styles.resegmentText}>Tách cụm</Text>
                </Pressable>
              </View>
            ) : null}

            {recognizeError ? (
              <View style={styles.inlineWarning}>
                <AlertCircleIcon size={14} color={nihongoTheme.colors.dangerText} />
                <Text style={styles.inlineWarningText}>{recognizeError}</Text>
              </View>
            ) : null}

            {displayedPredictions.length > 0 ? (
              <View
                style={[
                  styles.candidatesRow,
                  isDesktop && styles.candidatesRowDesktop,
                ]}
              >
                {displayedPredictions.slice(0, 10).map((item, idx) => {
                  const hv = (
                    item.meaningHv ||
                    lookupKanji(item.kanji)?.sinoVietnamese ||
                    ''
                  ).toUpperCase();
                  const isHighlighted = isCompoundView
                    ? selectedChars[safeActiveSegIdx] === item.kanji
                    : idx === 0;
                  return (
                    <Pressable
                      key={`${item.kanji}-${idx}`}
                      style={[
                        styles.candidateChip,
                        isDesktop && styles.candidateChipDesktop,
                        isHighlighted && styles.candidateChipSelected,
                      ]}
                      onPress={() => {
                        if (isCompoundView) {
                          setSelectedChars((prev) => {
                            const next = segments.map(
                              (s, sIdx) => prev[sIdx] || s.predictions[0]?.kanji || '',
                            );
                            next[safeActiveSegIdx] = item.kanji;
                            return next;
                          });
                          return;
                        }
                        onSelectKanji(item.kanji);
                        onClose();
                      }}
                    >
                      <Text
                        style={[
                          styles.candidateText,
                          isHighlighted && styles.candidateTextActive,
                        ]}
                      >
                        {item.kanji}
                      </Text>
                      <Text style={styles.candidateHv} numberOfLines={1}>
                        {hv || ' '}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyCandidatesBox}>
                {recognizing ? (
                  <ActivityIndicator size="small" color={nihongoTheme.colors.accent} />
                ) : (
                  <Text style={styles.emptyCandidatesText}>
                    {strokeCount > 0 || uploadedPreview ? 'Chưa có gợi ý phù hợp' : 'Gợi ý chữ sẽ hiện tại đây'}
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: nihongoTheme.colors.backdrop,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    ...nihongoTheme.shadow.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnDisabled: {
    opacity: 0.35,
  },
  photoBtn: {
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: nihongoTheme.colors.textPrimary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  canvasContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  previewWrapper: {
    alignItems: 'center',
    gap: 8,
  },
  backToDrawBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  backToDrawText: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
  loadingBox: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: nihongoTheme.colors.textSecondary,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    color: nihongoTheme.colors.dangerText,
    fontWeight: '600',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  candidatesSection: {
    gap: 10,
  },
  inlineWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  inlineWarningText: {
    flex: 1,
    fontSize: 11.5,
    color: nihongoTheme.colors.dangerText,
    fontWeight: '600',
  },
  candidatesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  candidatesRowDesktop: {
    flexWrap: 'nowrap',
    justifyContent: 'flex-start',
    gap: 8,
  },
  candidateChip: {
    width: '18.5%',
    height: 58,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  candidateChipDesktop: {
    width: undefined,
    flex: 1,
    height: 64,
  },
  candidateChipSelected: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.accent,
  },
  compoundBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: nihongoTheme.colors.borderLight,
  },
  compoundSlotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  compoundSlotTab: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  compoundSlotTabActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
    borderBottomColor: nihongoTheme.colors.accent,
  },
  compoundSlotChar: {
    fontSize: 20,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  compoundSlotCharActive: {
    color: nihongoTheme.colors.accentHover,
  },
  compoundActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compoundMergeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
  },
  compoundMergeText: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
  compoundLookupBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: nihongoTheme.colors.accent,
  },
  compoundLookupText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  singleForceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  resegmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
  },
  resegmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.accentHover,
  },
  candidateText: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  candidateTextActive: {
    color: nihongoTheme.colors.accentHover,
  },
  candidateHv: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textMuted,
    maxWidth: '100%',
    textAlign: 'center',
    marginTop: 2,
  },
  emptyCandidatesBox: {
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyCandidatesText: {
    fontSize: 12.5,
    color: nihongoTheme.colors.textMuted,
    fontWeight: '500',
  },
});
