import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  PanResponder,
  ActivityIndicator,
  Image,
  useWindowDimensions,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { nihongoTheme } from '../../theme/nihongo-theme';
import { AlertCircleIcon, TrashIcon, UndoIcon } from '../../components/AppIcons';
import { lookupKanji } from '../../domain/entities/kanji/model/kanji-dict';
import {
  recognizeKanjiApi,
  type KanjiPredictionItem,
  type KanjiSegmentResult,
} from './kanji-recognition-client';

interface HandwritingModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectKanji: (kanji: string) => void;
}

function pointsToSvgPath(points: number[][]): string {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    const pt = points[0];
    if (!pt) return '';
    return `M ${pt[0]} ${pt[1]} L ${pt[0] + 0.1} ${pt[1] + 0.1}`;
  }
  const first = points[0];
  if (!first) return '';
  let d = `M ${first[0]} ${first[1]}`;
  for (let i = 1; i < points.length; i++) {
    const pt = points[i];
    if (pt) d += ` L ${pt[0]} ${pt[1]}`;
  }
  return d;
}

export function HandwritingModal({
  visible,
  onClose,
  onSelectKanji,
}: HandwritingModalProps) {
  const { width: winWidth } = useWindowDimensions();
  const canvasWidth = Math.min(340, Math.max(260, Math.floor(winWidth - 72)));
  const canvasHeight = 175;

  const [strokes, setStrokes] = useState<number[][][]>([]);
  const [currentStroke, setCurrentStroke] = useState<number[][]>([]);
  const [uploadedUri, setUploadedUri] = useState<string | null>(null);
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);

  const [predictions, setPredictions] = useState<KanjiPredictionItem[]>([]);
  const [segments, setSegments] = useState<KanjiSegmentResult[]>([]);
  const [selectedChars, setSelectedChars] = useState<string[]>([]);
  const [activeSegIdx, setActiveSegIdx] = useState(0);
  const [forceSingleChar, setForceSingleChar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const strokesRef = useRef<number[][][]>([]);
  strokesRef.current = strokes;

  const currentStrokeRef = useRef<number[][]>([]);
  currentStrokeRef.current = currentStroke;

  const abortRef = useRef<AbortController | null>(null);
  const strokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) {
      if (strokeTimerRef.current) {
        clearTimeout(strokeTimerRef.current);
        strokeTimerRef.current = null;
      }
      abortRef.current?.abort();
      setStrokes([]);
      setCurrentStroke([]);
      setUploadedUri(null);
      setUploadedBase64(null);
      setPredictions([]);
      setSegments([]);
      setSelectedChars([]);
      setActiveSegIdx(0);
      setForceSingleChar(false);
      setErrorMsg(null);
      setLoading(false);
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

  const recognizeStrokes = useCallback(
    async (strokesToRecognize: number[][][], autoSegmentOverride?: boolean) => {
      if (strokesToRecognize.length === 0) {
        abortRef.current?.abort();
        setPredictions([]);
        setSegments([]);
        setSelectedChars([]);
        setActiveSegIdx(0);
        setErrorMsg(null);
        setLoading(false);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const autoSegment =
        typeof autoSegmentOverride === 'boolean' ? autoSegmentOverride : !forceSingleChar;

      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await recognizeKanjiApi(
          {
            strokes: strokesToRecognize,
            mode: 'hybrid',
            canvasSize: canvasWidth,
            canvasWidth,
            canvasHeight,
            autoSegment,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        if (res.isCompound && res.segments && res.segments.length > 1) {
          setSegments(res.segments);
          setSelectedChars(res.segments.map((seg) => seg.predictions[0]?.kanji || ''));
          setActiveSegIdx((prev) => Math.min(prev, res.segments!.length - 1));
          setPredictions(res.segments[0]?.predictions ?? res.predictions ?? []);
        } else {
          setSegments([]);
          setSelectedChars([]);
          setActiveSegIdx(0);
          setPredictions(res.predictions || []);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối nhận diện Kanji');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [canvasHeight, canvasWidth, forceSingleChar],
  );

  const recognizeImage = useCallback(
    async (imageBase64: string, autoSegmentOverride?: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const autoSegment =
        typeof autoSegmentOverride === 'boolean' ? autoSegmentOverride : !forceSingleChar;

      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await recognizeKanjiApi(
          { imageBase64, mode: 'cnn', isUpload: true, autoSegment },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (res.isCompound && res.segments && res.segments.length > 1) {
          setSegments(res.segments);
          setSelectedChars(res.segments.map((seg) => seg.predictions[0]?.kanji || ''));
          setActiveSegIdx((prev) => Math.min(prev, res.segments!.length - 1));
          setPredictions(res.segments[0]?.predictions ?? res.predictions ?? []);
        } else {
          setSegments([]);
          setSelectedChars([]);
          setActiveSegIdx(0);
          setPredictions(res.predictions || []);
          if (!res.cnnAvailable && res.fallbackReason) {
            setErrorMsg(res.fallbackReason);
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi nhận diện ảnh Kanji');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [forceSingleChar],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          if (strokeTimerRef.current) {
            clearTimeout(strokeTimerRef.current);
            strokeTimerRef.current = null;
          }
          const { locationX, locationY } = evt.nativeEvent;
          const initial = [[Math.round(locationX), Math.round(locationY)]];
          setCurrentStroke(initial);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          setCurrentStroke((prev) => [
            ...prev,
            [Math.round(locationX), Math.round(locationY)],
          ]);
        },
        onPanResponderRelease: () => {
          const finished = currentStrokeRef.current;
          if (finished.length > 0) {
            const nextStrokes = [...strokesRef.current, finished];
            setStrokes(nextStrokes);
            setCurrentStroke([]);
            if (strokeTimerRef.current) {
              clearTimeout(strokeTimerRef.current);
            }
            strokeTimerRef.current = setTimeout(() => {
              strokeTimerRef.current = null;
              void recognizeStrokes(nextStrokes);
            }, 350);
          }
        },
      }),
    [recognizeStrokes],
  );

  const handleDeleteLast = () => {
    if (uploadedUri) {
      setUploadedUri(null);
      setUploadedBase64(null);
      setPredictions([]);
      setSegments([]);
      setSelectedChars([]);
      setActiveSegIdx(0);
      setForceSingleChar(false);
      setErrorMsg(null);
      return;
    }
    if (strokes.length === 0) return;
    const nextStrokes = strokes.slice(0, -1);
    setStrokes(nextStrokes);
    void recognizeStrokes(nextStrokes);
  };

  const handleClearAll = () => {
    if (strokeTimerRef.current) {
      clearTimeout(strokeTimerRef.current);
      strokeTimerRef.current = null;
    }
    abortRef.current?.abort();
    setStrokes([]);
    setCurrentStroke([]);
    setUploadedUri(null);
    setUploadedBase64(null);
    setPredictions([]);
    setSegments([]);
    setSelectedChars([]);
    setActiveSegIdx(0);
    setForceSingleChar(false);
    setErrorMsg(null);
    setLoading(false);
  };

  const handlePickImage = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: 'base64',
      });
      if (!base64) return;
      const mime = asset.mimeType || 'image/png';
      const dataUrl = `data:${mime};base64,${base64}`;
      setForceSingleChar(false);
      setUploadedUri(asset.uri);
      setUploadedBase64(dataUrl);
      void recognizeImage(dataUrl, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc tệp ảnh');
    }
  };

  const totalStrokeCount = strokes.length + (currentStroke.length > 0 ? 1 : 0);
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          {/* Minimal 1-row header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.title}>Vẽ Kanji</Text>
              {loading ? (
                <ActivityIndicator size="small" color={nihongoTheme.colors.accent} />
              ) : null}
            </View>
            <View style={styles.headerActions}>
              <Pressable
                style={[
                  styles.iconBtn,
                  strokes.length === 0 && !uploadedUri && styles.iconBtnDisabled,
                ]}
                onPress={handleDeleteLast}
                disabled={strokes.length === 0 && !uploadedUri}
                accessibilityLabel="Lùi nét"
              >
                <UndoIcon size={16} color={nihongoTheme.colors.textPrimary} />
              </Pressable>
              <Pressable
                style={[
                  styles.iconBtn,
                  strokes.length === 0 && !uploadedUri && styles.iconBtnDisabled,
                ]}
                onPress={handleClearAll}
                disabled={strokes.length === 0 && !uploadedUri}
                accessibilityLabel="Xóa"
              >
                <TrashIcon size={16} color={nihongoTheme.colors.textPrimary} />
              </Pressable>
              <Pressable style={styles.photoBtn} onPress={() => void handlePickImage()}>
                <Text style={styles.photoBtnText}>Ảnh</Text>
              </Pressable>
              <Pressable style={styles.closeBtn} onPress={onClose} accessibilityLabel="Đóng">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
          </View>

          {/* Canvas Box or Uploaded Image Preview */}
          <View style={styles.canvasContainer}>
            {uploadedUri ? (
              <View style={styles.previewWrapper}>
                <Image
                  source={{ uri: uploadedUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
                <Pressable
                  style={styles.backToDrawBtn}
                  onPress={() => {
                    setUploadedUri(null);
                    setUploadedBase64(null);
                    setPredictions([]);
                    setSegments([]);
                    setSelectedChars([]);
                    setActiveSegIdx(0);
                    setForceSingleChar(false);
                    setErrorMsg(null);
                  }}
                >
                  <Text style={styles.backToDrawText}>Quay lại vẽ tay</Text>
                </Pressable>
              </View>
            ) : (
              <View
                style={[styles.canvasBox, { width: canvasWidth, height: canvasHeight }]}
                {...panResponder.panHandlers}
              >
                <Svg
                  width={canvasWidth}
                  height={canvasHeight}
                  viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
                >
                  <Line
                    x1={0}
                    y1={canvasHeight / 2}
                    x2={canvasWidth}
                    y2={canvasHeight / 2}
                    stroke="#EAF1EC"
                    strokeWidth={1}
                  />
                  <Line
                    x1={canvasWidth / 3}
                    y1={0}
                    x2={canvasWidth / 3}
                    y2={canvasHeight}
                    stroke="#EAF1EC"
                    strokeWidth={1}
                  />
                  <Line
                    x1={(canvasWidth * 2) / 3}
                    y1={0}
                    x2={(canvasWidth * 2) / 3}
                    y2={canvasHeight}
                    stroke="#EAF1EC"
                    strokeWidth={1}
                  />

                  {strokes.map((stroke, idx) => (
                    <Path
                      key={idx}
                      d={pointsToSvgPath(stroke)}
                      stroke={nihongoTheme.colors.textPrimary}
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  ))}

                  {currentStroke.length > 0 && (
                    <Path
                      d={pointsToSvgPath(currentStroke)}
                      stroke={nihongoTheme.colors.textPrimary}
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  )}
                </Svg>

                {totalStrokeCount === 0 && (
                  <View style={styles.hintContainer} pointerEvents="none">
                    <Text style={styles.hintText}>Vẽ vào đây</Text>
                  </View>
                )}
              </View>
            )}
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
                      if (uploadedBase64) {
                        void recognizeImage(uploadedBase64, false);
                      } else {
                        void recognizeStrokes(strokes, false);
                      }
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
            ) : forceSingleChar && (totalStrokeCount > 0 || Boolean(uploadedUri)) ? (
              <View style={styles.singleForceRow}>
                <Pressable
                  style={styles.resegmentBtn}
                  onPress={() => {
                    setForceSingleChar(false);
                    if (uploadedBase64) {
                      void recognizeImage(uploadedBase64, true);
                    } else {
                      void recognizeStrokes(strokes, true);
                    }
                  }}
                >
                  <Text style={styles.resegmentText}>Tách cụm</Text>
                </Pressable>
              </View>
            ) : null}

            {errorMsg ? (
              <View style={styles.inlineWarning}>
                <AlertCircleIcon size={14} color={nihongoTheme.colors.dangerText} />
                <Text style={styles.inlineWarningText}>{errorMsg}</Text>
              </View>
            ) : null}

            {displayedPredictions.length > 0 ? (
              <View style={styles.candidatesRow}>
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
                {loading ? (
                  <ActivityIndicator size="small" color={nihongoTheme.colors.accent} />
                ) : (
                  <Text style={styles.emptyCandidatesText}>
                    {totalStrokeCount > 0 || uploadedUri ? 'Chưa có gợi ý phù hợp' : 'Gợi ý chữ sẽ hiện tại đây'}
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
    maxWidth: 440,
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
    minHeight: 175,
  },
  previewWrapper: {
    alignItems: 'center',
    gap: 8,
  },
  previewImage: {
    width: 280,
    height: 175,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.borderWarm,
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
  canvasBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  hintContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintText: {
    color: 'rgba(83, 102, 88, 0.45)',
    fontSize: 14,
    fontWeight: '500',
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
    height: 58,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyCandidatesText: {
    fontSize: 12.5,
    color: nihongoTheme.colors.textMuted,
    fontWeight: '500',
  },
});
