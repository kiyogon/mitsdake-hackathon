import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";
import { generateNextStepWithAI } from "@/lib/ai/gemini-v2";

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
    estimate_min: null,
    category: "その他",
    completion_criteria: null,
    last_touched_at: todo.last_action_at,
  };
}

/**
 * バックグラウンドで次の一手を生成してDBに保存
 */
async function generateNextStepAsync(
  taskId: string,
  title: string
): Promise<void> {
  try {
    const nextStep = await generateNextStepWithAI(title, null);

    await supabaseAdmin
      .from("todos")
      .update({
        next_step: nextStep,
        updated_at: new Date().toISOString(),
      })
      .eq("id", taskId);

    console.log(`Generated next_step for todo ${taskId}: ${nextStep}`);
  } catch (error) {
    console.error(`Failed to generate next_step for todo ${taskId}:`, error);
  }
}

/**
 * GET /api/tasks
 * タスク一覧を取得 (todosテーブルを使用)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");

    let query = supabaseAdmin
      .from("todos")
      .select("id, user_id, title, status, next_step, due_date, elapsed_seconds, created_at, updated_at, last_action_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    // ステータスでフィルタリング
    if (statusParam) {
      const statuses = statusParam.split(",").map((s) => s.trim());
      query = query.in("status", statuses);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Failed to fetch todos:", error);
      return NextResponse.json(
        { error: "タスクの取得に失敗しました" },
        { status: 500 }
      );
    }

    // 旧フォーマットに変換
    const tasks = (data || []).map(convertTodoToTask);

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tasks
 * 新規タスクを作成 (todosテーブルに保存)
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();

    // バリデーション
    if (!body.title || typeof body.title !== "string") {
      return NextResponse.json(
        { error: "タイトルは必須です" },
        { status: 400 }
      );
    }

    // due_typeからdue_dateを計算
    const dueDate = body.due_at || computeDueDate(body.due_type || "someday");

    const todoData = {
      user_id: userId,
      title: body.title.trim(),
      status: body.status || "active",
      due_date: dueDate,
      next_step: body.next_step || null,
      last_action_at: new Date().toISOString(),
    };

    // ステータスのバリデーション
    const validStatuses = ["active", "waiting", "someday", "done"];
    if (!validStatuses.includes(todoData.status)) {
      return NextResponse.json(
        { error: "無効なステータスです" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("todos")
      .insert(todoData)
      .select()
      .single();

    if (error) {
      console.error("Failed to create todo:", error);
      return NextResponse.json(
        { error: "タスクの作成に失敗しました" },
        { status: 500 }
      );
    }

    // next_stepが未設定の場合、AIで自動生成（バックグラウンド）
    if (!data.next_step) {
      generateNextStepAsync(data.id, data.title);
    }

    // 旧フォーマットに変換して返す
    const task = convertTodoToTask(data);

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
