import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';

/**
 * GET: プロフィール取得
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

    const { data: profile, error } = await supabaseAdmin
      .from('user_profiles')
      .select('profile_memo, profile_summary, updated_at')
      .eq('user_id', userId)
      .single();

    // PGRST116 = レコードが見つからない（正常）
    if (error && error.code !== 'PGRST116') throw error;

    return NextResponse.json({
      success: true,
      data: {
        profile_memo: profile?.profile_memo || '',
        ai_organized_profile: profile?.profile_summary || '',
        updated_at: profile?.updated_at || null,
      },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('GET /api/v2/profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}

/**
 * PUT: プロフィールメモ更新
 */
export async function PUT(request: NextRequest) {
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
    const { profile_memo } = await request.json();

    const { error } = await supabaseAdmin
      .from('user_profiles')
      .upsert({
        user_id: userId,
        profile_memo,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('PUT /api/v2/profile error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
