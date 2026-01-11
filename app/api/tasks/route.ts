import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";
import { TaskInsert } from "@/types/database";
import { buildNextStepPrompt, TaskForNextStep } from "@/lib/ai/prompts";
import { parseNextStepResponse } from "@/lib/ai/parser";
import { callGeminiWithFallback } from "@/lib/ai/client";

/**
 * バックグラウンドで次の一手を生成してDBに保存
 * レスポンスを待たずに非同期で実行
 */
async function generateNextStepAsync(
  taskId: string,
  title: string,
  category: string
): Promise<void> {
  try {
    const taskForNextStep: TaskForNextStep = {
      id: taskId,
      title,
      next_step: null,
      done_definition: null,
      category,
    };

    const prompt = buildNextStepPrompt(taskForNextStep);
    const aiResponse = await callGeminiWithFallback(prompt);
    const result = parseNextStepResponse(aiResponse);

    // タスクを更新
    await supabaseAdmin
      .from("tasks")
      .update({
        next_step: result.next_step,
        completion_criteria: result.done_definition,
        updated_at: new Date().toISOString(),
      })
      .eq("id", taskId);

    console.log(`Generated next_step for task ${taskId}: ${result.next_step}`);
  } catch (error) {
    console.error(`Failed to generate next_step for task ${taskId}:`, error);
  }
}

/**
 * GET /api/tasks
 * タスク一覧を取得
 * Query params:
 *   - status: active | waiting | someday | done (optional, カンマ区切りで複数指定可)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");

    let query = supabaseAdmin
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    // ステータスでフィルタリング
    if (statusParam) {
      const statuses = statusParam.split(",").map((s) => s.trim());
      query = query.in("status", statuses);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Failed to fetch tasks:", error);
      return NextResponse.json(
        { error: "タスクの取得に失敗しました" },
        { status: 500 }
      );
    }

    return NextResponse.json({ tasks: data });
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
 * 新規タスクを作成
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

    const taskData: TaskInsert = {
      user_id: userId,
      title: body.title.trim(),
      status: body.status || "active",
      category: body.category || "その他",
      due_type: body.due_type || "someday",
      due_at: body.due_at || null,
      estimate_min: body.estimate_min || null,
      next_step: body.next_step || null,
      completion_criteria: body.completion_criteria || null,
      last_touched_at: new Date().toISOString(),
    };

    // ステータスのバリデーション
    const validStatuses = ["active", "waiting", "someday", "done"];
    if (!validStatuses.includes(taskData.status!)) {
      return NextResponse.json(
        { error: "無効なステータスです" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("tasks")
      .insert(taskData)
      .select()
      .single();

    if (error) {
      console.error("Failed to create task:", error);
      return NextResponse.json(
        { error: "タスクの作成に失敗しました" },
        { status: 500 }
      );
    }

    // next_stepが未設定の場合、AIで自動生成（バックグラウンド）
    if (!data.next_step) {
      generateNextStepAsync(data.id, data.title, data.category);
    }

    return NextResponse.json({ task: data }, { status: 201 });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
