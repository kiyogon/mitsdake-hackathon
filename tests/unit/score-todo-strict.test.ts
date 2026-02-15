import { describe, it, expect } from 'vitest';
import { scoreTodoStrict, ScoringFailedError } from '@/lib/scoring/score-todo';

describe('scoreTodoStrict', () => {
  it('returns parsed scoring result on valid AI response', async () => {
    const result = await scoreTodoStrict(
      {
        title: 'A社向け資料を作る',
        due_date: '2026-02-16',
        estimate_min: 20,
      },
      {
        callAI: async () => JSON.stringify({
          score_breakdown: {
            due: 90,
            impact: 80,
            urgency: 85,
            ease: 70,
            project_priority: 88,
            independence: 75,
          },
          next_step: 'Notionを開いて章立てを書く',
          reason: '期限が近く影響が大きい',
        }),
      }
    );

    expect(result.priority_score).toBe(Math.round((90 + 80 + 85 + 70 + 88 + 75) / 6));
    expect(result.score_breakdown.due).toBe(90);
    expect(result.next_step).toContain('Notion');
  });

  it('throws ScoringFailedError when AI call fails', async () => {
    await expect(
      scoreTodoStrict(
        {
          title: 'B社定例の議事メモ作成',
          due_date: null,
          estimate_min: null,
        },
        {
          callAI: async () => {
            throw new Error('network_failed');
          },
        }
      )
    ).rejects.toBeInstanceOf(ScoringFailedError);
  });

  it('throws ScoringFailedError on invalid AI payload', async () => {
    await expect(
      scoreTodoStrict(
        {
          title: 'C社タスク',
          due_date: null,
          estimate_min: 15,
        },
        {
          callAI: async () => '{"unexpected":"payload"}',
        }
      )
    ).rejects.toBeInstanceOf(ScoringFailedError);
  });

  it('throws ScoringFailedError when score_breakdown is missing', async () => {
    await expect(
      scoreTodoStrict(
        {
          title: '旧形式レスポンス想定',
          due_date: null,
          estimate_min: 10,
        },
        {
          callAI: async () => JSON.stringify({
            priority_score: 70,
            next_step: '何かを開始する',
            reason: '旧形式',
          }),
        }
      )
    ).rejects.toBeInstanceOf(ScoringFailedError);
  });

  it('throws ScoringFailedError when score_breakdown is all zero', async () => {
    await expect(
      scoreTodoStrict(
        {
          title: '全0の不正スコア',
          due_date: null,
          estimate_min: 30,
        },
        {
          callAI: async () => JSON.stringify({
            score_breakdown: {
              due: 0,
              impact: 0,
              urgency: 0,
              ease: 0,
              project_priority: 0,
              independence: 0,
            },
            next_step: '手順を開く',
            reason: '不正応答',
          }),
        }
      )
    ).rejects.toBeInstanceOf(ScoringFailedError);
  });
});
