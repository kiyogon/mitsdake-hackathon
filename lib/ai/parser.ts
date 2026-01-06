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
