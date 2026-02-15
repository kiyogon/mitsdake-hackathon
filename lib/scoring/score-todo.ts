import { callGeminiWithFallback } from '@/lib/ai/client';
import { parseTodoScoringResponse, type TodoScoringResponse } from '@/lib/ai/parser';
import { buildTodoScoringPrompt, type TodoForScoring } from '@/lib/ai/prompts';

const REQUIRED_AXES = ['due', 'impact', 'urgency', 'ease', 'project_priority', 'independence'] as const;

export class ScoringFailedError extends Error {
  public readonly code = 'SCORING_FAILED';

  constructor(message: string, public readonly cause?: Error) {
    super(message);
    this.name = 'ScoringFailedError';
  }
}

export interface ScoreTodoStrictOptions {
  scoringPrompt?: string | null;
  profileSummary?: string | null;
  callAI?: (prompt: string) => Promise<string>;
}

const DEFAULT_SCORING_ERROR_MESSAGE = 'スコアリングに失敗しました。再実行してください。';

function hasStrictBreakdownPayload(response: string): boolean {
  try {
    const parsed = JSON.parse(response) as Record<string, unknown>;
    const breakdown = parsed?.score_breakdown;
    if (!breakdown || typeof breakdown !== 'object') return false;
    const values = REQUIRED_AXES.map((axis) => Number((breakdown as Record<string, unknown>)[axis]));
    if (values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return false;
    if (values.every((v) => v === 0)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function scoreTodoStrict(
  todo: TodoForScoring,
  options?: ScoreTodoStrictOptions
): Promise<TodoScoringResponse> {
  const prompt = buildTodoScoringPrompt(todo, {
    scoringPrompt: options?.scoringPrompt || undefined,
    profileSummary: options?.profileSummary || undefined,
  });

  try {
    const aiResponse = await (options?.callAI ?? callGeminiWithFallback)(prompt);
    if (!hasStrictBreakdownPayload(aiResponse)) {
      throw new ScoringFailedError(DEFAULT_SCORING_ERROR_MESSAGE);
    }
    return parseTodoScoringResponse(aiResponse);
  } catch (error) {
    if (error instanceof ScoringFailedError) {
      throw error;
    }
    throw new ScoringFailedError(
      DEFAULT_SCORING_ERROR_MESSAGE,
      error instanceof Error ? error : undefined
    );
  }
}
