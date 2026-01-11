import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { buildNextStepPrompt, TaskForNextStep } from '@/lib/ai/prompts';
import { parseNextStepResponse, AIParseError } from '@/lib/ai/parser';
import { callGeminiWithFallback } from '@/lib/ai/client';

/**
 * POST: タスクの次の一手と完了条件を生成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { taskId, regenerate = false } = body;

    if (!taskId) {
      return NextResponse.json(
        { error: 'タスクIDが必要です' },
        { status: 400 }
      );
    }

    // タスクを取得
    const { data: task, error: fetchError } = await supabase
      .from('tasks')
      .select('id, title, next_step, completion_criteria, category, status')
      .eq('id', taskId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !task) {
      return NextResponse.json(
        { error: 'タスクが見つかりません' },
        { status: 404 }
      );
    }

    // 既に次の一手があり、再生成でない場合はスキップ
    if (task.next_step && !regenerate) {
      return NextResponse.json({
        message: '既に次の一手が設定されています',
        task: {
          id: task.id,
          title: task.title,
          next_step: task.next_step,
          done_definition: task.completion_criteria,
        },
        generated: false,
      });
    }

    // AIに次の一手を依頼
    const taskForNextStep: TaskForNextStep = {
      id: task.id,
      title: task.title,
      next_step: task.next_step,
      done_definition: task.completion_criteria,
      category: task.category,
    };

    const prompt = buildNextStepPrompt(taskForNextStep);
    const aiResponse = await callGeminiWithFallback(prompt);

    let result;
    try {
      result = parseNextStepResponse(aiResponse);
    } catch (parseError) {
      if (parseError instanceof AIParseError) {
        console.error('AI response parse error:', parseError.rawResponse);
        return NextResponse.json(
          { error: 'AIレスポンスの解析に失敗しました', details: parseError.message },
          { status: 500 }
        );
      }
      throw parseError;
    }

    // タスクを更新
    const { error: updateError } = await supabase
      .from('tasks')
      .update({
        next_step: result.next_step,
        completion_criteria: result.done_definition,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      message: '次の一手を生成しました',
      task: {
        id: task.id,
        title: task.title,
        next_step: result.next_step,
        done_definition: result.done_definition,
      },
      generated: true,
    });
  } catch (error) {
    console.error('POST /api/internal/generate-next-step error:', error);
    return NextResponse.json(
      { error: '次の一手の生成に失敗しました' },
      { status: 500 }
    );
  }
}

/**
 * POST /batch: 複数タスクの次の一手を一括生成
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json();

    const { taskIds } = body;

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return NextResponse.json(
        { error: 'タスクIDの配列が必要です' },
        { status: 400 }
      );
    }

    // タスクを取得
    const { data: tasks, error: fetchError } = await supabase
      .from('tasks')
      .select('id, title, next_step, completion_criteria, category')
      .eq('user_id', userId)
      .in('id', taskIds)
      .is('next_step', null); // 次の一手がないタスクのみ

    if (fetchError) {
      throw fetchError;
    }

    if (!tasks || tasks.length === 0) {
      return NextResponse.json({
        message: '生成対象のタスクがありません',
        generated: 0,
        results: [],
      });
    }

    const results = [];

    // 各タスクに対して次の一手を生成
    for (const task of tasks) {
      try {
        const taskForNextStep: TaskForNextStep = {
          id: task.id,
          title: task.title,
          next_step: task.next_step,
          done_definition: task.completion_criteria,
          category: task.category,
        };

        const prompt = buildNextStepPrompt(taskForNextStep);
        const aiResponse = await callGeminiWithFallback(prompt);
        const result = parseNextStepResponse(aiResponse);

        // タスクを更新
        await supabase
          .from('tasks')
          .update({
            next_step: result.next_step,
            completion_criteria: result.done_definition,
            updated_at: new Date().toISOString(),
          })
          .eq('id', task.id);

        results.push({
          id: task.id,
          title: task.title,
          next_step: result.next_step,
          done_definition: result.done_definition,
          success: true,
        });
      } catch (error) {
        console.error(`Failed to generate next step for task ${task.id}:`, error);
        results.push({
          id: task.id,
          title: task.title,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;

    return NextResponse.json({
      message: `${successCount}/${tasks.length}件のタスクに次の一手を生成しました`,
      generated: successCount,
      results,
    });
  } catch (error) {
    console.error('PUT /api/internal/generate-next-step error:', error);
    return NextResponse.json(
      { error: '次の一手の一括生成に失敗しました' },
      { status: 500 }
    );
  }
}
