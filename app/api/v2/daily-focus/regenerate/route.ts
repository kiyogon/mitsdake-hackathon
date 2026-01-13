import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { selectDailyFocusWithAI, generateNextStepWithAI } from '@/lib/ai/gemini-v2';
import type { Todo, UserProfile } from '@/types/database';

/**
 * POST: AIで3つを再提案
 */
export async function POST(request: NextRequest) {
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

    const userId = userRecord.id;

    // 1. active な todos を取得
    const { data: todos } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active');

    // やることが0件の場合はエラー
    if (!todos || todos.length === 0) {
      return NextResponse.json({
        success: false,
        error: { code: 'NO_TODOS', message: 'やることがありません' },
      }, { status: 400 });
    }

    // 2. ユーザープロファイルを取得
    const { data: profile } = await supabaseAdmin
      .from('user_profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    // 3. Gemini API で 3つを選定
    let selectedIds = await selectDailyFocusWithAI(todos as Todo[], profile as UserProfile | null);

    // 4. 選定結果の検証と補完
    const validTodoIds = new Set(todos.map(t => t.id));
    selectedIds = [...new Set(selectedIds)].filter(id => validTodoIds.has(id));

    // 3件に満たない場合は補完
    if (selectedIds.length < 3 && todos.length >= 3) {
      const remaining = todos.filter(t => !selectedIds.includes(t.id));
      while (selectedIds.length < 3 && remaining.length > 0) {
        selectedIds.push(remaining.shift()!.id);
      }
    }

    // 最大3件に制限
    selectedIds = selectedIds.slice(0, Math.min(3, todos.length));

    // 5. 選定されたものに next_step を生成
    for (const todoId of selectedIds) {
      const todo = todos.find(t => t.id === todoId);
      if (todo && !todo.next_step) {
        const nextStep = await generateNextStepWithAI(todo.title, profile as UserProfile | null);
        await supabaseAdmin
          .from('todos')
          .update({ next_step: nextStep, last_action_at: new Date().toISOString() })
          .eq('id', todoId);
      }
    }

    // 6. daily_focus_v2 を upsert
    const today = new Date().toISOString().split('T')[0];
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

    // 7. Todo 詳細を取得して返す
    const { data: selectedTodos } = await supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .in('id', selectedIds);

    return NextResponse.json({
      success: true,
      data: { daily_focus: focus, todos: selectedTodos || [] },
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
