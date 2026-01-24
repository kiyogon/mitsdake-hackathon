import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth, getOrCreateUserId } from '@/lib/supabase/server';
import { selectTodayTasks, TaskWithScore as ScoreInput } from '@/lib/utils/todayScore';
import { todayString, nowTokyo } from '@/lib/utils/date';
import { generateNextStepWithAI } from '@/lib/ai/gemini-v2';
import { convertTodoToScoreTask } from '@/lib/utils/task-todo-converter';
import { computeDueType } from '@/lib/utils/due-date';

/**
 * POST: 今やる3つを再計算
 * タスクのスコアを計算し、上位3つをdaily_focus_v2に保存
 * 選択されたタスクの次の一手を生成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();
    const now = nowTokyo();

    // users テーブルの内部IDを取得
    const userResult = await getOrCreateUserId(authUserId);
    if (userResult.error) return userResult.error;
    const internalUserId = userResult.userId;

    // アクティブなtodosを取得
    const { data: todos, error: fetchError } = await supabase
      .from('todos')
      .select('*')
      .eq('user_id', internalUserId)
      .in('status', ['active', 'someday'])
      .order('created_at', { ascending: false });

    if (fetchError) {
      throw fetchError;
    }

    if (!todos || todos.length === 0) {
      return NextResponse.json({
        message: 'アクティブなタスクがありません',
        focus: [],
      });
    }

    // TaskWithScore形式に変換
    const tasksWithScores: ScoreInput[] = todos.map((todo) => ({
      task: convertTodoToScoreTask(todo),
      impactScore: undefined, // todosテーブルにはスコアがない
    }));

    // selectTodayTasksで今やる3つを選択（ガードレール込み）
    const selectedTasks = selectTodayTasks(tasksWithScores, now);

    // 上位3つのタスクIDを取得
    const focusTodoIds = selectedTasks.slice(0, 3).map((t) => t.task.id);

    // daily_focus_v2を更新
    const { data: existingFocus } = await supabase
      .from('daily_focus_v2')
      .select('id')
      .eq('user_id', internalUserId)
      .eq('date', today)
      .single();

    if (existingFocus) {
      // 既存レコードを更新
      await supabase
        .from('daily_focus_v2')
        .update({
          todo_ids: focusTodoIds,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingFocus.id);
    } else {
      // 新規レコードを作成
      await supabase
        .from('daily_focus_v2')
        .insert({
          user_id: internalUserId,
          date: today,
          todo_ids: focusTodoIds,
        });
    }

    // 選択された3つのタスク
    const top3Tasks = selectedTasks.slice(0, 3);

    // 即座にレスポンスを返却（AI生成は待たない）
    const responsePayload = {
      message: '今やる3つを更新しました',
      date: today,
      focus: top3Tasks.map((st) => ({
        id: st.task.id,
        title: st.task.title,
        score: Math.round(st.score * 100) / 100,
        nextStep: st.task.next_step, // 既存の次の一手を返す（AI生成は後から）
      })),
      generatedNextSteps: 0, // バックグラウンドで生成するため0
    };

    // AI生成をバックグラウンドで実行（レスポンス返却後）
    // Vercel Functions では即時実行の非同期関数で対応
    (async () => {
      const generatePromises = top3Tasks.map(async (st) => {
        const todoId = st.task.id;
        const title = st.task.title;

        try {
          // AIで新しい次の一手を生成
          const nextStep = await generateNextStepWithAI(title, null);
          // DB更新
          await supabase
            .from('todos')
            .update({
              next_step: nextStep,
              updated_at: new Date().toISOString(),
            })
            .eq('id', todoId);
        } catch (error) {
          console.error(`Failed to generate next step for todo ${todoId} (background):`, error);
        }
      });

      await Promise.all(generatePromises);
    })();

    return NextResponse.json(responsePayload);
  } catch (error) {
    console.error('POST /api/internal/calc-today-focus error:', error);
    return NextResponse.json(
      { error: '今やる3つの計算に失敗しました' },
      { status: 500 }
    );
  }
}

/**
 * GET: 現在の今やる3つを取得（スコア情報付き）
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // users テーブルの内部IDを取得
    const userResult = await getOrCreateUserId(authUserId);
    if (userResult.error) return userResult.error;
    const internalUserId = userResult.userId;

    // 今日のフォーカスを取得 (daily_focus_v2テーブル)
    const { data: focus, error: focusError } = await supabase
      .from('daily_focus_v2')
      .select('*')
      .eq('user_id', internalUserId)
      .eq('date', today)
      .single();

    if (focusError && focusError.code !== 'PGRST116') {
      throw focusError;
    }

    if (!focus) {
      return NextResponse.json({
        date: today,
        focus: [],
        message: '今日のフォーカスがまだ設定されていません',
      });
    }

    // todo_idsからタスクIDリストを取得
    const todoIds = (focus.todo_ids || []) as string[];

    if (todoIds.length === 0) {
      return NextResponse.json({
        date: today,
        focus: [],
      });
    }

    // フォーカスtodosの詳細を取得
    const { data: todos, error: todosError } = await supabase
      .from('todos')
      .select('*')
      .in('id', todoIds);

    if (todosError) {
      throw todosError;
    }

    // todoIdsの順序を維持してソート
    const orderedTasks = todoIds.map((id: string) => {
      const todo = todos?.find((t) => t.id === id);
      if (!todo) return null;
      return {
        id: todo.id,
        title: todo.title,
        status: todo.status,
        dueType: computeDueType(todo.due_date),
        estimateMin: null,
        nextStep: todo.next_step,
        scores: null,
      };
    }).filter(Boolean);

    return NextResponse.json({
      date: today,
      focus: orderedTasks,
    });
  } catch (error) {
    console.error('GET /api/internal/calc-today-focus error:', error);
    return NextResponse.json(
      { error: '今やる3つの取得に失敗しました' },
      { status: 500 }
    );
  }
}
