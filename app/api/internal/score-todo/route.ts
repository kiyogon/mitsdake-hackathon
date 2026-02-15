import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { type TodoForScoring } from '@/lib/ai/prompts';
import { scoreTodoStrict, ScoringFailedError } from '@/lib/scoring/score-todo';

/**
 * POST: 単一TodoのAIスコアリング
 * priority_score (1-100) + next_step + reason を算出してDBに保存
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const body = await request.json();
    const { todoId } = body;

    if (!todoId) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'todoIdが必要です' } },
        { status: 400 }
      );
    }

    // Todoを取得
    const { data: todo, error: fetchError } = await supabaseAdmin
      .from('todos')
      .select('id, title, due_date, estimate_min')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'Todoが見つかりません' } },
        { status: 404 }
      );
    }

    // ユーザーのスコアリング設定を取得
    const { data: profile } = await supabaseAdmin
      .from('user_profiles')
      .select('scoring_prompt, ai_organized_profile')
      .eq('user_id', userId)
      .single();

    // AIスコアリング実行
    const todoForScoring: TodoForScoring = {
      title: todo.title,
      due_date: todo.due_date,
      estimate_min: todo.estimate_min,
    };

    const result = await scoreTodoStrict(todoForScoring, {
      scoringPrompt: profile?.scoring_prompt,
      profileSummary: profile?.ai_organized_profile,
    });

    // Todoを更新（6軸スコア + priority_score）
    const { error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        priority_score: result.priority_score,
        score_breakdown: result.score_breakdown as any,
        next_step: result.next_step,
        reason: result.reason,
        updated_at: new Date().toISOString(),
      } as any)
      .eq('id', todoId);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      data: {
        todo_id: todoId,
        priority_score: result.priority_score,
        score_breakdown: result.score_breakdown,
        next_step: result.next_step,
        reason: result.reason,
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    if (error instanceof ScoringFailedError) {
      return NextResponse.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: 500 }
      );
    }
    console.error('POST /api/internal/score-todo error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'SCORING_FAILED', message: 'スコアリングに失敗しました。再実行してください。' } },
      { status: 500 }
    );
  }
}
