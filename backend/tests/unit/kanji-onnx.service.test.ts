import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getKanjiOnnxStatus,
  predictKanjiWithOnnx,
  resetKanjiOnnxSession,
  resolveKanjiOnnxModelPath,
  segmentStrokes,
} from '../../src/services/kanji-onnx.service.js';

const NICHIS_LEFT: number[][][] = [
  [[40, 30], [40, 170]],
  [[40, 30], [130, 30], [130, 170]],
  [[40, 100], [130, 100]],
  [[40, 170], [130, 170]],
];

const HON_RIGHT: number[][][] = [
  [[210, 65], [350, 65]],
  [[280, 20], [280, 185]],
  [[280, 65], [205, 155]],
  [[280, 65], [355, 155]],
  [[240, 138], [320, 138]],
];

const SINGLE_KAN_LIKE_RADICALS: number[][][] = [
  [[30, 40], [48, 52]],
  [[25, 95], [45, 108]],
  [[28, 165], [50, 132]],
  [[72, 42], [170, 42]],
  [[95, 22], [95, 62]],
  [[145, 22], [145, 62]],
  [[80, 72], [160, 72], [160, 108], [80, 108], [80, 72]],
  [[120, 72], [120, 170]],
  [[75, 128], [165, 128]],
  [[70, 148], [170, 148]],
  [[120, 148], [72, 182]],
  [[120, 148], [168, 182]],
];

const hasLocalOnnxModel = fs.existsSync(resolveKanjiOnnxModelPath());

describe('kanji-onnx.service (Node.js ONNX Runtime + Segmentation)', () => {
  const originalOnnxPath = process.env.KANJI_ONNX_MODEL_PATH;
  const originalOnnxUrl = process.env.KANJI_ONNX_MODEL_URL;

  afterEach(() => {
    if (originalOnnxPath === undefined) {
      delete process.env.KANJI_ONNX_MODEL_PATH;
    } else {
      process.env.KANJI_ONNX_MODEL_PATH = originalOnnxPath;
    }
    if (originalOnnxUrl === undefined) {
      delete process.env.KANJI_ONNX_MODEL_URL;
    } else {
      process.env.KANJI_ONNX_MODEL_URL = originalOnnxUrl;
    }
    resetKanjiOnnxSession();
  });

  it('segmentStrokes tách cụm 日本 thành 2 ô và giữ nguyên chữ có bộ thủ trái–phải 漢', () => {
    const compoundSegs = segmentStrokes([...NICHIS_LEFT, ...HON_RIGHT], true);
    expect(compoundSegs).toHaveLength(2);

    const singleRadicalSegs = segmentStrokes(SINGLE_KAN_LIKE_RADICALS, true);
    expect(singleRadicalSegs).toHaveLength(1);
  });

  it('trả về available=false an toàn khi thiếu tệp .onnx và không có URL tải', async () => {
    process.env.KANJI_ONNX_MODEL_PATH = 'D:/nonexistent/path/kanji_b3_fp32.onnx';
    delete process.env.KANJI_ONNX_MODEL_URL;
    resetKanjiOnnxSession();

    const status = await getKanjiOnnxStatus();
    expect(status.available).toBe(false);
    expect(status.modelName).toContain('EfficientNet-B3');
  });

  it.runIf(hasLocalOnnxModel)(
    'nhận diện chuẩn chữ đơn và tự tách cụm 日本 qua ONNX Runtime không cần Python',
    async () => {
      const status = await getKanjiOnnxStatus();
      expect(status.available).toBe(true);
      expect(status.device).toBe('onnx-cpu');
      expect(status.numClasses).toBe(620);

      const nichRes = await predictKanjiWithOnnx({
        strokes: NICHIS_LEFT,
        canvasWidth: 280,
        canvasHeight: 280,
        autoSegment: true,
      });
      expect(nichRes.predictions[0]?.kanji).toBe('日');

      const compoundRes = await predictKanjiWithOnnx({
        strokes: [...NICHIS_LEFT, ...HON_RIGHT],
        canvasWidth: 420,
        canvasHeight: 200,
        autoSegment: true,
      });
      expect(compoundRes.isCompound).toBe(true);
      expect(compoundRes.segments).toHaveLength(2);
      expect(compoundRes.compoundText).toBe('日本');
      expect(compoundRes.device).toBe('onnx-cpu');
    },
  );
});
