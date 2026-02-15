import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';

/**
 * POST: 3つだけを再計算（スコアベース）
 * T13-05: AI選定を廃止し、calc-today-focusと同じスコアベース方式に統一
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    // active な todos を取得（priority_score DESC）
    const { data: todos } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('priority_score', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(10);

    if (!todos || todos.length === 0) {
      return NextResponse.json({
        success: false,
        error: { code: 'NO_TODOS', message: 'やることがありません' },
      }, { status: 400 });
    }

    const selectedIds = todos.slice(0, Math.min(3, todos.length)).map(t => t.id);

    // daily_focus_v2 を upsert
    const today = todayString();
    const { data: focus, error: upsertError } = await supabaseAdmin
      .from('daily_focus_v2')
      .upsert({
        user_id: userId,
        date: today,
        todo_ids: selectedIds,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,date' })
      .select()
      .single();

    if (upsertError) throw upsertError;

    const selectedTodos = selectedIds.map(id => todos.find(t => t.id === id)!);

    return NextResponse.json({
      success: true,
      data: { daily_focus: focus, todos: selectedTodos },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/daily-focus/regenerate error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
