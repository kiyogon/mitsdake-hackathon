import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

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
  const authUserId = auth.userId;

  try {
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
      .eq('user_id', userRecord.id)
      .select()
      .single();

    if (updateError) throw updateError;

    // 2. archive に挿入
    const { data: archive, error: archiveError } = await supabaseAdmin
      .from('archives')
      .insert({
        user_id: userRecord.id,
        todo_id: todoId,
        title: todo.title,
        status: 'completed',
        archived_at: now,
      })
      .select()
      .single();

    if (archiveError) throw archiveError;

    return NextResponse.json({
      success: true,
      data: { archived: archive },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/todos/[id]/complete error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
