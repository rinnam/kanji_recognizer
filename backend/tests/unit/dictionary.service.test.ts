import { afterEach, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../src/config/database.js';
import { getLocalKanjiEntry, searchDictionary } from '../../src/services/dictionary.service.js';

describe('dictionary.service optimization (local Kanji + 2-step scope + PG/RAM cache)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tra cứu Kanji JLPT local từ jlpt-kanji.json tức thì không cần gọi API ngoài', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const gaku = getLocalKanjiEntry('学');
    const kou = getLocalKanjiEntry('校');

    expect(gaku).toBeDefined();
    expect(gaku?.jlpt).toBe(5);
    expect(gaku?.strokeCount).toBe(8);
    expect(gaku?.meaningsVi.length).toBeGreaterThan(0);

    expect(kou).toBeDefined();
    expect(kou?.jlpt).toBe(4);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('chế độ scope=fast trả về Kanji local ngay lập tức khi cache chưa nóng mà không gọi Jisho', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.spyOn(pool, 'query').mockResolvedValue({ rows: [] } as never);
    vi.spyOn(db, 'selectFrom').mockImplementation(() => {
      throw new Error('skip db in unit test');
    });

    const result = await searchDictionary('学校_fast_only', undefined, 'fast');

    expect(result.hasMore).toBe(true);
    expect(result.cached).toBe(false);
    expect(result.kanji.map((k) => k.kanji)).toEqual(['学', '校']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('khi trúng cache PostgreSQL trả về words + local Kanji ngay với cached=true, hasMore=false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.spyOn(pool, 'query').mockImplementation((sql: unknown) => {
      if (typeof sql === 'string' && sql.includes('SELECT words_json')) {
        return Promise.resolve({
          rows: [
            {
              words_json: [
                {
                  id: 'jisho-test-0',
                  word: '勉強',
                  reading: 'べんきょう',
                  meaningVi: 'học tập',
                  meaningEn: 'study',
                  jlpt: ['N5'],
                  partsOfSpeech: ['Noun'],
                  source: 'jisho',
                },
              ],
            },
          ],
        }) as never;
      }
      return Promise.resolve({ rows: [] }) as never;
    });
    vi.spyOn(db, 'selectFrom').mockImplementation(() => {
      throw new Error('skip db in unit test');
    });

    const first = await searchDictionary('勉強', undefined, 'fast');
    expect(first.cached).toBe(true);
    expect(first.hasMore).toBe(false);
    expect(first.words[0]?.word).toBe('勉強');
    expect(first.kanji.map((k) => k.kanji)).toEqual(['勉', '強']);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Lần 2 đánh trực tiếp vào RAM cache (không đụng PG hay fetch)
    const pgSpy = vi.spyOn(pool, 'query');
    pgSpy.mockClear();
    const second = await searchDictionary('勉強', undefined, 'full');
    expect(second.cached).toBe(true);
    expect(second.words[0]?.word).toBe('勉強');
    expect(pgSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
