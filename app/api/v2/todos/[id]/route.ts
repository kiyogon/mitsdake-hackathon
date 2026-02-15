import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { checkIdempotency, recordOperation, releaseReservation } from '@/lib/middleware/idempotency';
import type { TodoUpdate } from '@/types/database';
import { type TodoForScoring } from '@/lib/ai/prompts';
import { scoreTodoStrict, ScoringFailedError } from '@/lib/scoring/score-todo';

/**
 * GET: やること詳細取得
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (error || !todo) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'やることが見つかりません' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { todo },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: やること更新
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {

    const body = await request.json();
    const { title, due_date, estimate_min, next_step, status, project_tag_id } = body;

    // completed/deleted は専用API（complete/DELETE）経由のみ許可
    if (status === 'completed' || status === 'deleted') {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'completed/deleted への変更は専用APIを使用してください' } },
        { status: 400 }
      );
    }

    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
      last_action_at: new Date().toISOString(),
    };

    if (title !== undefined) updateData.title = title;
    if (due_date !== undefined) updateData.due_date = due_date;
    if (estimate_min !== undefined) updateData.estimate_min = estimate_min;
    if (next_step !== undefined) updateData.next_step = next_step;
    if (status !== undefined) updateData.status = status;
    if (project_tag_id !== undefined) updateData.project_tag_id = project_tag_id;

    // T12-04: タイトル/期限/案件タグ/次の一手の変更時に先にAI採点を実行
    const needsRescore = title !== undefined || due_date !== undefined
      || project_tag_id !== undefined || next_step !== undefined;

    // 現在のTodoを取得してstatus確認
    const { data: currentTodo } = await supabaseAdmin
      .from('todos')
      .select('status, title, due_date, estimate_min')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (needsRescore && currentTodo?.status === 'active') {
      // 採点用のデータ（更新後の値を使用）
      const todoForScoring: TodoForScoring = {
        title: title ?? currentTodo.title,
        due_date: due_date ?? currentTodo.due_date,
        estimate_min: estimate_min ?? currentTodo.estimate_min,
      };

      const { data: userProfile } = await supabaseAdmin
        .from('user_profiles')
        .select('scoring_prompt, ai_organized_profile')
        .eq('user_id', userId)
        .single();

      try {
        const scoringResult = await scoreTodoStrict(todoForScoring, {
          scoringPrompt: userProfile?.scoring_prompt,
          profileSummary: userProfile?.ai_organized_profile,
        });

        // 採点結果もupdateDataに含める（1回のUPDATEで原子的に保存）
        updateData.priority_score = scoringResult.priority_score;
        updateData.score_breakdown = scoringResult.score_breakdown;
        updateData.reason = scoringResult.reason;
      } catch (scoreError) {
        console.error('PUT /api/v2/todos/[id] rescoring failed:', scoreError);
        return NextResponse.json(
          { success: false, error: { code: 'SCORING_FAILED', message: 'スコアリングに失敗しました。再実行してください。' } },
          { status: 500 }
        );
      }
    }

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .update(updateData)
      .eq('id', todoId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: todo,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    if (error instanceof ScoringFailedError) {
      return NextResponse.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: 500 }
      );
    }
    console.error('PUT /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * DELETE: やること削除
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  // 冪等チェック（予約insert方式）
  const { existingResponse, operationId } = await checkIdempotency(
    request, userId, `/api/v2/todos/${todoId}`, 'DELETE'
  );
  if (existingResponse) return existingResponse;

  try {

    const now = new Date().toISOString();

    // 1. todo のステータスを deleted に更新
    const { data: todo, error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        status: 'deleted',
        deleted_at: now,
        updated_at: now,
      })
      .eq('id', todoId)
      .eq('user_id', userId)
      .select()
      .single();

    if (updateError) throw updateError;

    // 2. archive に挿入（忘れる）
    const { error: archiveError } = await supabaseAdmin.from('archives').insert({
      user_id: userId,
      source_type: 'todo',
      source_id: todoId,
      title: todo.title,
      archive_reason: 'forgotten',
      archived_at: now,
      project_tag_id: todo.project_tag_id,
      next_step: todo.next_step,
      due_date: todo.due_date,
      estimate_min: todo.estimate_min,
    });

    if (archiveError) throw archiveError;

    const responseBody = {
      success: true,
      data: { deleted: true },
      meta: { timestamp: new Date().toISOString() }
    };

    // 操作ログ記録
    if (operationId) {
      await recordOperation(operationId, userId, 200, responseBody);
    }

    return NextResponse.json(responseBody);
  } catch (error) {
    // 予約レコードを解放（再試行可能にする）
    if (operationId) {
      await releaseReservation(operationId, userId);
    }
    console.error('DELETE /api/v2/todos/[id] error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
