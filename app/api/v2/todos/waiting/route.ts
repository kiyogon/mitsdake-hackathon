import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: 待ちリスト取得（status=waiting）
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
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

    const { data: waitingTodos, error } = await supabaseAdmin
      .from('todos')
      .select('id, title, due_date, next_step, created_at')
      .eq('user_id', userId)
      .eq('status', 'waiting')
      .order('created_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { waiting_todos: waitingTodos || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/todos/waiting error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
