import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import type { Todo } from '@/types/database';

/**
 * GET: やること一覧取得
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;
  const authUserId = auth.userId;

  try {
    // auth.users.id → users.google_account_id で紐付け
    const { data: userRecord } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('google_account_id', authUserId)
      .single();

    if (!userRecord) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'ユーザーが見つかりません' } },
        { status: 404 }
      );
    }

    const userId = userRecord.id;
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
  const authUserId = auth.userId;

  try {
    const { data: userRecord } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('google_account_id', authUserId)
      .single();

    if (!userRecord) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'ユーザーが見つかりません' } },
        { status: 404 }
      );
    }

    const userId = userRecord.id;
    const body = await request.json();
    const { title, due_date, estimate_min } = body;

    const { data: todo, error } = await supabaseAdmin
      .from('todos')
      .insert({
        user_id: userId,
        title,
        due_date,
        estimate_min,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: todo as Todo,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/todos error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
