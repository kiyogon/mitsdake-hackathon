import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";
import { TaskUpdate, CompletedNextStep } from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/tasks/[id]
 * タスク詳細を取得
 */
export async function GET(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;

    const { data, error } = await supabaseAdmin
      .from("tasks")
      .select("*")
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
      console.error("Failed to fetch task:", error);
      return NextResponse.json(
        { error: "タスクの取得に失敗しました" },
        { status: 500 }
      );
    }

    return NextResponse.json({ task: data });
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
 * タスクを更新
 */
export async function PUT(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;
    const body = await request.json();

    // タスクが done になる場合は、現在の next_step を completed_next_steps に移動
    if (body.status === "done") {
      // 現在のタスクを取得
      const { data: currentTask, error: fetchError } = await supabaseAdmin
        .from("tasks")
        .select("next_step, completed_next_steps")
        .eq("id", id)
        .eq("user_id", userId)
        .single();

      if (fetchError && fetchError.code !== "PGRST116") {
        console.error("Failed to fetch current task:", fetchError);
      }

      // 現在の next_step があれば履歴に追加
      if (currentTask?.next_step) {
        const currentCompletedSteps = (currentTask.completed_next_steps as CompletedNextStep[] | null) || [];
        const newCompletedSteps: CompletedNextStep[] = [
          ...currentCompletedSteps,
          {
            step: currentTask.next_step,
            completed_at: new Date().toISOString(),
          },
        ];
        body.completed_next_steps = newCompletedSteps;
      }
    }

    // 更新可能なフィールドのみ抽出
    const updateData: TaskUpdate = {};

    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.status !== undefined) {
      const validStatuses = ["active", "waiting", "someday", "done"];
      if (!validStatuses.includes(body.status)) {
        return NextResponse.json(
          { error: "無効なステータスです" },
          { status: 400 }
        );
      }
      updateData.status = body.status;

      // done の場合は completed_at を設定
      if (body.status === "done") {
        updateData.completed_at = new Date().toISOString();
      } else {
        updateData.completed_at = null;
      }
    }
    if (body.category !== undefined) updateData.category = body.category;
    if (body.due_type !== undefined) updateData.due_type = body.due_type;
    if (body.due_at !== undefined) updateData.due_at = body.due_at;
    if (body.estimate_min !== undefined)
      updateData.estimate_min = body.estimate_min;
    if (body.next_step !== undefined) updateData.next_step = body.next_step;
    if (body.completion_criteria !== undefined)
      updateData.completion_criteria = body.completion_criteria;
    if (body.completed_next_steps !== undefined)
      updateData.completed_next_steps = body.completed_next_steps;

    // last_touched_at を更新
    updateData.last_touched_at = new Date().toISOString();
    updateData.updated_at = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from("tasks")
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
      console.error("Failed to update task:", error);
      return NextResponse.json(
        { error: "タスクの更新に失敗しました" },
        { status: 500 }
      );
    }

    return NextResponse.json({ task: data });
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
 * タスクを削除
 */
export async function DELETE(request: NextRequest, context: RouteParams) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { id } = await context.params;

    const { error } = await supabaseAdmin
      .from("tasks")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      console.error("Failed to delete task:", error);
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
