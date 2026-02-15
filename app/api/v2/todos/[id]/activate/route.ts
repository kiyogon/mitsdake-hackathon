import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { checkIdempotency, recordOperation, releaseReservation } from '@/lib/middleware/idempotency';

/**
 * POST: 待ち状態のやることをアクティブに戻す
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;
  const { id: todoId } = await params;

  // 冪等チェック（予約insert方式）
  const { existingResponse, operationId } = await checkIdempotency(
    request, userId, `/api/v2/todos/${todoId}/activate`, 'POST'
  );
  if (existingResponse) return existingResponse;

  try {

    // 対象のやることを取得
    const { data: todo, error: fetchError } = await supabaseAdmin
      .from('todos')
      .select('id, status')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      if (operationId) await releaseReservation(operationId, userId);
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'やることが見つかりません' } },
        { status: 404 }
      );
    }

    // status=waiting のみ activate 可能
    if (todo.status !== 'waiting') {
      if (operationId) await releaseReservation(operationId, userId);
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_STATUS', message: '待ち状態のやることのみアクティブにできます' } },
        { status: 400 }
      );
    }

    // status を active に変更
    const { error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        status: 'active',
        last_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', todoId)
      .eq('user_id', userId);

    if (updateError) throw updateError;

    const responseBody = {
      success: true,
      data: { status: 'active' },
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
    console.error('POST /api/v2/todos/[id]/activate error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
