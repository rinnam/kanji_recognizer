import { afterEach, describe, expect, it, vi } from 'vitest';
import * as kanjiCnnService from '../../src/services/kanji-cnn.service.js';
import { getKanjiCnnStatus, resetKanjiCnnWorker } from '../../src/services/kanji-cnn.service.js';
import { mergeKanjiPredictions, recognizeKanji } from '../../src/services/kanji.service.js';
import type { KanjiCnnPrediction } from '../../src/services/kanji-cnn.service.js';

const sampleCnnConsensus: KanjiCnnPrediction[] = [
  { kanji: '学', confidence: 0.58, source: 'efficientnet-b3', jlpt: 'N5', meaningHv: 'học' },
  { kanji: '字', confidence: 0.34, source: 'efficientnet-b3', jlpt: 'N4', meaningHv: 'tự' },
  { kanji: '子', confidence: 0.04, source: 'efficientnet-b3', jlpt: 'N5', meaningHv: 'tử' },
  { kanji: '孝', confidence: 0.02, source: 'efficientnet-b3', jlpt: 'N1', meaningHv: 'hiếu' },
  { kanji: '文', confidence: 0.01, source: 'efficientnet-b3', jlpt: 'N4', meaningHv: 'văn' },
];

const sampleCnnHighWrongOrder: KanjiCnnPrediction[] = [
  { kanji: '火', confidence: 0.91, source: 'efficientnet-b3', jlpt: 'N4', meaningHv: 'hỏa' },
  { kanji: '炎', confidence: 0.04, source: 'efficientnet-b3', jlpt: 'N1', meaningHv: 'viêm' },
  { kanji: '灰', confidence: 0.02, source: 'efficientnet-b3', jlpt: 'N2', meaningHv: 'hôi' },
  { kanji: '以', confidence: 0.01, source: 'efficientnet-b3', jlpt: 'N5', meaningHv: 'dĩ' },
  { kanji: '灯', confidence: 0.005, source: 'efficientnet-b3', jlpt: 'N2', meaningHv: 'đăng' },
];

const sampleCnnLowOutsideN3: KanjiCnnPrediction[] = [
  { kanji: '議', confidence: 0.21, source: 'efficientnet-b3', jlpt: 'N3', meaningHv: 'nghị' },
  { kanji: '義', confidence: 0.15, source: 'efficientnet-b3', jlpt: 'N3', meaningHv: 'nghĩa' },
];

describe('kanji-hybrid service Top-10 Consensus mergeKanjiPredictions & status fallback', () => {
  const originalModelEnv = process.env.KANJI_CNN_MODEL_PATH;

  afterEach(() => {
    if (originalModelEnv === undefined) {
      delete process.env.KANJI_CNN_MODEL_PATH;
    } else {
      process.env.KANJI_CNN_MODEL_PATH = originalModelEnv;
    }
    vi.restoreAllMocks();
    resetKanjiCnnWorker('test cleanup');
  });

  it('đẩy các chữ đồng thuận lên đầu và vẫn giữ Top-5 CNN có % trong 10 ứng viên', () => {
    const merged = mergeKanjiPredictions(
      sampleCnnConsensus,
      ['校', '字', '学', '文', '本', '木', '林', '森'],
      'hybrid',
    );
    expect(merged.slice(0, 3).map((m) => m.kanji)).toEqual(['学', '字', '文']);
    const chars = merged.map((m) => m.kanji);
    expect(chars).toContain('子');
    expect(chars).toContain('孝');
    expect(chars).toContain('校');
    expect(merged.length).toBeLessThanOrEqual(10);
  });

  it('với CNN >= 0.40 giữ tối đa 5 ứng viên CNN liên quan trước rồi mới nối nét vẽ', () => {
    const merged = mergeKanjiPredictions(
      sampleCnnHighWrongOrder,
      ['人', '入', '大', '太', '犬', '天'],
      'hybrid',
    );
    expect(merged[0]).toMatchObject({ kanji: '火', source: 'efficientnet-b3', confidence: 0.91 });
    expect(merged.slice(0, 5).map((m) => m.kanji)).toEqual(['火', '炎', '灰', '以', '灯']);
    expect(merged.slice(5).map((m) => m.kanji)).toEqual(['人', '入', '大', '太', '犬']);
  });

  it('ưu tiên bộ nét vẽ khi CNN độ tin cậy thấp (< 0.40 và không đồng thuận, vd chữ N2-N1)', () => {
    const merged = mergeKanjiPredictions(
      sampleCnnLowOutsideN3,
      ['響', '郷', '音', '章'],
      'hybrid',
    );
    expect(merged.slice(0, 4).map((m) => m.kanji)).toEqual(['響', '郷', '音', '章']);
    expect(merged.map((m) => m.kanji)).toContain('議');
  });

  it('chế độ cnn chỉ trả về tối đa 10 kết quả từ EfficientNet-B3', () => {
    const onlyCnn = mergeKanjiPredictions(sampleCnnConsensus, ['校', '文'], 'cnn');
    expect(onlyCnn.every((m) => m.source === 'efficientnet-b3')).toBe(true);
    expect(onlyCnn.map((m) => m.kanji)).toEqual(['学', '字', '子', '孝', '文']);
  });

  it('chế độ strokes chỉ trả về kết quả từ bộ nét vẽ', () => {
    const onlyStrokes = mergeKanjiPredictions(sampleCnnConsensus, ['木', '本', '木'], 'strokes');
    expect(onlyStrokes).toEqual([
      { kanji: '木', confidence: null, source: 'strokes' },
      { kanji: '本', confidence: null, source: 'strokes' },
    ]);
  });

  it('trả về available=false an toàn khi thiếu tệp trọng số .pt', async () => {
    process.env.KANJI_CNN_MODEL_PATH = 'D:/nonexistent/path/efficientnet_b3_kanji_n4_n5.pt';
    const status = await getKanjiCnnStatus();
    expect(status.available).toBe(false);
    expect(status.modelName).toContain('EfficientNet-B3');
  });

  it('trả về segments và compoundText khi tách được nhiều chữ trên 1 ô vẽ', async () => {
    vi.spyOn(kanjiCnnService, 'predictKanjiWithCnn').mockResolvedValueOnce({
      isCompound: true,
      compoundText: '日本',
      device: 'cuda',
      latencyMs: 18,
      predictions: [{ kanji: '日', confidence: 0.96, source: 'efficientnet-b3', meaningHv: 'nhật' }],
      segments: [
        {
          index: 0,
          box: { x: 0.08, y: 0.15, width: 0.35, height: 0.7 },
          predictions: [
            { kanji: '日', confidence: 0.96, source: 'efficientnet-b3', meaningHv: 'nhật' },
            { kanji: '目', confidence: 0.02, source: 'efficientnet-b3', meaningHv: 'mục' },
          ],
        },
        {
          index: 1,
          box: { x: 0.55, y: 0.12, width: 0.36, height: 0.74 },
          predictions: [
            { kanji: '本', confidence: 0.94, source: 'efficientnet-b3', meaningHv: 'bản' },
            { kanji: '木', confidence: 0.03, source: 'efficientnet-b3', meaningHv: 'mộc' },
          ],
        },
      ],
    });

    const res = await recognizeKanji({
      strokes: [
        [[40, 40], [40, 140]],
        [[240, 40], [240, 150]],
      ],
      canvasWidth: 420,
      canvasHeight: 200,
      autoSegment: true,
    });

    expect(res.isCompound).toBe(true);
    expect(res.compoundText).toBe('日本');
    expect(res.engineUsed).toBe('efficientnet-b3');
    expect(res.segments).toHaveLength(2);
    expect(res.candidates[0]).toBe('日本');
  });
});
