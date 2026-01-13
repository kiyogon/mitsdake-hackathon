import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, requireAuth } from '@/lib/supabase/server';
import { organizeProfileWithAI } from '@/lib/ai/gemini-v2';

/**
 * POST: 【AI】プロフィール整理
 * プロフィールメモをAIが整理して ai_organized_profile を更新
 */
export async function POST(request: NextRequest) {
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

    const { data: profile, error: fetchError } = await supabaseAdmin
      .from('user_profiles')
      .select('profile_memo')
      .eq('user_id', userId)
      .single();

    if (fetchError || !profile?.profile_memo) {
      return NextResponse.json(
        { success: false, error: { code: 'NO_PROFILE', message: 'プロフィールメモが未設定です' } },
        { status: 400 }
      );
    }

    // 【AI】整理実行
    const aiOrganizedProfile = await organizeProfileWithAI(profile.profile_memo);

    const { error: updateError } = await supabaseAdmin
      .from('user_profiles')
      .update({
        profile_summary: aiOrganizedProfile,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      data: { ai_organized_profile: aiOrganizedProfile },
      meta: { timestamp: new Date().toISOString() }
    });
  } catch (error) {
    console.error('POST /api/v2/profile/organize error:', error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'サーバーエラーが発生しました' } },
      { status: 500 }
    );
  }
}
