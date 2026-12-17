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
    expect(res.engineUsed).toBe('hybrid');
    expect(res.segments).toHaveLength(2);
    expect(res.candidates[0]).toBe('日本');
  });

  it('ưu tiên ứng viên từ bộ nét vẽ khi chữ N2-N1 (vd 条) ngoài tập CNN không đạt đồng thuận', () => {
    const merged = mergeKanjiPredictions(
      [
        { kanji: '冬', confidence: 0.55, source: 'efficientnet-b3', jlpt: 'N4', meaningHv: 'đông' },
        { kanji: '各', confidence: 0.18, source: 'efficientnet-b3', jlpt: 'N3', meaningHv: 'các' },
      ],
      ['条', '茶', '柔', '集'],
      'hybrid',
    );
    expect(merged[0]).toEqual({ kanji: '条', confidence: null, source: 'strokes' });
  });

  it('hợp nhất bộ nét vẽ theo từng ô trong cụm 条件 để nhận diện chữ N1 条 cùng chữ 件', async () => {
    const jouStrokes: number[][][] = [
      [[81,12],[77,22],[70,31],[64,38],[56,46],[50,53],[41,59]],
      [[77,27],[90,27],[99,27],[110,27],[120,29],[116,38],[111,48],[105,54],[98,62],[92,67],[84,74],[75,80],[67,86],[56,91],[48,94],[41,98],[31,100]],
      [[68,44],[78,49],[87,53],[98,59],[107,64],[114,70],[123,75],[134,81],[141,85],[151,90],[160,93]],
      [[26,117],[38,117],[48,117],[59,118],[70,118],[81,117],[93,117],[102,118],[112,119],[124,119],[135,119],[146,119],[156,119]],
      [[93,86],[92,97],[92,108],[92,118],[91,129],[91,140],[92,151],[92,161],[93,173],[93,183]],
      [[86,120],[78,126],[70,131],[64,139],[57,144],[51,152],[43,159],[34,166],[26,170],[17,174]],
      [[99,122],[108,126],[120,132],[126,136],[135,143],[142,148],[150,155],[159,160],[167,167]],
    ];
    const kenStrokes: number[][][] = [
      [[270, 35], [248, 82], [232, 115]],
      [[256, 85], [256, 185]],
      [[312, 42], [295, 78]],
      [[302, 68], [385, 68]],
      [[292, 122], [392, 122]],
      [[342, 28], [342, 188]],
    ];

    vi.spyOn(kanjiCnnService, 'predictKanjiWithCnn').mockResolvedValueOnce({
      isCompound: true,
      compoundText: '冬件',
      device: 'onnx-cpu',
      latencyMs: 14,
      predictions: [{ kanji: '冬', confidence: 0.52, source: 'efficientnet-b3', meaningHv: 'đông' }],
      segments: [
        {
          index: 0,
          box: { x: 0.05, y: 0.1, width: 0.4, height: 0.8 },
          predictions: [
            { kanji: '冬', confidence: 0.52, source: 'efficientnet-b3', meaningHv: 'đông' },
            { kanji: '各', confidence: 0.21, source: 'efficientnet-b3', meaningHv: 'các' },
          ],
        },
        {
          index: 1,
          box: { x: 0.55, y: 0.1, width: 0.4, height: 0.8 },
          predictions: [
            { kanji: '件', confidence: 0.94, source: 'efficientnet-b3', meaningHv: 'kiện' },
            { kanji: '牛', confidence: 0.02, source: 'efficientnet-b3', meaningHv: 'ngưu' },
          ],
        },
      ],
    });

    const res = await recognizeKanji({
      strokes: [...jouStrokes, ...kenStrokes],
      canvasWidth: 420,
      canvasHeight: 200,
      autoSegment: true,
    });

    expect(res.isCompound).toBe(true);
    expect(res.engineUsed).toBe('hybrid');
    expect(res.compoundText).toBe('条件');
    expect(res.segments?.[0]?.predictions.map((p) => p.kanji)).toContain('条');
  });
});
