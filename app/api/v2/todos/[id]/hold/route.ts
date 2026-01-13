import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * POST: やること保留（経過時間保存）
 * 集中モードで「保留」ボタンを押した時に呼び出される
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const { id: todoId } = await params;
    const { elapsed_seconds } = await request.json();

    // バリデーション
    if (typeof elapsed_seconds !== 'number' || elapsed_seconds < 0) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_INPUT', message: 'elapsed_seconds は0以上の整数である必要があります' } },
        { status: 400 }
      );
    }

    // auth.users.id → users.google_account_id で紐付け
    const { data: userRecord } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('google_account_id', authUserId)
      .single();

    if (!userRecord) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'ユーザーが見つかりません' } },
        { status: 404 }
      );
    }

    const userId = userRecord.id;

    // 既存の経過時間を取得
    const { data: todo, error: fetchError } = await supabaseAdmin
      .from('todos')
      .select('elapsed_seconds')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'やることが見つかりません' } },
        { status: 404 }
      );
    }

    // 経過時間を累積
    const currentElapsed = (todo.elapsed_seconds as number) || 0;
    const newElapsedSeconds = currentElapsed + elapsed_seconds;

    // 更新
    const { error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        elapsed_seconds: newElapsedSeconds,
        last_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', todoId)
      .eq('user_id', userId);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      data: { elapsed_seconds: newElapsedSeconds },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/todos/[id]/hold error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
