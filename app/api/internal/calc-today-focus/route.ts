import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { todayString } from '@/lib/utils/date';

/**
 * POST: 今やる3つを再計算
 * T12-05: priority_score DESC → updated_at DESC → created_at DESC で上位3件を選出。
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // 7日放置除外: activeのみ対象、last_action_atが7日以内
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: rawTodos, error: fetchError } = await supabase
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .gte('last_action_at', sevenDaysAgo.toISOString());

    if (fetchError) throw fetchError;

    // T12-05: priority_score DESC → updated_at DESC → created_at DESC でソート
    // T12-03によりpriority_scoreはNULL禁止のため、フォールバック不要
    const scoredTodos = (rawTodos || [])
      .sort((a, b) => {
        const scoreDiff = (b.priority_score ?? 0) - (a.priority_score ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const updatedDiff = new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        if (updatedDiff !== 0) return updatedDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    // T13-09: タイトル正規化 + 完全一致 + 双方向部分一致で重複排除（高スコア優先）
    const normalizeTitle = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase();
    const seenTitles: string[] = [];
    const todos = scoredTodos.filter(t => {
      const normalized = normalizeTitle(t.title);
      // 完全一致チェック
      if (seenTitles.includes(normalized)) return false;
      // 双方向部分一致チェック（A contains B / B contains A）
      const isDuplicate = seenTitles.some(seen =>
        normalized.includes(seen) || seen.includes(normalized)
      );
      if (isDuplicate) return false;
      seenTitles.push(normalized);
      return true;
    });

    // T12-05: priority_score DESC 固定。urgencyはスコア6軸に含まれるため差し替え不要
    const focusTodoIds = todos.slice(0, 3).map(t => t.id);

    // T12-05: 3件未満でもDB保存する（可変表示のため）
    // daily_focus_v2を更新（upsert）
    const { data: existingFocus } = await supabase
      .from('daily_focus_v2')
      .select('id')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (existingFocus) {
      await supabase
        .from('daily_focus_v2')
        .update({
          todo_ids: focusTodoIds,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingFocus.id);
    } else {
      await supabase
        .from('daily_focus_v2')
        .insert({
          user_id: userId,
          date: today,
          todo_ids: focusTodoIds,
        });
    }

    // 選出されたTodoの詳細を返却
    const focusTodos = focusTodoIds.map(id => {
      const todo = todos.find(t => t.id === id);
      return {
        id: todo!.id,
        title: todo!.title,
        priority_score: todo!.priority_score,
        next_step: todo!.next_step,
        due_date: todo!.due_date,
        estimate_min: todo!.estimate_min,
      };
    });

    return NextResponse.json({
      success: true,
      data: { date: today, focus: focusTodos },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/internal/calc-today-focus error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '今やる3つの計算に失敗しました' } },
      { status: 500 }
    );
  }
}

/**
 * GET: 現在の今やる3つを取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    const { data: focus, error: focusError } = await supabase
      .from('daily_focus_v2')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (focusError && focusError.code !== 'PGRST116') throw focusError;

    if (!focus) {
      return NextResponse.json({
        success: true,
        data: { date: today, focus: [] },
        meta: { timestamp: new Date().toISOString() }
      });
    }

    const todoIds = (focus.todo_ids || []) as string[];

    if (todoIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: { date: today, focus: [] },
        meta: { timestamp: new Date().toISOString() }
      });
    }

    // T12-05: user_idとstatus=activeでフィルタし、非active/他ユーザーの混入を防ぐ
    const { data: todos, error: todosError } = await supabase
      .from('todos')
      .select('*')
      .in('id', todoIds)
      .eq('user_id', userId)
      .eq('status', 'active');

    if (todosError) throw todosError;

    const orderedTodos = todoIds.map((id: string) => {
      const todo = todos?.find((t) => t.id === id);
      if (!todo) return null;
      return {
        id: todo.id,
        title: todo.title,
        status: todo.status,
        priority_score: todo.priority_score,
        due_date: todo.due_date,
        estimate_min: todo.estimate_min,
        next_step: todo.next_step,
        project_tag_id: todo.project_tag_id,
      };
    }).filter(Boolean);

    return NextResponse.json({
      success: true,
      data: {
        date: today,
        focus: orderedTodos,
        completed_count: focus.completed_count,
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/internal/calc-today-focus error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '今やる3つの取得に失敗しました' } },
      { status: 500 }
    );
  }
}
