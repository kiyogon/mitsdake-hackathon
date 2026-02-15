import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { buildProfileSummaryPrompt, ProfileData } from '@/lib/ai/prompts';
import { parseProfileSummaryResponse, AIParseError } from '@/lib/ai/parser';
import { callGeminiWithFallback } from '@/lib/ai/client';

/**
 * POST: プロファイルを要約
 * リクエストボディのprofileMemoまたはメモテーブルからプロファイルを生成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;
    const body = await request.json().catch(() => ({}));

    // リクエストボディのprofileMemoを優先、なければメモテーブルから取得
    let memoText = '';

    if (body.profileMemo && typeof body.profileMemo === 'string') {
      memoText = body.profileMemo.trim();
    } else {
      // メモを取得
      const { data: memo, error: memoError } = await supabase
        .from('memos')
        .select('sorted, unsorted')
        .eq('user_id', userId)
        .single();

      if (memoError && memoError.code !== 'PGRST116') {
        throw memoError;
      }

      memoText = [memo?.sorted || '', memo?.unsorted || ''].filter(Boolean).join('\n');
    }

    // 完了タスクの統計を取得
    const { data: completedTasks, error: tasksError } = await supabase
      .from('tasks')
      .select('category, estimate_min, completed_at')
      .eq('user_id', userId)
      .eq('status', 'done')
      .order('completed_at', { ascending: false })
      .limit(100);

    if (tasksError) {
      throw tasksError;
    }

    // カテゴリ別の集計
    const categoryCount: Record<string, number> = {};
    let totalEstimate = 0;
    const taskCount = completedTasks?.length || 0;

    for (const task of completedTasks || []) {
      categoryCount[task.category] = (categoryCount[task.category] || 0) + 1;
      totalEstimate += task.estimate_min || 0;
    }

    const topCategories = Object.entries(categoryCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category]) => category);

    const averageCompletionTime = taskCount > 0 ? Math.round(totalEstimate / taskCount) : 0;

    // ナレッジを取得
    const { data: knowledge, error: knowledgeError } = await supabase
      .from('knowledge_items')
      .select('title, stage')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (knowledgeError) {
      throw knowledgeError;
    }

    const { count: knowledgeCount } = await supabase
      .from('knowledge_items')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    // プロファイルデータを構築
    const profileData: ProfileData = {
      completedTaskCount: taskCount,
      averageCompletionTime,
      topCategories,
      knowledgeCount: knowledgeCount || 0,
      recentKnowledge: (knowledge || []).map((k) => ({
        title: k.title,
        stage: k.stage as 'trial' | 'proved',
      })),
    };

    // AIに要約を依頼
    const prompt = buildProfileSummaryPrompt(memoText, profileData);
    const aiResponse = await callGeminiWithFallback(prompt);

    let result;
    try {
      result = parseProfileSummaryResponse(aiResponse);
    } catch (parseError) {
      if (parseError instanceof AIParseError) {
        console.error('AI response parse error:', parseError.rawResponse);
        return NextResponse.json(
          { success: false, error: { code: 'AI_PARSE_ERROR', message: 'AIレスポンスの解析に失敗しました' } },
          { status: 500 }
        );
      }
      throw parseError;
    }

    // 要約結果をuser_profilesテーブルに保存
    const summaryText = `${result.summary}\n\n興味: ${result.interests.join('、')}\n\n仕事スタイル: ${result.work_style}`;

    const { error: upsertError } = await supabase
      .from('user_profiles')
      .upsert(
        {
          user_id: userId,
          profile_memo: memoText,
          ai_organized_profile: summaryText,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    if (upsertError) {
      console.error('Failed to save profile:', upsertError);
      // 保存に失敗しても要約結果は返す
    }

    return NextResponse.json({
      profile: {
        summary: result.summary,
        interests: result.interests,
        workStyle: result.work_style,
      },
      stats: {
        completedTaskCount: taskCount,
        averageCompletionTime,
        topCategories,
        knowledgeCount: knowledgeCount || 0,
      },
    });
  } catch (error) {
    console.error('POST /api/internal/summarize-profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'プロファイルの要約に失敗しました' } },
      { status: 500 }
    );
  }
}

/**
 * GET: 保存されたプロファイル要約を取得（存在する場合）
 * 今回は統計データのみ返却
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const supabase = supabaseAdmin;

    // 完了タスクの統計を取得
    const { data: completedTasks, error: tasksError } = await supabase
      .from('tasks')
      .select('category, estimate_min')
      .eq('user_id', userId)
      .eq('status', 'done');

    if (tasksError) {
      throw tasksError;
    }

    // カテゴリ別の集計
    const categoryCount: Record<string, number> = {};
    let totalEstimate = 0;
    const taskCount = completedTasks?.length || 0;

    for (const task of completedTasks || []) {
      categoryCount[task.category] = (categoryCount[task.category] || 0) + 1;
      totalEstimate += task.estimate_min || 0;
    }

    const topCategories = Object.entries(categoryCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category]) => category);

    const averageCompletionTime = taskCount > 0 ? Math.round(totalEstimate / taskCount) : 0;

    // ナレッジ数を取得
    const { count: knowledgeCount } = await supabase
      .from('knowledge_items')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    // アクティブタスク数を取得
    const { count: activeTaskCount } = await supabase
      .from('tasks')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'active');

    return NextResponse.json({
      stats: {
        completedTaskCount: taskCount,
        activeTaskCount: activeTaskCount || 0,
        averageCompletionTime,
        topCategories,
        knowledgeCount: knowledgeCount || 0,
      },
    });
  } catch (error) {
    console.error('GET /api/internal/summarize-profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: '統計データの取得に失敗しました' } },
      { status: 500 }
    );
  }
}
