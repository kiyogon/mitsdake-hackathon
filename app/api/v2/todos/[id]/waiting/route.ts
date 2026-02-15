import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * POST: やること待ち状態へ変更
 * statusをwaitingに変更する。
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id: todoId } = await params;
    const now = new Date().toISOString();

    // T13-06: elapsed_seconds参照を完全除去。status + last_action_at のみ更新
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('todos')
      .update({
        status: 'waiting',
        last_action_at: now,
        updated_at: now,
      })
      .eq('id', todoId)
      .eq('user_id', userId)
      .select()
      .single();

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      data: { todo: updated },
      meta: { timestamp: now }
    });
  } catch (error) {
    console.error('POST /api/v2/todos/[id]/waiting error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
