import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";

interface RouteParams {
  params: Promise<{ id: string }>;
}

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

// due_typeからdue_dateを計算
function computeDueDate(dueType: string): string | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  switch (dueType) {
    case "today":
      return today.toISOString().split("T")[0];
    case "tomorrow":
      today.setDate(today.getDate() + 1);
      return today.toISOString().split("T")[0];
    case "week":
      today.setDate(today.getDate() + 7);
      return today.toISOString().split("T")[0];
    case "someday":
    default:
      return null;
  }
}

// todosからtasks形式に変換
function convertTodoToTask(todo: Record<string, unknown>) {
  return {
    ...todo,
    due_type: computeDueType(todo.due_date as string | null),
    estimate_min: todo.estimate_min ?? null,
    category: "その他",
    completion_criteria: null,
    last_touched_at: todo.last_action_at,
  };
}

/**
 * GET /api/tasks/[id]
 * タスク詳細を取得 (todosテーブルを使用)
 */
export async function GET(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;

    const { data, error } = await supabaseAdmin
      .from("todos")
      .select("id, user_id, title, status, next_step, due_date, elapsed_seconds, created_at, updated_at, last_action_at")
      .eq("id", id)
      .eq("user_id", userId)
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return NextResponse.json(
          { error: "タスクが見つかりません" },
          { status: 404 }
        );
      }
      console.error("Failed to fetch todo:", error);
      return NextResponse.json(
        { error: "タスクの取得に失敗しました" },
        { status: 500 }
      );
    }

    // 旧フォーマットに変換
    const task = convertTodoToTask(data);
    return NextResponse.json({ task });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/tasks/[id]
 * タスクを更新 (todosテーブルを使用)
 */
export async function PUT(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;
    const body = await request.json();

    // 更新可能なフィールドのみ抽出
    const updateData: Record<string, unknown> = {};

    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.status !== undefined) {
      // フロントエンドは "done" を送信するが、DBは "completed" を使用
      let status = body.status;
      if (status === "done") {
        status = "completed";
      }
      const validStatuses = ["active", "waiting", "completed", "deleted"];
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: "無効なステータスです" },
          { status: 400 }
        );
      }
      updateData.status = status;
    }

    // due_typeが指定されたらdue_dateに変換
    if (body.due_type !== undefined) {
      updateData.due_date = computeDueDate(body.due_type);
    }

    // due_atが直接指定された場合
    if (body.due_at !== undefined) {
      updateData.due_date = body.due_at;
    }

    if (body.next_step !== undefined) updateData.next_step = body.next_step;
    if (body.estimate_min !== undefined) updateData.estimate_min = body.estimate_min;

    // last_action_at を更新
    updateData.last_action_at = new Date().toISOString();
    updateData.updated_at = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from("todos")
      .update(updateData)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return NextResponse.json(
          { error: "タスクが見つかりません" },
          { status: 404 }
        );
      }
      console.error("Failed to update todo:", error);
      return NextResponse.json(
        { error: "タスクの更新に失敗しました" },
        { status: 500 }
      );
    }

    // 旧フォーマットに変換
    const task = convertTodoToTask(data);
    return NextResponse.json({ task });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tasks/[id]
 * タスクを削除 (todosテーブルを使用)
 */
export async function DELETE(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;

    const { error } = await supabaseAdmin
      .from("todos")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      console.error("Failed to delete todo:", error);
      return NextResponse.json(
        { error: "タスクの削除に失敗しました" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
