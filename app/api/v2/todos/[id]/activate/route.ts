import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * POST: 待ち状態のやることをアクティブに戻す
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

    // 対象のやることを取得
    const { data: todo, error: fetchError } = await supabaseAdmin
      .from('todos')
      .select('id, status')
      .eq('id', todoId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !todo) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'やることが見つかりません' } },
        { status: 404 }
      );
    }

    // status=waiting のみ activate 可能
    if (todo.status !== 'waiting') {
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

    return NextResponse.json({
      success: true,
      data: { status: 'active' },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/todos/[id]/activate error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
