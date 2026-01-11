import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, requireAuth } from "@/lib/supabase/server";
import { todayString } from "@/lib/utils/date";

/**
 * GET /api/daily-focus
 * 今日の3つを取得
 * Query params:
 *   - date: YYYY-MM-DD (optional, default: today)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || todayString();

    // DailyFocus を取得
    const { data: dailyFocus, error: focusError } = await supabaseAdmin
      .from("daily_focus")
      .select("*")
      .eq("user_id", userId)
      .eq("focus_date", date)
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

    // タスク情報を取得
    const taskIds = [
      dailyFocus.task_id_1,
      dailyFocus.task_id_2,
      dailyFocus.task_id_3,
    ].filter(Boolean) as string[];

    let tasks: Array<Record<string, unknown>> = [];
    if (taskIds.length > 0) {
      const { data: tasksData, error: tasksError } = await supabaseAdmin
        .from("tasks")
        .select("*")
        .in("id", taskIds);

      if (tasksError) {
        console.error("Failed to fetch tasks:", tasksError);
      } else {
        // task_id_1, 2, 3 の順序でソート
        tasks = [
          dailyFocus.task_id_1,
          dailyFocus.task_id_2,
          dailyFocus.task_id_3,
        ]
          .map((id) => tasksData?.find((t) => t.id === id))
          .filter(Boolean) as Array<Record<string, unknown>>;
      }
    }

    return NextResponse.json({
      daily_focus: dailyFocus,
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
 * Body:
 *   - task_ids: [id | null, id | null, id | null]
 *   - date: YYYY-MM-DD (optional, default: today)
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
      .from("daily_focus")
      .select("id")
      .eq("user_id", userId)
      .eq("focus_date", date)
      .single();

    const focusData = {
      user_id: userId,
      focus_date: date,
      task_id_1: taskIds[0] || null,
      task_id_2: taskIds[1] || null,
      task_id_3: taskIds[2] || null,
      needs_update: false,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (existing) {
      // 更新
      const { data, error } = await supabaseAdmin
        .from("daily_focus")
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
        .from("daily_focus")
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

    return NextResponse.json({ daily_focus: result });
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
 * タスク完了時の更新（completed_count を増やす、空き枠を作る）
 * Body:
 *   - completed_task_id: string
 *   - date: YYYY-MM-DD (optional, default: today)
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
      .from("daily_focus")
      .select("*")
      .eq("user_id", userId)
      .eq("focus_date", date)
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

    // 完了したタスクを null に、completed_count を増加
    const updateData: Record<string, unknown> = {
      completed_count: existing.completed_count + 1,
      needs_update: true,
      updated_at: new Date().toISOString(),
    };

    if (existing.task_id_1 === completedTaskId) {
      updateData.task_id_1 = null;
    } else if (existing.task_id_2 === completedTaskId) {
      updateData.task_id_2 = null;
    } else if (existing.task_id_3 === completedTaskId) {
      updateData.task_id_3 = null;
    }

    const { data, error } = await supabaseAdmin
      .from("daily_focus")
      .update(updateData)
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

    return NextResponse.json({ daily_focus: data });
  } catch (error) {
    console.error("Unexpected error:", error);
    return NextResponse.json(
      { error: "予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
