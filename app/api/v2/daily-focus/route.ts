import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';

/**
 * GET: 今日の3つだけ取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const today = todayString();

    const { data: focus } = await supabaseAdmin
      .from('daily_focus_v2')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (!focus) {
      return NextResponse.json({
        success: true,
        data: { daily_focus: null, todos: [] },
        meta: { timestamp: new Date().toISOString() }
      });
    }

    // todo_ids に対応する Todo 詳細を取得
    const { data: todos } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .in('id', focus.todo_ids || []);

    return NextResponse.json({
      success: true,
      data: { daily_focus: focus, todos: todos || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/daily-focus error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
