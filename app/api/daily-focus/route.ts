import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";
import { todayString } from "@/lib/utils/date";

// due_dateからdue_typeを計算
function computeDueType(dueDate: string | null): string {
  if (!dueDate) return "someday";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);

  const diffDays = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "overdue";
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "tomorrow";
  if (diffDays <= 7) return "week";
  return "someday";
}

// todosからtasks形式に変換
function convertTodoToTask(todo: Record<string, unknown>) {
  return {
    ...todo,
    due_type: computeDueType(todo.due_date as string | null),
    estimate_min: null, // todosテーブルにはこのフィールドがないためnull
  };
}

/**
 * GET /api/daily-focus
 * 今日の3つを取得（daily_focus_v2 + todosテーブルを使用）
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || todayString();

    // DailyFocus を取得 (daily_focus_v2テーブル)
    const { data: dailyFocus, error: focusError } = await supabaseAdmin
      .from("daily_focus_v2")
      .select("id, user_id, date, todo_ids, created_at, updated_at")
      .eq("user_id", userId)
      .eq("date", date)
      .single();

    if (focusError && focusError.code !== "PGRST116") {
      console.error("Failed to fetch daily focus:", focusError);
      return NextResponse.json(
        { error: "今日の3つの取得に失敗しました" },
        { status: 500 }
      );
    }

    // まだ設定されていない場合
    if (!dailyFocus) {
      return NextResponse.json({
        daily_focus: null,
        tasks: [],
        message: "今日の3つがまだ設定されていません",
      });
    }

    // タスク情報を取得 (todosテーブル)
    const todoIds = (dailyFocus.todo_ids || []) as string[];

    let tasks: Array<Record<string, unknown>> = [];
    if (todoIds.length > 0) {
      const { data: todosData, error: todosError } = await supabaseAdmin
        .from("todos")
        .select("id, user_id, title, status, next_step, due_date, elapsed_seconds, created_at, updated_at, last_action_at")
        .in("id", todoIds);

      if (todosError) {
        console.error("Failed to fetch todos:", todosError);
      } else {
        // todo_ids の順序でソートし、tasks形式に変換
        const foundTodos = todoIds
          .map((id) => todosData?.find((t) => t.id === id))
          .filter((t): t is NonNullable<typeof t> => Boolean(t));
        tasks = foundTodos.map((todo) => convertTodoToTask(todo as Record<string, unknown>));
      }
    }

    // 旧フォーマットに変換して返す
    const legacyDailyFocus = {
      id: dailyFocus.id,
      user_id: dailyFocus.user_id,
      focus_date: dailyFocus.date,
      task_id_1: todoIds[0] || null,
      task_id_2: todoIds[1] || null,
      task_id_3: todoIds[2] || null,
      completed_count: 0,
      needs_update: false,
      created_at: dailyFocus.created_at,
      updated_at: dailyFocus.updated_at,
    };

    return NextResponse.json({
      daily_focus: legacyDailyFocus,
      tasks,
    });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/daily-focus
 * 今日の3つを更新
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();
    const date = body.date || todayString();
    const taskIds = body.task_ids as (string | null)[];

    // バリデーション
    if (!Array.isArray(taskIds) || taskIds.length !== 3) {
      return NextResponse.json(
        { error: "task_ids は3要素の配列である必要があります" },
        { status: 400 }
      );
    }

    // 既存レコードの確認
    const { data: existing } = await supabaseAdmin
      .from("daily_focus_v2")
      .select("id")
      .eq("user_id", userId)
      .eq("date", date)
      .single();

    const todoIds = taskIds.filter(Boolean) as string[];
    const focusData = {
      user_id: userId,
      date: date,
      todo_ids: todoIds,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (existing) {
      // 更新
      const { data, error } = await supabaseAdmin
        .from("daily_focus_v2")
        .update(focusData)
        .eq("id", existing.id)
        .select()
        .single();

      if (error) {
        console.error("Failed to update daily focus:", error);
        return NextResponse.json(
          { error: "今日の3つの更新に失敗しました" },
          { status: 500 }
        );
      }
      result = data;
    } else {
      // 新規作成
      const { data, error } = await supabaseAdmin
        .from("daily_focus_v2")
        .insert(focusData)
        .select()
        .single();

      if (error) {
        console.error("Failed to create daily focus:", error);
        return NextResponse.json(
          { error: "今日の3つの作成に失敗しました" },
          { status: 500 }
        );
      }
      result = data;
    }

    // 旧フォーマットに変換
    const legacyResult = {
      id: result.id,
      user_id: result.user_id,
      focus_date: result.date,
      task_id_1: todoIds[0] || null,
      task_id_2: todoIds[1] || null,
      task_id_3: todoIds[2] || null,
      completed_count: 0,
      needs_update: false,
      created_at: result.created_at,
      updated_at: result.updated_at,
    };

    return NextResponse.json({ daily_focus: legacyResult });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/daily-focus
 * タスク完了時の更新
 */
export async function PATCH(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();
    const date = body.date || todayString();
    const completedTaskId = body.completed_task_id as string;

    if (!completedTaskId) {
      return NextResponse.json(
        { error: "completed_task_id は必須です" },
        { status: 400 }
      );
    }

    // 既存レコードの取得
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("daily_focus_v2")
      .select("id, todo_ids")
      .eq("user_id", userId)
      .eq("date", date)
      .single();

    if (fetchError) {
      if (fetchError.code === "PGRST116") {
        return NextResponse.json(
          { error: "今日の3つが設定されていません" },
          { status: 404 }
        );
      }
      console.error("Failed to fetch daily focus:", fetchError);
      return NextResponse.json(
        { error: "今日の3つの取得に失敗しました" },
        { status: 500 }
      );
    }

    // 完了したタスクを配列から除去
    const todoIds = (existing.todo_ids || []) as string[];
    const newTodoIds = todoIds.filter((id: string) => id !== completedTaskId);

    const { data, error } = await supabaseAdmin
      .from("daily_focus_v2")
      .update({
        todo_ids: newTodoIds,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (error) {
      console.error("Failed to update daily focus:", error);
      return NextResponse.json(
        { error: "今日の3つの更新に失敗しました" },
        { status: 500 }
      );
    }

    // 旧フォーマットに変換
    const legacyResult = {
      id: data.id,
      user_id: data.user_id,
      focus_date: data.date,
      task_id_1: newTodoIds[0] || null,
      task_id_2: newTodoIds[1] || null,
      task_id_3: newTodoIds[2] || null,
      completed_count: 0,
      needs_update: true,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };

    return NextResponse.json({ daily_focus: legacyResult });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
