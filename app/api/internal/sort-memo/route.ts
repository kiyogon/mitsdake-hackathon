import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { extractCandidateLines } from '@/lib/utils/memo';
import { computeDueDate } from '@/lib/utils/due-date';
import { sortMemoWithAI } from '@/lib/ai/gemini-v2';
import { buildBatchTodoScoringPrompt, TodoForBatchScoring } from '@/lib/ai/prompts';
import { parseBatchTodoScoringResponse } from '@/lib/ai/parser';
import { callGeminiWithFallback } from '@/lib/ai/client';
import { randomUUID } from 'crypto';

export interface SortingCandidate {
  kind: 'task' | 'knowledge' | 'task_update';
  title: string;
  suggested_type: 'task' | 'knowledge';
  due_type?: 'today' | 'tomorrow' | 'week' | 'someday';
}

/**
 * メモテキストからタスク/ナレッジ候補を生成（ルールベースフォールバック）
 * GEMINI_API_KEY 未設定時に使用
 */
function generateCandidatesRuleBased(lines: string[]): SortingCandidate[] {
  return lines.map((line) => {
    const isKnowledge = detectKnowledge(line);
    const dueType = detectDueType(line);

    return {
      kind: isKnowledge ? 'knowledge' : 'task',
      title: line,
      suggested_type: isKnowledge ? 'knowledge' : 'task',
      due_type: isKnowledge ? undefined : dueType,
    };
  });
}

/**
 * ナレッジかどうかを判定（簡易ルール）
 */
function detectKnowledge(text: string): boolean {
  const knowledgePatterns = [
    /https?:\/\//i, // URL
    /^TIP:/i,
    /^MEMO:/i,
    /^参考:/,
    /^学び:/,
    /^気づき:/,
    /知った|わかった|学んだ/,
  ];

  return knowledgePatterns.some((pattern) => pattern.test(text));
}

/**
 * 期限タイプを推定（簡易ルール）
 */
function detectDueType(text: string): 'today' | 'tomorrow' | 'week' | 'someday' {
  const todayPatterns = [/今日|本日|至急|ASAP|緊急/i];
  const tomorrowPatterns = [/明日|翌日/];
  const weekPatterns = [/今週|週末|週内/];

  if (todayPatterns.some((p) => p.test(text))) return 'today';
  if (tomorrowPatterns.some((p) => p.test(text))) return 'tomorrow';
  if (weekPatterns.some((p) => p.test(text))) return 'week';
  return 'someday';
}

function normalizeCandidateKind(kind: unknown): 'todo' | 'note' | null {
  const value = String(kind || '').trim().toLowerCase();
  if (value === 'todo' || value === 'task') return 'todo';
  if (value === 'note' || value === 'knowledge') return 'note';
  return null;
}

function normalizeDate(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function normalizeScoreBreakdown(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const keys = ['due', 'impact', 'urgency', 'ease', 'project_priority', 'independence'] as const;
  const out: Record<string, number> = {};
  for (const k of keys) {
    const n = Number(raw[k]);
    if (!Number.isFinite(n)) return null;
    out[k] = Math.max(0, Math.min(100, Math.round(n)));
  }
  return out;
}

function normalizePriorityScore(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

// POST: メモを整理して候補を生成
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { unsortedText } = body;

    if (!unsortedText || unsortedText.trim() === '') {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: '未整理メモが空です' } },
        { status: 400 }
      );
    }

    // 候補行を抽出
    const lines = extractCandidateLines(unsortedText);

    if (lines.length === 0) {
      return NextResponse.json({
        candidates: [],
        message: '整理対象の行がありません',
        usedAI: false,
      });
    }

    // セッションIDを生成
    const sessionId = randomUUID();
    let usedAI = false;

    // ユーザープロファイルとスコアリング設定を取得
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('ai_organized_profile, scoring_prompt')
      .eq('user_id', userId)
      .single();

    // T13-02: バッチ再採点失敗時はブロックせず続行（batchScoringFailedフラグで通知）
    let batchScoringFailed = false;
    try {
      await batchScoreExistingTodos(userId, profile);
    } catch (batchError) {
      console.warn('Batch scoring failed (non-blocking):', batchError);
      batchScoringFailed = true;
    }

    interface CandidateInsert {
      user_id: string;
      session_id?: string | null;
      original_text: string;
      kind: string;
      title: string;
      suggested_due_date: string | null;
      project_tag_id?: string | null;
      status: string;
    }
    interface CandidateMeta {
      priority_score?: number | null;
      next_step?: string | null;
      reason?: string | null;
      score_breakdown?: Record<string, number> | null;
    }
    let candidatesToInsert: CandidateInsert[];
    let candidateMetas: CandidateMeta[] = [];

    // T13-03: AIで分類 + aiSuccess フラグ取得
    let aiError = false;
    const aiResult = await sortMemoWithAI(
      unsortedText,
      profile ? { ai_organized_profile: profile.ai_organized_profile } as Parameters<typeof sortMemoWithAI>[1] : null,
      profile?.scoring_prompt || undefined
    );

    const normalizedAiCandidates = aiResult.candidates
      .map((c) => {
        const kind = normalizeCandidateKind(c.kind);
        const title = String(c.title || '').trim();
        const originalText = String(c.original_text || c.title || '').trim();
        if (!kind || !title || !originalText) return null;
        return {
          insert: {
            user_id: userId,
            session_id: sessionId,
            original_text: originalText,
            kind,
            title,
            suggested_due_date: normalizeDate(c.suggested_due_date),
            status: 'pending',
          } as CandidateInsert,
          meta: {
            priority_score: normalizePriorityScore(c.priority_score),
            next_step: c.next_step?.trim() || null,
            reason: c.reason?.trim() || null,
            score_breakdown: normalizeScoreBreakdown(c.score_breakdown),
          } as CandidateMeta,
        };
      })
      .filter((c): c is { insert: CandidateInsert; meta: CandidateMeta } => c !== null);

    if (aiResult.aiSuccess && normalizedAiCandidates.length > 0) {
      usedAI = true;
      candidatesToInsert = normalizedAiCandidates.map((c) => c.insert);
      candidateMetas = normalizedAiCandidates.map((c) => c.meta);
    } else {
      // T13-03: AI失敗時はフラグを立てる
      if (!aiResult.aiSuccess || aiResult.candidates.length > 0) {
        aiError = true;
      }
      // ルールベースにフォールバック
      const ruleBasedCandidates = generateCandidatesRuleBased(lines);
      candidatesToInsert = ruleBasedCandidates.map((c) => ({
        user_id: userId,
        session_id: sessionId,
        original_text: c.title,
        kind: c.kind === 'knowledge' ? 'note' : 'todo',
        title: c.title,
        suggested_due_date: computeDueDate(c.due_type ?? 'someday'),
        status: 'pending',
      }));
    }

    // DBスキーマ差分に対応するため、保存は段階的にリトライする
    let insertRows = candidatesToInsert;
    let savedCandidates: any[] | null = null;
    let error: { message?: string } | null = null;

    let insertResult = await supabase
      .from('sorting_candidates_v2')
      .insert(insertRows as any)
      .select();
    savedCandidates = insertResult.data;
    error = insertResult.error as any;

    // project_tag_id が未導入の環境向け
    if (error && /project_tag_id/i.test(error.message || '')) {
      insertRows = candidatesToInsert.map(({ project_tag_id, ...rest }) => rest);
      insertResult = await supabase
        .from('sorting_candidates_v2')
        .insert(insertRows as any)
        .select();
      savedCandidates = insertResult.data;
      error = insertResult.error as any;
    }

    // session_id が未導入の環境向け
    if (error && /session_id/i.test(error.message || '')) {
      insertRows = candidatesToInsert.map(({ session_id, project_tag_id, ...rest }) => rest);
      insertResult = await supabase
        .from('sorting_candidates_v2')
        .insert(insertRows as any)
        .select();
      savedCandidates = insertResult.data;
      error = insertResult.error as any;
    }

    if (error) {
      throw error;
    }

    const responseCandidates = (savedCandidates || []).map((row, i) => ({
      ...row,
      suggested_project_tag_id: row?.project_tag_id ?? null,
      priority_score: candidateMetas[i]?.priority_score ?? null,
      next_step: candidateMetas[i]?.next_step ?? null,
      reason: candidateMetas[i]?.reason ?? null,
      score_breakdown: candidateMetas[i]?.score_breakdown ?? null,
    }));

    return NextResponse.json({
      session_id: sessionId,
      candidates: responseCandidates,
      message: `${candidatesToInsert.length}件の候補を生成しました`,
      usedAI,
      aiError,
      batchScoringFailed,
    });
  } catch (error) {
    console.error('POST /api/internal/sort-memo error:', error);
    const detail = error instanceof Error ? `: ${error.message}` : '';
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: process.env.NODE_ENV === 'development'
            ? `メモの整理に失敗しました${detail}`
            : 'メモの整理に失敗しました',
        },
      },
      { status: 500 }
    );
  }
}

// T11-05: 既存active Todo全件をバッチ6軸スコアリング
const BATCH_SIZE = 20;

async function batchScoreExistingTodos(
  userId: string,
  profile: { ai_organized_profile: string | null; scoring_prompt: string | null } | null
): Promise<void> {
  const supabase = supabaseAdmin;

  // active Todoを全件取得
  const { data: activeTodos, error } = await supabase
    .from('todos')
    .select('id, title, due_date, estimate_min, project_tag_id')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (error) throw new Error(`Failed to fetch active todos: ${error.message}`);
  if (!activeTodos || activeTodos.length === 0) return;

  // 案件タグ名を取得（バッチプロンプト用）
  const tagIds = [...new Set(activeTodos.filter(t => t.project_tag_id).map(t => t.project_tag_id!))];
  let tagMap: Record<string, string> = {};
  if (tagIds.length > 0) {
    const { data: tags } = await supabase
      .from('project_tags')
      .select('id, name')
      .in('id', tagIds);
    if (tags) {
      tagMap = Object.fromEntries(tags.map(t => [t.id, t.name]));
    }
  }

  // バッチに分割してスコアリング
  for (let i = 0; i < activeTodos.length; i += BATCH_SIZE) {
    const batch = activeTodos.slice(i, i + BATCH_SIZE);

    const todosForScoring: TodoForBatchScoring[] = batch.map(t => ({
      id: t.id,
      title: t.title,
      due_date: t.due_date,
      estimate_min: t.estimate_min,
      project_tag_name: t.project_tag_id ? (tagMap[t.project_tag_id] || null) : null,
    }));

    const prompt = buildBatchTodoScoringPrompt(todosForScoring, {
      scoringPrompt: profile?.scoring_prompt || undefined,
      profileSummary: profile?.ai_organized_profile || undefined,
    });

    try {
      const aiResponse = await callGeminiWithFallback(prompt);
      const result = parseBatchTodoScoringResponse(aiResponse);

      // ID検証: 入力バッチに存在するIDのみ更新（AI幻覚対策）
      const validIds = new Set(batch.map(t => t.id));
      const validScores = result.scores.filter(s => validIds.has(s.id));

      if (validScores.length !== batch.length) {
        console.warn(`Batch scoring: AI returned ${result.scores.length} scores for ${batch.length} todos, ${validScores.length} valid`);
      }

      // 各Todoのスコアを更新
      const updateResults = await Promise.all(
        validScores.map(score =>
          supabase
            .from('todos')
            .update({
              priority_score: score.priority_score,
              score_breakdown: score.score_breakdown as any,
              reason: score.reason || undefined,
              updated_at: new Date().toISOString(),
            } as any)
            .eq('id', score.id)
            .eq('user_id', userId)
        )
      );

      // T12-03: 更新エラーがあれば例外として投げる（部分成功を禁止）
      const failedUpdate = updateResults.find(r => r.error);
      if (failedUpdate) {
        throw new Error(`Batch scoring update failed: ${failedUpdate.error?.message}`);
      }
    } catch (batchError) {
      // T12-03: バッチ失敗時は処理全体を停止（部分成功を禁止）
      throw batchError;
    }
  }
}

// GET: 保留中の候補を取得
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    const { data, error } = await supabase
      .from('sorting_candidates_v2')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/internal/sort-memo error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '候補の取得に失敗しました' } },
      { status: 500 }
    );
  }
}
