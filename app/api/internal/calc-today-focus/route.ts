import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { selectTodayTasks, TaskWithScore as ScoreInput } from '@/lib/utils/todayScore';
import { todayString, nowTokyo } from '@/lib/utils/date';
import { Task } from '@/types/database';
import { generateNextStepWithAI } from '@/lib/ai/gemini-v2';

// todosからTask形式に変換（todayScoreが期待する形式）
function convertTodoToTask(todo: Record<string, unknown>): Task {
  return {
    id: todo.id as string,
    user_id: todo.user_id as string,
    title: todo.title as string,
    status: todo.status as 'active' | 'waiting' | 'someday' | 'done',
    due_at: todo.due_date as string | null, // due_date → due_at
    last_touched_at: todo.last_action_at as string | null, // last_action_at → last_touched_at
    estimate_min: null, // todosテーブルにはないのでnull
    next_step: todo.next_step as string | null,
    // 以下はtodayScoreで使用されないがTask型に必要
    category: 'その他',
    due_type: 'someday',
    completion_criteria: null,
    completed_next_steps: null,
    completed_at: null,
    priority_score: null,
    created_at: todo.created_at as string,
    updated_at: todo.updated_at as string,
  };
}

/**
 * POST: 今やる3つを再計算
 * タスクのスコアを計算し、上位3つをdaily_focus_v2に保存
 * 選択されたタスクの次の一手を生成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();
    const now = nowTokyo();

    // auth.users.id と users.id は同じ
    const internalUserId = userId;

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
      task: convertTodoToTask(todo),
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
      .eq('user_id', userId)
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
          user_id: userId,
          date: today,
          todo_ids: focusTodoIds,
        });
    }

    // 選択された3つのタスクに対して次の一手を並列生成
    const top3Tasks = selectedTasks.slice(0, 3);
    const generatePromises = top3Tasks.map(async (st) => {
      const todoId = st.task.id;
      const title = st.task.title;

      try {
        // AIで新しい次の一手を生成
        const nextStep = await generateNextStepWithAI(title, null);
        return { todoId, nextStep, success: true };
      } catch (error) {
        console.error(`Failed to generate next step for todo ${todoId}:`, error);
        return { todoId, nextStep: null, success: false };
      }
    });

    const generationResults = await Promise.all(generatePromises);
    const successfulResults = generationResults.filter((r) => r.success && r.nextStep);

    // DB更新を並列実行（各タスクごとに異なる next_step を設定するため）
    const updateTimestamp = new Date().toISOString();
    const updatePromises = successfulResults.map((result) =>
      supabase
        .from('todos')
        .update({
          next_step: result.nextStep,
          updated_at: updateTimestamp,
        })
        .eq('id', result.todoId)
    );

    await Promise.all(updatePromises);

    const generatedNextSteps = successfulResults.map((r) => ({
      taskId: r.todoId,
      nextStep: r.nextStep!,
    }));

    return NextResponse.json({
      message: '今やる3つを更新しました',
      date: today,
      focus: selectedTasks.slice(0, 3).map((st) => ({
        id: st.task.id,
        title: st.task.title,
        score: Math.round(st.score * 100) / 100,
        nextStep: generatedNextSteps.find((g) => g.taskId === st.task.id)?.nextStep,
      })),
      generatedNextSteps: generatedNextSteps.length,
    });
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
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();

    // 今日のフォーカスを取得 (daily_focus_v2テーブル)
    const { data: focus, error: focusError } = await supabase
      .from('daily_focus_v2')
      .select('*')
      .eq('user_id', userId)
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

// due_dateからdue_typeを計算
function computeDueType(dueDate: string | null): string {
  if (!dueDate) return 'someday';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);

  const diffDays = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'tomorrow';
  if (diffDays <= 7) return 'week';
  return 'someday';
}
