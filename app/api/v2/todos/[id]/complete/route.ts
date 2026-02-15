import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { checkIdempotency, recordOperation, releaseReservation } from '@/lib/middleware/idempotency';

/**
 * POST: やること完了
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: todoId } = await params;
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  // 冪等チェック（予約insert方式）
  const { existingResponse, operationId } = await checkIdempotency(
    request, userId, `/api/v2/todos/${todoId}/complete`, 'POST'
  );
  if (existingResponse) return existingResponse;

  try {
    const now = new Date().toISOString();

    // 1. todo のステータスを completed に更新
    const { data: todo, error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        status: 'completed',
        completed_at: now,
        last_action_at: now,
        updated_at: now,
      })
      .eq('id', todoId)
      .eq('user_id', userId)
      .select()
      .single();

    if (updateError) throw updateError;

    // 2. archive に挿入
    const { data: archive, error: archiveError } = await supabaseAdmin
      .from('archives')
      .insert({
        user_id: userId,
        source_type: 'todo',
        source_id: todoId,
        title: todo.title,
        archive_reason: 'completed',
        archived_at: now,
        project_tag_id: todo.project_tag_id,
        next_step: todo.next_step,
        due_date: todo.due_date,
        estimate_min: todo.estimate_min,
      })
      .select()
      .single();

    if (archiveError) throw archiveError;

    const responseBody = {
      success: true,
      data: { archived: archive },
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
    console.error('POST /api/v2/todos/[id]/complete error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
