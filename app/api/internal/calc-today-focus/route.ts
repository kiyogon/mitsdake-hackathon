import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { selectTodayTasks, TaskWithScore as ScoreInput } from '@/lib/utils/todayScore';
import { todayString, nowTokyo } from '@/lib/utils/date';
import { Task, CompletedNextStep, Json } from '@/types/database';
import { buildNextStepWithHistoryPrompt, TaskForNextStepWithHistory } from '@/lib/ai/prompts';
import { parseNextStepResponse, AIParseError } from '@/lib/ai/parser';
import { callGeminiWithFallback } from '@/lib/ai/client';

/**
 * POST: 今やる3つを再計算
 * タスクのスコアを計算し、上位3つをdaily_focusに保存
 * 選択されたタスクの次の一手を履歴考慮で生成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const today = todayString();
    const now = nowTokyo();

    // ユーザープロファイルを取得
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('profile_summary')
      .eq('user_id', userId)
      .single();

    const profileSummary = profile?.profile_summary || undefined;

    // アクティブなタスクとスコアを取得
    const { data: tasks, error: fetchError } = await supabase
      .from('tasks')
      .select(`
        *,
        task_scores (
          impact_score,
          urgency_score
        )
      `)
      .eq('user_id', userId)
      .in('status', ['active', 'someday'])
      .order('created_at', { ascending: false });

    if (fetchError) {
      throw fetchError;
    }

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({
        message: 'アクティブなタスクがありません',
        focus: [],
      });
    }

    // TaskWithScore形式に変換
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tasksWithScores: ScoreInput[] = (tasks as any[]).map((t) => ({
      task: t as Task,
      impactScore: t.task_scores?.[0]?.impact_score ?? undefined,
    }));

    // selectTodayTasksで今やる3つを選択（ガードレール込み）
    const selectedTasks = selectTodayTasks(tasksWithScores, now);

    // 上位3つのタスクIDを取得
    const focusTaskIds = selectedTasks.slice(0, 3).map((t) => t.task.id);

    // daily_focusを更新
    const { data: existingFocus } = await supabase
      .from('daily_focus')
      .select('id')
      .eq('user_id', userId)
      .eq('focus_date', today)
      .single();

    if (existingFocus) {
      // 既存レコードを更新
      await supabase
        .from('daily_focus')
        .update({
          task_id_1: focusTaskIds[0] || null,
          task_id_2: focusTaskIds[1] || null,
          task_id_3: focusTaskIds[2] || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingFocus.id);
    } else {
      // 新規レコードを作成
      await supabase
        .from('daily_focus')
        .insert({
          user_id: userId,
          focus_date: today,
          task_id_1: focusTaskIds[0] || null,
          task_id_2: focusTaskIds[1] || null,
          task_id_3: focusTaskIds[2] || null,
          completed_count: 0,
        });
    }

    // priority_scoreをtask_scoresに保存
    for (const st of selectedTasks) {
      await supabase
        .from('task_scores')
        .upsert(
          {
            task_id: st.task.id,
            user_id: userId,
            priority_score: st.score,
            evaluated_at: new Date().toISOString(),
          },
          { onConflict: 'task_id' }
        );
    }

    // 選択された3つのタスクに対して次の一手を生成
    const generatedNextSteps: { taskId: string; nextStep: string }[] = [];

    for (const st of selectedTasks.slice(0, 3)) {
      const task = st.task;

      // 現在のnext_stepがあれば履歴に移動
      const currentCompletedSteps = (task.completed_next_steps as CompletedNextStep[] | null) || [];
      let newCompletedSteps = [...currentCompletedSteps];

      if (task.next_step) {
        newCompletedSteps.push({
          step: task.next_step,
          completed_at: new Date().toISOString(),
        });
      }

      // AIで新しい次の一手を生成
      try {
        const taskForPrompt: TaskForNextStepWithHistory = {
          id: task.id,
          title: task.title,
          next_step: null,
          done_definition: task.completion_criteria,
          category: task.category,
          completed_next_steps: newCompletedSteps,
        };

        const prompt = buildNextStepWithHistoryPrompt(taskForPrompt, profileSummary);
        const aiResponse = await callGeminiWithFallback(prompt);
        const result = parseNextStepResponse(aiResponse);

        // タスクを更新（次の一手と履歴）
        await supabase
          .from('tasks')
          .update({
            next_step: result.next_step,
            completion_criteria: result.done_definition,
            completed_next_steps: newCompletedSteps as unknown as Json,
            updated_at: new Date().toISOString(),
          })
          .eq('id', task.id);

        generatedNextSteps.push({
          taskId: task.id,
          nextStep: result.next_step,
        });
      } catch (error) {
        if (error instanceof AIParseError) {
          console.error(`AI parse error for task ${task.id}:`, error.rawResponse);
        } else {
          console.error(`Failed to generate next step for task ${task.id}:`, error);
        }
        // エラーの場合は履歴だけ更新
        if (task.next_step) {
          await supabase
            .from('tasks')
            .update({
              completed_next_steps: newCompletedSteps as unknown as Json,
              updated_at: new Date().toISOString(),
            })
            .eq('id', task.id);
        }
      }
    }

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

    // 今日のフォーカスを取得
    const { data: focus, error: focusError } = await supabase
      .from('daily_focus')
      .select('*')
      .eq('user_id', userId)
      .eq('focus_date', today)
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

    // task_id_1, task_id_2, task_id_3からタスクIDリストを作成
    const taskIds = [focus.task_id_1, focus.task_id_2, focus.task_id_3].filter(
      (id): id is string => id !== null
    );

    if (taskIds.length === 0) {
      return NextResponse.json({
        date: today,
        focus: [],
        completedCount: focus.completed_count,
      });
    }

    // フォーカスタスクの詳細を取得
    const { data: tasks, error: tasksError } = await supabase
      .from('tasks')
      .select(`
        id,
        title,
        status,
        due_type,
        estimate_min,
        next_step,
        task_scores (
          impact_score,
          urgency_score,
          priority_score
        )
      `)
      .in('id', taskIds);

    if (tasksError) {
      throw tasksError;
    }

    // taskIdsの順序を維持してソート
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const orderedTasks = taskIds.map((id: string) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const task = (tasks as any[]).find((t) => t.id === id);
      if (!task) return null;
      return {
        id: task.id,
        title: task.title,
        status: task.status,
        dueType: task.due_type,
        estimateMin: task.estimate_min,
        nextStep: task.next_step,
        scores: task.task_scores?.[0] || null,
      };
    }).filter(Boolean);

    return NextResponse.json({
      date: today,
      focus: orderedTasks,
      completedCount: focus.completed_count,
    });
  } catch (error) {
    console.error('GET /api/internal/calc-today-focus error:', error);
    return NextResponse.json(
      { error: '今やる3つの取得に失敗しました' },
      { status: 500 }
    );
  }
}
