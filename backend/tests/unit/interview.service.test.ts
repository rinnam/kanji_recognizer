import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/env.js', () => ({
  env: { GEMINI_API_KEY: undefined },
}));

import {
  INTERVIEW_SCENARIOS,
  detectTextFillers,
  runInterviewTurn,
} from '../../src/services/interview.service.js';

/**
 * Unit test tất định cho interview.service.ts (filler detection, scenarios,
 * framework mapping PREP/STAR/HORENSO/SERVICE/MEDICAL & fallback không cần API key).
 */
describe('interview.service', () => {
  it('detectTextFillers nhận diện và khử trùng từ đệm tiếng Nhật/Việt', () => {
    const fillers = detectTextFillers('えーと、あのー、昨日の件ですが、えーと、まあ大丈夫です');
    expect(fillers).toContain('えーと');
    expect(fillers).toContain('あのー');
    expect(fillers).toContain('まあ');
    // Deduplicated
    expect(fillers.filter((f) => f === 'えーと')).toHaveLength(1);
    expect(detectTextFillers('本日はよろしくお願いいたします。')).toEqual([]);
  });

  it('INTERVIEW_SCENARIOS có đủ cả 2 nhóm interview và roleplay với trường mở đầu đầy đủ', () => {
    const categories = new Set(INTERVIEW_SCENARIOS.map((s) => s.category));
    expect(categories.has('interview')).toBe(true);
    expect(categories.has('roleplay')).toBe(true);

    for (const s of INTERVIEW_SCENARIOS) {
      expect(s.id.length).toBeGreaterThan(0);
      expect(s.openingJa.length).toBeGreaterThan(0);
      expect(s.openingReading.length).toBeGreaterThan(0);
      expect(s.openingVi.length).toBeGreaterThan(0);
    }
  });

  it('runInterviewTurn ánh xạ đúng khung PREP/STAR và kết thúc tại reverse_question cho kịch bản phỏng vấn', async () => {
    const introTurn = await runInterviewTurn({
      scenarioId: 'it_engineer',
      stage: 'jikoshokai',
      history: [],
      userMessage: 'えーと、私の名前はルオンです。',
      fillersFromAudio: ['あのー'],
    });
    expect(introTurn.nextStage).toBe('jiko_pr');
    expect(introTurn.finished).toBe(false);
    expect(introTurn.evaluation.framework).toBe('PREP');
    expect(introTurn.evaluation.fillersDetected).toEqual(expect.arrayContaining(['あのー', 'えーと']));

    const starTurn = await runInterviewTurn({
      scenarioId: 'it_engineer',
      stage: 'cv_q1',
      history: [],
      userMessage: 'KanjiSmartを開発しました。',
    });
    expect(starTurn.nextStage).toBe('cv_q2');
    expect(starTurn.evaluation.framework).toBe('STAR');

    const finalTurn = await runInterviewTurn({
      scenarioId: 'it_engineer',
      stage: 'reverse_question',
      history: [],
      userMessage: '特に質問はありません。ありがとうございました。',
    });
    expect(finalTurn.finished).toBe(true);
    expect(finalTurn.nextStage).toBe('closing');
  });

  it('runInterviewTurn ánh xạ đúng rubric SERVICE/MEDICAL/HORENSO cho kịch bản roleplay 4 bước', async () => {
    const restaurant = await runInterviewTurn({
      scenarioId: 'roleplay_restaurant',
      stage: 'cv_q2',
      history: [],
      userMessage: 'お会計お願いします。',
    });
    expect(restaurant.evaluation.framework).toBe('SERVICE');
    expect(restaurant.finished).toBe(true);

    const clinic = await runInterviewTurn({
      scenarioId: 'roleplay_clinic',
      stage: 'jikoshokai',
      history: [],
      userMessage: '喉が痛いです。',
    });
    expect(clinic.evaluation.framework).toBe('MEDICAL');
    expect(clinic.finished).toBe(false);

    const horenso = await runInterviewTurn({
      scenarioId: 'roleplay_horenso',
      stage: 'jiko_pr',
      history: [],
      userMessage: '進捗をご報告いたします。',
    });
    expect(horenso.evaluation.framework).toBe('HORENSO');
    expect(horenso.finished).toBe(false);
  });
});
