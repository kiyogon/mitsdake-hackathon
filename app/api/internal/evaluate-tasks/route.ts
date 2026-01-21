import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { buildTaskEvaluationPrompt, TaskForEvaluation } from '@/lib/ai/prompts';
import { parseTaskEvaluationResponse, AIParseError } from '@/lib/ai/parser';
import { callGeminiWithFallback } from '@/lib/ai/client';

/**
 * POST: タスクを評価してスコアを更新
 * タスクのインパクトスコアと緊急度スコアをAIで評価
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    // 特定のタスクIDが指定された場合はそれらのみ評価
    const taskIds: string[] | undefined = body.taskIds;

    // 評価対象のタスクを取得
    let query = supabase
      .from('tasks')
      .select('id, title, next_step, completion_criteria, category, due_type, estimate_min, status, created_at')
      .eq('user_id', userId)
      .in('status', ['active', 'waiting']);

    if (taskIds && taskIds.length > 0) {
      query = query.in('id', taskIds);
    }

    const { data: tasks, error: fetchError } = await query;

    if (fetchError) {
      throw fetchError;
    }

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({
        message: '評価対象のタスクがありません',
        evaluated: 0,
      });
    }

    // AIに評価を依頼
    const tasksForEval: TaskForEvaluation[] = tasks.map((t) => ({
      id: t.id,
      title: t.title,
      next_step: t.next_step,
      done_definition: t.completion_criteria,
      category: t.category,
      due_type: t.due_type,
      estimate_min: t.estimate_min,
      status: t.status,
      created_at: t.created_at,
    }));

    const prompt = buildTaskEvaluationPrompt(tasksForEval);
    const aiResponse = await callGeminiWithFallback(prompt);

    let evaluations;
    try {
      evaluations = parseTaskEvaluationResponse(aiResponse);
    } catch (parseError) {
      if (parseError instanceof AIParseError) {
        console.error('AI response parse error:', parseError.rawResponse);
        return NextResponse.json(
          { error: 'AIレスポンスの解析に失敗しました', details: parseError.message },
          { status: 500 }
        );
      }
      throw parseError;
    }

    // 評価結果をDBに保存（バッチupsert）
    const now = new Date().toISOString();
    const upsertData = evaluations.evaluations.map((evaluation) => ({
      task_id: evaluation.task_id,
      user_id: userId,
      impact_score: evaluation.impact_score,
      urgency_score: evaluation.urgency_score,
      // priority_scoreは後でcalc-today-focusで計算
      evaluated_at: now,
    }));

    const { error: upsertError } = await supabase
      .from('task_scores')
      .upsert(upsertData, { onConflict: 'task_id' });

    if (upsertError) {
      console.error('Failed to batch upsert task scores:', upsertError);
      return NextResponse.json(
        { error: 'タスクスコアの保存に失敗しました' },
        { status: 500 }
      );
    }

    const updates = evaluations.evaluations.map((evaluation) => ({
      task_id: evaluation.task_id,
      impact_score: evaluation.impact_score,
      urgency_score: evaluation.urgency_score,
      reason: evaluation.reason,
    }));

    return NextResponse.json({
      message: `${updates.length}件のタスクを評価しました`,
      evaluated: updates.length,
      evaluations: updates,
    });
  } catch (error) {
    console.error('POST /api/internal/evaluate-tasks error:', error);
    return NextResponse.json(
      { error: 'タスクの評価に失敗しました' },
      { status: 500 }
    );
  }
}

/**
 * GET: タスクの評価状況を取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    // タスクとスコアを結合して取得
    const { data, error } = await supabase
      .from('tasks')
      .select(`
        id,
        title,
        status,
        task_scores (
          impact_score,
          urgency_score,
          priority_score,
          evaluated_at
        )
      `)
      .eq('user_id', userId)
      .in('status', ['active', 'waiting'])
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = (data as any[]).map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      scores: task.task_scores?.[0] || null,
      hasScores: !!task.task_scores?.[0],
    }));

    const totalTasks = result.length;
    const evaluatedTasks = result.filter((t) => t.hasScores).length;

    return NextResponse.json({
      tasks: result,
      summary: {
        total: totalTasks,
        evaluated: evaluatedTasks,
        pending: totalTasks - evaluatedTasks,
      },
    });
  } catch (error) {
    console.error('GET /api/internal/evaluate-tasks error:', error);
    return NextResponse.json(
      { error: 'タスク評価状況の取得に失敗しました' },
      { status: 500 }
    );
  }
}
