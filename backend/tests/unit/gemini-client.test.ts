import { afterEach, describe, expect, it, vi } from 'vitest';

const mockEnv = vi.hoisted(() => ({
  GEMINI_API_KEY: 'test-fake-gemini-key' as string | undefined,
}));

vi.mock('../../src/config/env.js', () => ({
  env: mockEnv,
}));

import { GEMINI_MODEL_CHAIN, callGeminiJson } from '../../src/services/gemini-client.js';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Unit test cho gemini-client.ts bằng mock fetch (không gọi mạng thật).
 * Kiểm chứng: lọc thought token, dọn markdown fence, model waterfall & cooldown 429/503.
 */
describe('gemini-client callGeminiJson', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    mockEnv.GEMINI_API_KEY = 'test-fake-gemini-key';
  });

  it('báo lỗi rõ ràng khi thiếu GEMINI_API_KEY', async () => {
    mockEnv.GEMINI_API_KEY = undefined;
    await expect(callGeminiJson([{ text: 'hello' }])).rejects.toThrow(/GEMINI_API_KEY is missing/);
  });

  it('lọc bỏ part có cờ thought: true và parse sạch JSON bọc trong markdown fence', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      makeJsonResponse({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, text: 'Internal chain-of-thought {broken json' },
                { text: '```json\n{"replyJa":"ありがとうございます","score":92}\n```' },
              ],
            },
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const parsed = await callGeminiJson<{ replyJa: string; score: number }>(
      [{ text: 'prompt' }],
      { models: ['gemini-unit-thought-test'] },
    );

    expect(parsed).toEqual({ replyJa: 'ありがとうございます', score: 92 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tự động waterfall sang model kế tiếp khi gặp 429 và cooldown model bị rate-limit', async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      calledUrls.push(url);
      if (url.includes('gemini-unit-429-a')) {
        return new Response('Too Many Requests', { status: 429 });
      }
      return makeJsonResponse({
        candidates: [{ content: { parts: [{ text: '{"ok":true,"fallback":2}' }] } }],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const chain = ['gemini-unit-429-a', 'gemini-unit-429-b'] as const;

    const first = await callGeminiJson<{ ok: boolean; fallback: number }>([{ text: 'p1' }], {
      models: chain,
    });
    expect(first).toEqual({ ok: true, fallback: 2 });
    expect(calledUrls).toHaveLength(2);
    expect(calledUrls[0]).toContain('gemini-unit-429-a');
    expect(calledUrls[1]).toContain('gemini-unit-429-b');

    // Second call should skip cooled-down model A and call model B directly
    const second = await callGeminiJson<{ ok: boolean; fallback: number }>([{ text: 'p2' }], {
      models: chain,
    });
    expect(second).toEqual({ ok: true, fallback: 2 });
    expect(calledUrls).toHaveLength(3);
    expect(calledUrls[2]).toContain('gemini-unit-429-b');
  });

  it('ném lỗi tổng hợp khi toàn bộ model trong chain đều trả 503', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Service Unavailable', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      callGeminiJson([{ text: 'p' }], {
        models: ['gemini-unit-503-a', 'gemini-unit-503-b'],
      }),
    ).rejects.toThrow(/All Gemini models failed/);
    expect(GEMINI_MODEL_CHAIN.length).toBeGreaterThanOrEqual(3);
  });
});
