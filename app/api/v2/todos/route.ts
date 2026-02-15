import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { scoreTodoStrict, ScoringFailedError } from '@/lib/scoring/score-todo';

/**
 * GET: やること一覧取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'active';
    const includeStale = searchParams.get('include_stale') === 'true';
    const staleOnly = searchParams.get('stale_only') === 'true';

    // 7日前の日時を計算
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const staleThreshold = sevenDaysAgo.toISOString();

    let query = supabaseAdmin
      .from('todos')
      .select('*')
      .eq('user_id', userId)
      .eq('status', status);

    if (status === 'active') {
      if (staleOnly) {
        // 放置中のやることのみ取得
        query = query.lt('last_action_at', staleThreshold);
      } else if (!includeStale) {
        // 7日以内にアクションがあるやることのみ取得（デフォルト）
        query = query.gte('last_action_at', staleThreshold);
      }
      // includeStale=true の場合は全件取得
    }

    const { data: todos, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: { todos: todos || [] },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/todos error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * POST: やること作成
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const userId = auth.userId;

  try {
    const body = await request.json();
    const { title, due_date, estimate_min } = body;

    // 入力バリデーション
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'タイトルは必須です' } },
        { status: 400 }
      );
    }
    if (estimate_min !== undefined && estimate_min !== null) {
      const num = Number(estimate_min);
      if (!Number.isFinite(num) || num < 0 || num > 480) {
        return NextResponse.json(
          { success: false, error: { code: 'BAD_REQUEST', message: '見積もり時間は0〜480分の範囲で指定してください' } },
          { status: 400 }
        );
      }
    }
    if (due_date !== undefined && due_date !== null) {
      if (typeof due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due_date)) {
        return NextResponse.json(
          { success: false, error: { code: 'BAD_REQUEST', message: '期限はYYYY-MM-DD形式で指定してください' } },
          { status: 400 }
        );
      }
    }

    const normalizedTitle = title.trim();
    const normalizedDueDate = due_date ?? null;
    const normalizedEstimate = estimate_min ?? null;

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .select('scoring_prompt, ai_organized_profile')
      .eq('user_id', userId)
      .maybeSingle();

    if (profileError) throw profileError;

    const scoringResult = await scoreTodoStrict(
      {
        title: normalizedTitle,
        due_date: normalizedDueDate,
        estimate_min: normalizedEstimate,
      },
      {
        scoringPrompt: profile?.scoring_prompt,
        profileSummary: profile?.ai_organized_profile,
      }
    );

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .insert({
        user_id: userId,
        title: normalizedTitle,
        due_date: normalizedDueDate,
        estimate_min: normalizedEstimate,
        priority_score: scoringResult.priority_score,
        score_breakdown: scoringResult.score_breakdown as any,
        next_step: scoringResult.next_step || null,
        reason: scoringResult.reason || null,
        last_action_at: new Date().toISOString(),
      } as any)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: todo,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    if (error instanceof ScoringFailedError) {
      return NextResponse.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: 500 }
      );
    }
    console.error('POST /api/v2/todos error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
