/**
 * AI レスポンス解析ユーティリティ
 * Gemini APIからのレスポンスをパースして型安全なオブジェクトに変換
 */

// ==================== レスポンス型定義 ====================

export interface TaskEvaluation {
  task_id: string;
  impact_score: number;
  urgency_score: number;
  reason: string;
}

export interface TaskEvaluationResponse {
  evaluations: TaskEvaluation[];
}

export interface NextStepResponse {
  next_step: string;
  done_definition: string;
}

export interface MemoSortingCandidate {
  title: string;
  kind: 'task' | 'knowledge';
  due_type?: 'today' | 'tomorrow' | 'week' | 'someday';
  reason: string;
}

export interface MemoSortingResponse {
  candidates: MemoSortingCandidate[];
}

export interface ProfileSummaryResponse {
  summary: string;
  interests: string[];
  work_style: string;
}

// ==================== パースエラー ====================

export class AIParseError extends Error {
  constructor(
    message: string,
    public readonly rawResponse: string,
    public readonly cause?: Error
  ) {
    super(message);
    this.name = 'AIParseError';
  }
}

// ==================== JSON抽出 ====================

/**
 * AIレスポンスからJSONブロックを抽出
 * ```json ... ``` 形式と直接JSON形式の両方に対応
 */
export function extractJsonFromResponse(response: string): string {
  // まず ```json ... ``` ブロックを探す
  const jsonBlockMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (jsonBlockMatch) {
    return jsonBlockMatch[1].trim();
  }

  // 直接JSONの場合（{ または [ で始まる）
  const trimmed = response.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }

  // JSONらしき部分を探す
  const jsonMatch = response.match(/(\{[\s\S]*\})/);
  if (jsonMatch) {
    return jsonMatch[1].trim();
  }

  throw new AIParseError('JSONブロックが見つかりません', response);
}

// ==================== タスク評価パーサー ====================

/**
 * タスク評価レスポンスをパース
 */
export function parseTaskEvaluationResponse(
  response: string
): TaskEvaluationResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    if (!parsed.evaluations || !Array.isArray(parsed.evaluations)) {
      throw new AIParseError(
        'evaluationsフィールドが見つからないか配列ではありません',
        response
      );
    }

    const evaluations: TaskEvaluation[] = parsed.evaluations.map(
      (e: Record<string, unknown>) => {
        if (!e.task_id || typeof e.task_id !== 'string') {
          throw new AIParseError('task_idが不正です', response);
        }

        const impactScore = Number(e.impact_score);
        const urgencyScore = Number(e.urgency_score);

        if (isNaN(impactScore) || impactScore < 1 || impactScore > 5) {
          throw new AIParseError(
            `impact_scoreが不正です: ${e.impact_score}`,
            response
          );
        }

        if (isNaN(urgencyScore) || urgencyScore < 1 || urgencyScore > 5) {
          throw new AIParseError(
            `urgency_scoreが不正です: ${e.urgency_score}`,
            response
          );
        }

        return {
          task_id: e.task_id,
          impact_score: impactScore,
          urgency_score: urgencyScore,
          reason: String(e.reason || ''),
        };
      }
    );

    return { evaluations };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'タスク評価レスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== 次の一手パーサー ====================

/**
 * 次の一手レスポンスをパース
 */
export function parseNextStepResponse(response: string): NextStepResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    if (!parsed.next_step || typeof parsed.next_step !== 'string') {
      throw new AIParseError('next_stepが不正です', response);
    }

    if (!parsed.done_definition || typeof parsed.done_definition !== 'string') {
      throw new AIParseError('done_definitionが不正です', response);
    }

    return {
      next_step: parsed.next_step.trim(),
      done_definition: parsed.done_definition.trim(),
    };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      '次の一手レスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== メモ整理パーサー ====================

const VALID_DUE_TYPES = ['today', 'tomorrow', 'week', 'someday'] as const;

/**
 * メモ整理レスポンスをパース
 */
export function parseMemoSortingResponse(
  response: string
): MemoSortingResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    if (!parsed.candidates || !Array.isArray(parsed.candidates)) {
      throw new AIParseError(
        'candidatesフィールドが見つからないか配列ではありません',
        response
      );
    }

    const candidates: MemoSortingCandidate[] = parsed.candidates.map(
      (c: Record<string, unknown>) => {
        if (!c.title || typeof c.title !== 'string') {
          throw new AIParseError('titleが不正です', response);
        }

        if (c.kind !== 'task' && c.kind !== 'knowledge') {
          throw new AIParseError(`kindが不正です: ${c.kind}`, response);
        }

        const candidate: MemoSortingCandidate = {
          title: c.title.trim(),
          kind: c.kind,
          reason: String(c.reason || ''),
        };

        // タスクの場合のみdue_typeを設定
        if (c.kind === 'task' && c.due_type) {
          if (
            !VALID_DUE_TYPES.includes(
              c.due_type as (typeof VALID_DUE_TYPES)[number]
            )
          ) {
            // 無効なdue_typeはsomedayにフォールバック
            candidate.due_type = 'someday';
          } else {
            candidate.due_type = c.due_type as (typeof VALID_DUE_TYPES)[number];
          }
        } else if (c.kind === 'task') {
          candidate.due_type = 'someday';
        }

        return candidate;
      }
    );

    return { candidates };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'メモ整理レスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== プロファイル要約パーサー ====================

/**
 * プロファイル要約レスポンスをパース
 */
export function parseProfileSummaryResponse(
  response: string
): ProfileSummaryResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    if (!parsed.summary || typeof parsed.summary !== 'string') {
      throw new AIParseError('summaryが不正です', response);
    }

    if (!parsed.interests || !Array.isArray(parsed.interests)) {
      throw new AIParseError('interestsが不正です', response);
    }

    if (!parsed.work_style || typeof parsed.work_style !== 'string') {
      throw new AIParseError('work_styleが不正です', response);
    }

    return {
      summary: parsed.summary.trim(),
      interests: parsed.interests.map((i: unknown) => String(i).trim()),
      work_style: parsed.work_style.trim(),
    };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'プロファイル要約レスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== Todoスコアリングパーサー ====================

import type { ScoreBreakdown } from '@/types/database';

export interface TodoScoringResponse {
  priority_score: number;
  score_breakdown: ScoreBreakdown;
  next_step: string;
  reason: string;
}

/**
 * 6軸スコアからpriority_scoreを算出
 */
export function computePriorityScore(breakdown: ScoreBreakdown): number {
  const sum = breakdown.due + breakdown.impact + breakdown.urgency
    + breakdown.ease + breakdown.project_priority + breakdown.independence;
  return Math.round(sum / 6);
}

/**
 * score_breakdownオブジェクトをバリデーション
 */
function validateScoreBreakdown(obj: Record<string, unknown>, response: string): ScoreBreakdown {
  const keys: (keyof ScoreBreakdown)[] = ['due', 'impact', 'urgency', 'ease', 'project_priority', 'independence'];
  const result: Record<string, number> = {};

  for (const key of keys) {
    const val = Number(obj[key]);
    if (isNaN(val) || val < 0 || val > 100) {
      throw new AIParseError(`score_breakdown.${key}が不正です: ${obj[key]}`, response);
    }
    result[key] = Math.round(val);
  }

  return result as unknown as ScoreBreakdown;
}

/**
 * Todoスコアリングレスポンスをパース（6軸対応）
 */
export function parseTodoScoringResponse(
  response: string
): TodoScoringResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    // 6軸レスポンス形式（新形式）
    if (parsed.score_breakdown && typeof parsed.score_breakdown === 'object') {
      const breakdown = validateScoreBreakdown(parsed.score_breakdown, response);
      const priorityScore = computePriorityScore(breakdown);

      return {
        priority_score: priorityScore,
        score_breakdown: breakdown,
        next_step: String(parsed.next_step || '').trim(),
        reason: String(parsed.reason || '').trim(),
      };
    }

    // 旧形式（priority_score直接指定）へのフォールバック
    const priorityScore = Number(parsed.priority_score);
    if (isNaN(priorityScore) || priorityScore < 1 || priorityScore > 100) {
      throw new AIParseError(
        `priority_scoreが不正です: ${parsed.priority_score}`,
        response
      );
    }

    if (!parsed.next_step || typeof parsed.next_step !== 'string') {
      throw new AIParseError('next_stepが不正です', response);
    }

    // 旧形式の場合、priority_scoreを均等に6軸に分配
    const evenScore = Math.round(priorityScore);
    const breakdown: ScoreBreakdown = {
      due: evenScore,
      impact: evenScore,
      urgency: evenScore,
      ease: evenScore,
      project_priority: evenScore,
      independence: evenScore,
    };

    return {
      priority_score: Math.round(priorityScore),
      score_breakdown: breakdown,
      next_step: parsed.next_step.trim(),
      reason: String(parsed.reason || '').trim(),
    };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'Todoスコアリングレスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== バッチTodoスコアリングパーサー ====================

export interface BatchTodoScoringItem {
  id: string;
  score_breakdown: ScoreBreakdown;
  priority_score: number;
  reason: string;
}

export interface BatchTodoScoringResponse {
  scores: BatchTodoScoringItem[];
}

/**
 * バッチTodoスコアリングレスポンスをパース
 */
export function parseBatchTodoScoringResponse(
  response: string
): BatchTodoScoringResponse {
  try {
    const jsonStr = extractJsonFromResponse(response);
    const parsed = JSON.parse(jsonStr);

    if (!parsed.scores || !Array.isArray(parsed.scores)) {
      throw new AIParseError('scoresフィールドが見つからないか配列ではありません', response);
    }

    const scores: BatchTodoScoringItem[] = parsed.scores.map(
      (s: Record<string, unknown>) => {
        if (!s.id || typeof s.id !== 'string') {
          throw new AIParseError('idが不正です', response);
        }

        if (!s.score_breakdown || typeof s.score_breakdown !== 'object') {
          throw new AIParseError(`score_breakdownが不正です (id: ${s.id})`, response);
        }

        const breakdown = validateScoreBreakdown(
          s.score_breakdown as Record<string, unknown>,
          response
        );
        const priorityScore = computePriorityScore(breakdown);

        return {
          id: s.id as string,
          score_breakdown: breakdown,
          priority_score: priorityScore,
          reason: String(s.reason || '').trim(),
        };
      }
    );

    return { scores };
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'バッチTodoスコアリングレスポンスのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}

// ==================== 汎用パーサー ====================

/**
 * 任意のJSON形式をパース（スキーマ検証なし）
 */
export function parseRawJson<T>(response: string): T {
  try {
    const jsonStr = extractJsonFromResponse(response);
    return JSON.parse(jsonStr) as T;
  } catch (error) {
    if (error instanceof AIParseError) throw error;
    throw new AIParseError(
      'JSONのパースに失敗しました',
      response,
      error instanceof Error ? error : undefined
    );
  }
}
