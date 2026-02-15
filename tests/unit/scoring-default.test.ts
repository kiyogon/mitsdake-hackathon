import { describe, it, expect } from 'vitest';
import { buildBatchTodoScoringPrompt, buildTodoScoringPrompt } from '@/lib/ai/prompts';
import { DEFAULT_SCORING_PROMPT, resolveScoringPrompt } from '@/lib/constants/scoring';

describe('scoring prompt default behavior', () => {
  it('uses default scoring prompt when input is missing', () => {
    expect(resolveScoringPrompt(undefined)).toBe(DEFAULT_SCORING_PROMPT);
    expect(resolveScoringPrompt(null)).toBe(DEFAULT_SCORING_PROMPT);
    expect(resolveScoringPrompt('')).toBe(DEFAULT_SCORING_PROMPT);
    expect(resolveScoringPrompt('   ')).toBe(DEFAULT_SCORING_PROMPT);
  });

  it('prioritizes user input when scoring prompt is provided', () => {
    const custom = '期限よりも事業インパクトを最優先。';
    expect(resolveScoringPrompt(custom)).toBe(custom);
  });

  it('injects effective scoring prompt into single todo prompt', () => {
    const prompt = buildTodoScoringPrompt(
      { title: '請求差分を確認する', due_date: '2026-02-15', estimate_min: 15 },
      { scoringPrompt: undefined }
    );
    expect(prompt).toContain(DEFAULT_SCORING_PROMPT);
  });

  it('injects custom scoring prompt into batch prompt', () => {
    const custom = '案件切替を減らすものを優先。';
    const prompt = buildBatchTodoScoringPrompt(
      [{ id: 't1', title: 'A社MTG準備', due_date: '2026-02-16', estimate_min: 20 }],
      { scoringPrompt: custom }
    );
    expect(prompt).toContain(custom);
  });
});
